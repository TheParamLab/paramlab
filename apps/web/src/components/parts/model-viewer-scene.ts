import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import type { ModelMesh } from "~/lib/model-mesh";

export interface ModelViewerHandle {
  setColors(colors: Float32Array): void;
  reset(): void;
}

export function createModelViewer(
  canvas: HTMLCanvasElement,
  mesh: ModelMesh,
  initialColors: Float32Array,
  signal: AbortSignal,
): ModelViewerHandle {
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
  controls.enableDamping = true;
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
  geometry.computeVertexNormals();

  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.48,
    metalness: 0.03,
    side: T.DoubleSide,
  });
  const model = new T.Mesh(geometry, material);
  scene.add(model);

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
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  let frame = 0;
  let disposed = false;
  function render() {
    if (disposed) return;
    controls.update();
    renderer.render(scene, camera);
    frame = requestAnimationFrame(render);
  }
  render();

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    controls.dispose();
    geometry.dispose();
    material.dispose();
    renderer.dispose();
  }
  signal.addEventListener("abort", dispose, { once: true });
  if (signal.aborted) dispose();

  return {
    setColors(colors) {
      if (colors.length !== colorAttribute.array.length || disposed) return;
      colorAttribute.array.set(colors);
      colorAttribute.needsUpdate = true;
    },
    reset() {
      if (disposed) return;
      controls.reset();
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
