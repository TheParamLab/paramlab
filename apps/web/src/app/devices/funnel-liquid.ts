import * as T from "three";
import { type Reading, transit } from "./funnel-meter";

// Dynamic rings keep highlights continuous along the free jet.
function jet(material: T.MeshPhysicalMaterial, inlet: boolean) {
  const sides = 18,
    rings = 36;
  const geometry = new T.BufferGeometry();
  const points = new T.BufferAttribute(
    new Float32Array((rings + 1) * sides * 3),
    3,
  );
  points.setUsage(T.DynamicDrawUsage);
  const indices: number[] = [];
  for (let j = 0; j < rings; j++)
    for (let i = 0; i < sides; i++) {
      const a = j * sides + i,
        b = j * sides + ((i + 1) % sides);
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  geometry.setIndex(indices);
  geometry.setAttribute("position", points);
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  function update(time: number, from: number, to: number, radius: number) {
    mesh.visible = radius > 0.08 && to > from;
    if (!mesh.visible) return;
    for (let j = 0; j <= rings; j++) {
      const t = from + ((to - from) * j) / rings;
      const wave = 17 * t - time * 11;
      const r =
        (radius * (1 + 0.042 * Math.sin(wave) + 0.02 * Math.sin(2.4 * wave))) /
        Math.sqrt(1 + t * 0.74);
      const x = inlet ? 87 - 82 * t : 0;
      const y = inlet ? 253 - 20 * t - 65 * t * t : -108 - 85 * t;
      const slope = inlet ? 82 / (20 + 130 * t) : 0;
      const dx = 1 / Math.sqrt(1 + slope * slope);
      for (let i = 0; i < sides; i++) {
        const angle = (i * 2 * Math.PI) / sides;
        const a = r * Math.cos(angle);
        points.setXYZ(
          j * sides + i,
          x + a * dx,
          y - a * dx * slope,
          r * Math.sin(angle) + 0.48 * Math.sin(wave * 0.62),
        );
      }
    }
    points.needsUpdate = true;
    geometry.computeVertexNormals();
  }
  return { mesh, update };
}

export function makeLiquid(scene: T.Scene) {
  const root = new T.Group();
  scene.add(root);
  root.visible = false;
  const oil = new T.MeshPhysicalMaterial({
    color: 0xe98e0b,
    roughness: 0.14,
    metalness: 0.08,
    clearcoat: 1,
    clearcoatRoughness: 0.09,
    side: T.DoubleSide,
  });
  const top = jet(oil, true),
    bottom = jet(oil, false);
  root.add(top.mesh, bottom.mesh);
  const nozzle = new T.Group();
  const rubber = new T.MeshStandardMaterial({
    color: 0x292f34,
    roughness: 0.36,
  });
  const band = new T.MeshStandardMaterial({
    color: 0xb6b8bf,
    metalness: 0.72,
    roughness: 0.25,
  });
  for (const [r, len, y] of [
    [11, 48, 24],
    [13, 3, 3],
    [13, 3, 10],
    [16, 8, 24],
    [22, 32, 44],
  ] as const) {
    const ring = new T.Mesh(
      new T.CylinderGeometry(r, r, len, 48),
      y === 24 && r === 16 ? band : rubber,
    );
    ring.position.y = y;
    nozzle.add(ring);
  }
  nozzle.position.set(87, 253, 0);
  nozzle.rotation.z = -1.33;
  root.add(nozzle);
  const splash = new T.Mesh(new T.SphereGeometry(1, 32, 12), oil);
  splash.position.set(5, 169, 0);
  root.add(splash);
  const ripples = [0, 1].map(() => {
    const mesh = new T.Mesh(new T.TorusGeometry(1, 0.018, 6, 56), oil);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(5, 169, 0);
    root.add(mesh);
    return mesh;
  });
  const pool = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 72, 1, false), oil);
  const attr = pool.geometry.getAttribute("position");
  const original = attr.clone();
  pool.frustumCulled = false;
  root.add(pool);
  const inside = new T.Mesh(new T.CylinderGeometry(4, 3, 1, 24), oil);
  root.add(inside);
  // Visible markers follow the outer tooth pockets in the cutaway.
  const pockets = new T.InstancedMesh(new T.SphereGeometry(1, 12, 8), oil, 28);
  const marker = new T.Object3D();
  pockets.frustumCulled = false;
  root.add(pockets);
  const clamp = (t: number) => T.MathUtils.clamp(t, 0, 1);
  function update(data: Reading | null, color: string) {
    root.visible = !!data && !data.done;
    if (!data || data.done) return;
    const { time, until, held, out, rate } = data;
    oil.color.set(color).multiplyScalar(0.77);
    oil.emissive.copy(oil.color).multiplyScalar(0.12);
    const tail = clamp((time - until) / transit),
      tip = clamp(time / transit);
    top.update(time, tail, tip, Math.sqrt(rate / 600) * 8);
    bottom.update(
      time,
      0,
      clamp((time - transit) * 5),
      Math.sqrt(out / 600) * 6,
    );
    nozzle.visible = tail < 1;
    nozzle.position.set(87 + 70 * tail, 253 + 40 * tail, 0);
    for (let i = 0; i < 28; i++) {
      const side = i < 14 ? -1 : 1;
      const theta =
        (i * Math.PI) / 7 - (side * data.volume * Math.PI * 2) / 235;
      const x = side * 11.025 + 11.7 * Math.cos(theta);
      marker.position.set(x, -32 + 11.7 * Math.sin(theta), -9.2);
      const size = clamp(side * x - 9) * Math.min(1, out / 80);
      marker.scale.setScalar(size);
      marker.updateMatrix();
      pockets.setMatrixAt(i, marker.matrix);
    }
    pockets.instanceMatrix.needsUpdate = true;
    const impact = tip === 1 && tail < 1;
    splash.visible = impact;
    splash.scale.set(12 + Math.sin(time * 17), 3.7, 10);
    ripples.forEach((mesh, i) => {
      const f = (time * 2 + i * 0.5) % 1;
      mesh.visible = impact;
      mesh.scale.setScalar(10 + 27 * f);
      mesh.position.y = 169.6 - f;
    });
    // Internal CAD profile r(y) = 18.08 + 0.306 y, in millimetres.
    const h =
      (Math.cbrt(18.08 ** 3 + (3 * 0.306 * held * 1000) / Math.PI) - 18.08) /
      0.306;
    pool.visible = held > 0.1;
    for (let i = 0; i < attr.count; i++) {
      const x = original.getX(i),
        z = original.getZ(i);
      const y =
        original.getY(i) > 0
          ? h +
            Math.min(1, h) *
              (0.65 * x * Math.sin(6 * time) + 0.45 * z * Math.cos(8 * time))
          : 0;
      const radius = 17.95 + 0.306 * y;
      attr.setXYZ(i, x * radius, y, z * radius);
    }
    attr.needsUpdate = true;
    pool.geometry.computeVertexNormals();
    inside.visible = impact;
    inside.position.set(4, (168 + h) / 2, 0);
    inside.scale.y = 168 - h;
  }
  function dispose() {
    root.traverse((o) => {
      if (o instanceof T.Mesh) o.geometry.dispose();
    });
    pockets.dispose();
    oil.dispose();
    band.dispose();
    rubber.dispose();
  }
  return { update, dispose };
}
