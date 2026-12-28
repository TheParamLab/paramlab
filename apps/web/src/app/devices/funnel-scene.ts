import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { cartridges } from "./funnel-parts";

const palette: Record<string, string> = {
  Basalt: "#424d57",
  Black: "#15181d",
  Grip: "#28343d",
  Elastomer: "#313b46",
  Cam: "#ff6711",
  Yoke: "#738191",
  Moulding: "#2c333d",
  Rotors: "#e4ddd0",
  Brushed: "#bcc4ce",
  Nickel: "#e2e8ee",
  Lead: "#fb763c",
  Safety: "#ff971e",
  Charcoal: "#373f48",
  Display: "#101a26",
  IPSactive: "#36dce3",
  Running: "#48f7ad",
  Ink: "#ffffff",
  Window: "#083043",
  Clear: "#a1def2",
  Brass: "#c79640",
};
const smooth = (t: number) => T.MathUtils.smoothstep(t, 0, 1);

export async function createViewer(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
) {
  const response = await fetch("/devices/funnel.glb", { signal });
  if (!response.ok) throw Error("GLB");
  const { scene: model } = await new GLTFLoader().parseAsync(
    await response.arrayBuffer(),
    "",
  );
  signal.throwIfAborted();
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-200, 200, 200, -200, 1, 4000);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minZoom = 0.65;
  controls.maxZoom = 3.6;
  const center = new T.Vector3(-49, 44, 0);
  const reset = () => {
    controls.target.copy(center);
    camera.position.copy(center).add(new T.Vector3(-535, 358, -930));
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    controls.update();
  };
  reset();
  scene.add(model, new T.HemisphereLight(0xfffaff, 0x829eb4, 1.9));
  for (const [x, y, z, power] of [
    [-2, 4, -3, 2.4],
    [2, 1, 2, 3],
    [-1, -3, 1, 1.2],
  ] as const) {
    const light = new T.DirectionalLight(0xffffff, power);
    light.position.set(x, y, z);
    scene.add(light);
  }

  const display = document.createElement("canvas");
  display.width = 256;
  display.height = 300;
  const texture = new T.CanvasTexture(display);
  texture.colorSpace = T.SRGBColorSpace;
  let shown = -1;
  function screen(index: number) {
    if (shown === index) return;
    shown = index;
    const ctx = display.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#041420";
    ctx.fillRect(0, 0, 256, 300);
    ctx.fillStyle = "#72ecff";
    ctx.textAlign = "center";
    ctx.font = "bold 34px monospace";
    ctx.fillText("PARAMLAB", 128, 52);
    ctx.font = "bold 76px monospace";
    ctx.fillText("0.00", 128, 152);
    ctx.fillStyle = cartridges[index]?.color ?? "white";
    ctx.fillRect(20, 178, 216, 6);
    ctx.font = "bold 54px monospace";
    ctx.fillText(cartridges[index]?.id ?? "", 128, 254);
    texture.needsUpdate = true;
  }
  const pieces: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[] = [];
  model.traverse((obj) => {
    if (!(obj instanceof T.Mesh)) return;
    const [part, finish = ""] = obj.name.split("_");
    obj.geometry.computeVertexNormals();
    const opacity =
      finish === "Window"
        ? 0.27
        : finish === "Clear"
          ? 0.36
          : finish === "Honey" && part === "base"
            ? 0.87
            : 1;
    obj.material.dispose();
    obj.material = new T.MeshStandardMaterial({
      color: palette[finish] ?? "#ffae33",
      metalness: ["Nickel", "Brushed", "Rotors", "Yoke"].includes(finish)
        ? 0.34
        : 0.08,
      roughness: 0.36,
      transparent: opacity < 1,
      opacity,
      depthWrite: opacity === 1,
      side: T.DoubleSide,
    });
    if (finish === "IPSactive") {
      obj.geometry.setAttribute(
        "uv",
        new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2),
      );
      obj.material.color.setHex(0);
      obj.material.emissive.setHex(0xffffff);
      obj.material.emissiveMap = texture;
    }
    obj.userData = { part, finish };
    pieces.push(obj);
  });
  // A moving light traces the surfaces to clean, leaving the electronics dry.
  const sweep = new T.Mesh(
    new T.RingGeometry(1, 1.07, 80),
    new T.MeshBasicMaterial({
      color: 0x50ffee,
      side: T.DoubleSide,
      transparent: true,
    }),
  );
  sweep.rotation.x = -Math.PI / 2;
  scene.add(sweep);
  // Schematic residue on the removed filter, the chamber and both rotors.
  const drops = new T.InstancedMesh(
    new T.SphereGeometry(1, 12, 8),
    new T.MeshStandardMaterial({ color: 0x9e4907, roughness: 0.22 }),
    30,
  );
  const marker = new T.Object3D();
  drops.frustumCulled = false;
  scene.add(drops);
  let cleaning = false;
  const cleaningTime = 3150;
  let span = 380,
    aspect = 1;
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    aspect = w / h;
    renderer.setSize(w, h, false);
    draw();
  }
  function draw() {
    const half = (span / 2) * Math.max(1, 1 / aspect);
    camera.top = half;
    camera.bottom = -half;
    camera.left = -half * aspect;
    camera.right = half * aspect;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  let stage = 0,
    current = 0,
    frame = 0;
  function pose(t: number, swap = 0) {
    const pins = smooth(t),
      grip = smooth(t - 1),
      filter = smooth(t - 2),
      cam = smooth(t - 3);
    const shift = smooth((t - 4) * 3);
    const raised = smooth((t - 4.33) * 1.5);
    const windowUp = smooth((t - 5) * 2),
      seal = smooth((t - 5.5) * 2),
      gears = smooth(t - 6);
    const clean = smooth(t - 7);
    screen(current);
    const module = cartridges[current] ?? cartridges[0];
    const accent = new T.Color(module?.color);
    for (const mesh of pieces) {
      const { part, finish } = mesh.userData;
      const dry = part === "lock" || part === "handle";
      mesh.position.set(0, 0, 0);
      mesh.rotation.set(0, 0, 0);
      if (dry) mesh.position.x = -72 * grip;
      if (part === "lock") mesh.position.z = -62 * pins;
      if (part === "filter") mesh.position.y = 68 * filter;
      if (part === "clamp" || part === "cam") {
        if (part === "cam") {
          mesh.rotation.y = T.MathUtils.degToRad(152) * cam;
          mesh.position.set(0, 0, 22).applyQuaternion(mesh.quaternion);
          mesh.position.z -= 22;
        }
        mesh.position.x += 9.5 * shift;
        mesh.position.z -= 192 * raised;
      }
      if (part === "window") mesh.position.z = -136 * windowUp;
      if (part === "seal") mesh.position.z = -97 * seal;
      if (["engine", "gearbox", "magnet"].includes(part))
        mesh.position.z = -52 * gears;
      if (!dry) mesh.position.x += swap;
      mesh.visible =
        part === "engine" ? current !== 1 : part !== "gearbox" || current === 1;
      if (finish === "Honey" || finish === "Safety")
        mesh.material.color
          .copy(accent)
          .multiplyScalar(part === "base" && finish === "Honey" ? 0.82 : 1);
      const washable =
        !dry &&
        (finish === "Honey" ||
          ["filter", "engine", "gearbox", "seal", "window"].includes(part));
      if (washable)
        mesh.material.emissive.setHex(0x10e4d7).multiplyScalar(clean * 0.55);
    }
    sweep.visible = cleaning && clean > 0 && clean < 1;
    const pass = smooth(clean / 0.68);
    const across = smooth((clean - 0.68) / 0.32);
    sweep.rotation.x = (-Math.PI / 2) * (1 - across);
    sweep.position.set(0, 240 - 272 * pass, -156 * across);
    sweep.scale.setScalar(72 - 39 * pass);
    drops.visible = cleaning && t >= 7 && t < 8;
    if (drops.visible) {
      for (let i = 0; i < drops.count; i++) {
        const a = i * 2.4;
        const radius = 14 + (i % 6) * 7;
        if (i < 14)
          marker.position.set(Math.cos(a) * radius, 237, Math.sin(a) * radius);
        else
          marker.position.set(
            17 * Math.cos(a),
            -32 + 10 * Math.sin(a),
            i < 22 ? -62 : -151,
          );
        const clearAt = i < 14 ? 0.18 : i < 22 ? 0.83 : 1;
        const size = (2 + (i % 4)) * smooth((clearAt - clean) * 12);
        marker.scale.set(
          size,
          i < 14 ? size * 0.55 : size,
          i < 14 ? size : size * 0.6,
        );
        marker.updateMatrix();
        drops.setMatrixAt(i, marker.matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    }
    sweep.material.opacity = Math.sin(Math.PI * clean);
    span = 380 + 54 * grip + 42 * filter + 42 * raised;
    const next = new T.Vector3(-49 - 34 * grip, 44 + 24 * filter, -65 * raised);
    camera.position.add(next.clone().sub(center));
    center.copy(next);
    controls.target.copy(center);
    camera.lookAt(center);
    draw();
  }
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let pending: (() => void) | undefined;
  function move(
    target: number,
    index: number,
    progress: (value: number) => void,
    finish: () => void,
  ) {
    cancelAnimationFrame(frame);
    const start = performance.now(),
      from = stage;
    cleaning = target === 8;
    const swap = index !== current;
    const mid = swap ? 2 : target;
    const first =
      Math.abs(mid - from) * 690 +
      (mid === 8 && from !== 8 ? cleaningTime - 690 : 0);
    const duration = first + (swap ? 1160 + Math.abs(target - mid) * 690 : 0);
    pending = () => {
      stage = target;
      current = index;
      pose(stage);
      pending = undefined;
      finish();
    };
    function animate(now: number) {
      const elapsed = Math.max(0, now - start);
      if (reduced.matches || elapsed >= duration) {
        pending?.();
        return;
      }
      let slide = 0;
      if (elapsed < first) {
        const distance = Math.min(Math.abs(mid - from), elapsed / 690);
        stage = from + Math.sign(mid - from) * distance;
        if (mid === 8 && stage >= 7)
          stage = 7 + (elapsed - (7 - from) * 690) / cleaningTime;
      } else if (swap) {
        const f = (elapsed - first) / 1160;
        if (f >= 0.5) current = index;
        if (f < 1) {
          stage = 2;
          slide = 650 * smooth(f < 0.5 ? f * 2 : 2 - f * 2);
        } else
          stage = 2 + (Math.sign(target - 2) * (elapsed - first - 1160)) / 690;
      }
      progress(cleaning && stage >= 7 ? 8 : Math.round(stage));
      pose(stage, slide);
      frame = requestAnimationFrame(animate);
    }
    animate(start);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  controls.addEventListener("change", draw);
  resize();
  pose(0);
  signal.addEventListener(
    "abort",
    () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      for (const obj of [...pieces, sweep]) {
        obj.geometry.dispose();
        obj.material.dispose();
      }
      drops.dispose();
      drops.material.dispose();
      drops.geometry.dispose();
      texture.dispose();
      renderer.dispose();
    },
    { once: true },
  );
  return {
    move,
    reset,
    zoom: (scale: number) => {
      camera.zoom = T.MathUtils.clamp(camera.zoom * scale, 0.65, 3.6);
      draw();
    },
    rotate: (angle: number) => {
      camera.position
        .sub(center)
        .applyAxisAngle(new T.Vector3(0, 1, 0), angle)
        .add(center);
      controls.update();
    },
    skip: () => {
      cancelAnimationFrame(frame);
      pending?.();
    },
  };
}
