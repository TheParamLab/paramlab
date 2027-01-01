import { MAX_LAYER_COLOR_CHANGES } from "@paramlab/validators";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import {
  meshPrintHeights,
  type PrintColorShaderConfig,
} from "~/lib/model-colors";
import type { ModelMesh } from "~/lib/model-mesh";

export interface ModelViewerHandle {
  setPrintColors(config: PrintColorShaderConfig | null): void;
  setPrintHeightPicker(
    handler: ((heightMm: number, faceIndex?: number) => void) | null,
  ): void;
  reset(): void;
}

const printColorCases = Array.from(
  { length: MAX_LAYER_COLOR_CHANGES },
  (
    _,
    index,
  ) => `if (${index} < printChangeCount && vPrintHeight >= printChangeHeights[${index}]) {
  printColor = printChangeColors[${index}];
}`,
).join("\n");

export function createModelViewer(
  canvas: HTMLCanvasElement,
  mesh: ModelMesh,
  initialColors: Float32Array,
  initialPrintColors: PrintColorShaderConfig | null,
  signal: AbortSignal,
  reveal: boolean,
): ModelViewerHandle {
  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;

  const scene = new T.Scene();
  const maxDimension = Math.max(...mesh.size, 1);
  const camera = new T.PerspectiveCamera(
    36,
    1,
    maxDimension / 1000,
    maxDimension * 12,
  );
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reducedMotion;
  controls.dampingFactor = 0.08;
  controls.minDistance = maxDimension * 0.45;
  controls.maxDistance = maxDimension * 7;

  const geometry = new T.BufferGeometry();
  geometry.setAttribute(
    "position",
    new T.BufferAttribute(threePositions(mesh), 3),
  );
  const colorAttribute = new T.BufferAttribute(
    new Float32Array(mesh.vertices.length),
    3,
  );
  colorAttribute.array.set(initialColors);
  geometry.setAttribute("color", colorAttribute);
  geometry.setAttribute(
    "printHeight",
    new T.BufferAttribute(meshPrintHeights(mesh), 1),
  );
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const changeHeights = Array.from(
    { length: MAX_LAYER_COLOR_CHANGES },
    () => 0,
  );
  const changeColors = Array.from(
    { length: MAX_LAYER_COLOR_CHANGES },
    () => new T.Vector3(),
  );
  const printUniforms = {
    printColorEnabled: { value: 0 },
    printBaseColor: { value: new T.Vector3() },
    printChangeCount: { value: 0 },
    printChangeHeights: { value: changeHeights },
    printChangeColors: { value: changeColors },
  };

  function applyPrintColors(config: PrintColorShaderConfig | null) {
    printUniforms.printColorEnabled.value = config ? 1 : 0;
    printUniforms.printChangeCount.value = Math.min(
      config?.changes.length ?? 0,
      MAX_LAYER_COLOR_CHANGES,
    );
    if (!config) return;
    printUniforms.printBaseColor.value.set(
      config.baseRgb[0],
      config.baseRgb[1],
      config.baseRgb[2],
    );
    for (let index = 0; index < MAX_LAYER_COLOR_CHANGES; index++) {
      const change = config.changes[index];
      changeHeights[index] = change?.height ?? 0;
      changeColors[index]?.set(
        change?.rgb[0] ?? 0,
        change?.rgb[1] ?? 0,
        change?.rgb[2] ?? 0,
      );
    }
  }
  applyPrintColors(initialPrintColors);

  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.48,
    metalness: 0.03,
    side: T.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, printUniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <color_pars_vertex>",
        `#include <color_pars_vertex>
attribute float printHeight;
varying float vPrintHeight;`,
      )
      .replace(
        "#include <color_vertex>",
        `#include <color_vertex>
vPrintHeight = printHeight;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <color_pars_fragment>",
        `#include <color_pars_fragment>
uniform float printColorEnabled;
uniform vec3 printBaseColor;
uniform int printChangeCount;
uniform float printChangeHeights[${MAX_LAYER_COLOR_CHANGES}];
uniform vec3 printChangeColors[${MAX_LAYER_COLOR_CHANGES}];
varying float vPrintHeight;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
if (printColorEnabled > 0.5) {
  vec3 printColor = printBaseColor;
  ${printColorCases}
  diffuseColor.rgb = printColor;
}`,
      );
  };
  const model = new T.Mesh(geometry, material);
  scene.add(model);
  // Avoid building a second index buffer for dense uploads.
  const wire =
    reveal && !reducedMotion && mesh.vertices.length < 900_000
      ? new T.MeshBasicMaterial({
          wireframe: true,
          color: 0xff570a,
          transparent: true,
          depthWrite: false,
        })
      : null;
  const outline = wire && new T.Mesh(geometry, wire);
  if (outline) scene.add(outline);

  scene.add(new T.HemisphereLight(0xffffff, 0x526274, 1.25));
  const keyLight = new T.DirectionalLight(0xffffff, 2.2);
  keyLight.position.set(2.5, 4, 3);
  const fillLight = new T.DirectionalLight(0xc8e6ff, 0.85);
  fillLight.position.set(-3, 1.5, -2);
  scene.add(keyLight, fillLight);

  const gridSize = Math.max(mesh.size[0], mesh.size[1]) * 1.35;
  if (gridSize > 0 && Number.isFinite(gridSize)) {
    const grid = new T.GridHelper(gridSize, 10, 0x71809a, 0x3f485a);
    grid.position.y = -mesh.size[2] / 2 - maxDimension * 0.003;
    const gridMaterial = grid.material as T.Material;
    gridMaterial.transparent = true;
    gridMaterial.opacity = 0.34;
    scene.add(grid);
  }

  function resetCamera() {
    const distance = maxDimension * 2.15;
    controls.target.set(0, 0, 0);
    camera.position.set(distance * 0.86, distance * 0.58, distance * 0.86);
    camera.lookAt(0, 0, 0);
    controls.update();
  }
  resetCamera();
  controls.saveState();

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    requestDraw();
  }
  let frame = 0;
  let disposed = false;
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const started = performance.now();
  function requestDraw() {
    if (!disposed && !frame) frame = requestAnimationFrame(render);
  }
  function render(now: number) {
    frame = 0;
    if (disposed) return;
    if (outline && wire && outline.visible) {
      const progress = T.MathUtils.clamp((now - started) / 550, 0, 1);
      wire.opacity = 1 - progress;
      outline.visible = progress < 1;
      model.visible = progress > 0.25;
      if (outline.visible) requestDraw();
    }
    controls.update();
    renderer.render(scene, camera);
  }
  controls.addEventListener("change", requestDraw);
  requestDraw();

  let printHeightPicker:
    | ((heightMm: number, faceIndex?: number) => void)
    | null = null;
  const raycaster = new T.Raycaster();
  const pointer = new T.Vector2();
  const activePointers = new Set<number>();
  let pointerDown: { x: number; y: number } | null = null;

  function handlePointerDown(event: PointerEvent) {
    activePointers.add(event.pointerId);
    pointerDown =
      printHeightPicker && activePointers.size === 1 && event.button === 0
        ? { x: event.clientX, y: event.clientY }
        : null;
  }

  function handlePointerMove(event: PointerEvent) {
    if (!pointerDown || !activePointers.has(event.pointerId)) return;
    const dx = event.clientX - pointerDown.x;
    const dy = event.clientY - pointerDown.y;
    if (dx * dx + dy * dy > 36) pointerDown = null;
  }

  function handlePointerUp(event: PointerEvent) {
    if (!activePointers.has(event.pointerId)) return;
    handlePointerMove(event);
    activePointers.delete(event.pointerId);
    const canPick = pointerDown !== null;
    pointerDown = null;
    if (!printHeightPicker || !canPick) return;

    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObject(model, false)[0];
    if (!hit) return;
    const heightMm = hit.point.y + mesh.size[2] / 2;
    printHeightPicker(
      Math.min(mesh.size[2], Math.max(0, heightMm)),
      hit.faceIndex ?? undefined,
    );
  }

  function handlePointerCancel(event: PointerEvent) {
    if (activePointers.delete(event.pointerId)) pointerDown = null;
  }

  canvas.addEventListener("pointerdown", handlePointerDown);
  canvas.addEventListener("pointerup", handlePointerUp);
  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointercancel", handlePointerCancel);
  canvas.addEventListener("lostpointercapture", handlePointerCancel);

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    controls.removeEventListener("change", requestDraw);
    canvas.removeEventListener("pointerdown", handlePointerDown);
    canvas.removeEventListener("pointerup", handlePointerUp);
    canvas.removeEventListener("pointermove", handlePointerMove);
    canvas.removeEventListener("pointercancel", handlePointerCancel);
    canvas.removeEventListener("lostpointercapture", handlePointerCancel);
    controls.dispose();
    wire?.dispose();
    geometry.dispose();
    material.dispose();
    renderer.dispose();
  }
  signal.addEventListener("abort", dispose, { once: true });
  if (signal.aborted) dispose();

  return {
    setPrintColors(config) {
      if (disposed) return;
      applyPrintColors(config);
      requestDraw();
    },
    setPrintHeightPicker(handler) {
      if (!handler) pointerDown = null;
      printHeightPicker = handler;
    },
    reset() {
      if (disposed) return;
      controls.reset();
      requestDraw();
    },
  };
}

function threePositions(mesh: ModelMesh) {
  const positions = new Float32Array(mesh.vertices.length);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let index = 0; index < mesh.vertices.length; index += 3) {
    for (let axis = 0; axis < 3; axis++) {
      const value = mesh.vertices[index + axis] ?? 0;
      if (value < (min[axis] ?? 0)) min[axis] = value;
      if (value > (max[axis] ?? 0)) max[axis] = value;
    }
  }
  const center = [0, 1, 2].map(
    (axis) => ((min[axis] ?? 0) + (max[axis] ?? 0)) / 2,
  );
  for (let index = 0; index < mesh.vertices.length; index += 3) {
    const x = (mesh.vertices[index] ?? 0) - (center[0] ?? 0);
    const y = (mesh.vertices[index + 1] ?? 0) - (center[1] ?? 0);
    const z = (mesh.vertices[index + 2] ?? 0) - (center[2] ?? 0);
    positions[index] = x;
    positions[index + 1] = z;
    positions[index + 2] = -y;
  }
  return positions;
}
