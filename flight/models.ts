import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Parent = T.Object3D;
const basic = (color: string) => new T.MeshBasicMaterial({ color });
function metal(color: string, roughness = 0.53, metalness = 0.36) {
  return new T.MeshStandardMaterial({ color, roughness, metalness, side: T.DoubleSide, flatShading: true });
}
function place(parent: Parent, g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) {
  const obj = new T.Mesh(g, m);
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}
function box(
  parent: Parent,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  l: number,
) {
  return place(parent, new T.BoxGeometry(w, h, l), m, x, y, z);
}
function tube(parent: Parent, m: T.Material, x: number, y: number, z: number, r: number, l: number, top = r) {
  return place(parent, new T.CylinderGeometry(top, r, l, 16), m, x, y, z);
}
// Loft octagonal hull sections from the nose to the engines.
type Section = [number, number, number, number, number];
function hull(parent: Parent, m: T.Material, sections: Section[]) {
  const p: number[] = [],
    index: number[] = [];
  for (const [i, [z, x, y, w, h]] of sections.entries()) {
    for (const [u, v] of [
      [-0.62, 1],
      [0.62, 1],
      [1, 0.2],
      [1, -0.42],
      [0.55, -1],
      [-0.55, -1],
      [-1, -0.42],
      [-1, 0.2],
    ]) {
      p.push(x + u * w, y + v * h, z);
    }
    if (i)
      for (let j = 0; j < 8; j++) {
        const a = i * 8 + j,
          b = i * 8 + ((j + 1) % 8);
        index.push(a - 8, a, b, b, b - 8, a - 8);
      }
  }
  const last = p.length / 3 - 8;
  for (let i = 1; i < 7; i++) index.push(0, i, i + 1, last, last + i + 1, last + i);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return place(parent, g, m);
}
// Combine static parts by material so each ship costs a handful of draws.
function batch(group: T.Group) {
  const parts = new Map<T.Material, T.BufferGeometry[]>();
  for (const child of [...group.children]) {
    if (!(child instanceof T.Mesh)) continue;
    child.updateMatrix();
    const g = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
    g.applyMatrix4(child.matrix);
    g.deleteAttribute('uv');
    const list = parts.get(child.material) ?? [];
    list.push(g);
    parts.set(child.material, list);
    group.remove(child);
    child.geometry.dispose();
  }
  for (const [m, list] of parts) {
    const g = mergeGeometries(list)!;
    place(group, g, m);
    list.forEach((part) => part.dispose());
  }
  return group;
}
export function release(root: Parent) {
  const materials = new Set<T.Material>();
  root.traverse((obj) => {
    if (
      obj instanceof T.Mesh ||
      obj instanceof T.Line ||
      obj instanceof T.Points ||
      obj instanceof T.Sprite
    ) {
      if (obj instanceof T.InstancedMesh) obj.dispose();
      if (!(obj instanceof T.Sprite)) obj.geometry.dispose();
      for (const m of [obj.material].flat()) materials.add(m);
    }
  });
  materials.forEach((m) => m.dispose());
  root.removeFromParent();
}
const dot = document.createElement('canvas');
dot.width = dot.height = 128;
const pen = dot.getContext('2d')!;
const flare = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
for (const [at, c] of [
  [0, '#ffffff'],
  [0.08, '#fffe'],
  [0.24, '#fff7'],
  [0.56, '#fff2'],
  [1, '#fff0'],
] as const)
  flare.addColorStop(at, c);
pen.fillStyle = flare;
pen.fillRect(0, 0, 128, 128);
const glowMap = new T.CanvasTexture(dot);
export function glow(parent: Parent, x: number, y: number, z: number, r: number, color: string) {
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      map: glowMap,
      color,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  sprite.position.set(x, y, z);
  sprite.scale.setScalar(r);
  parent.add(sprite);
  return sprite;
}
export const colors: Record<string, string> = {
  AURORA_LEAGUE: '#10cdeb',
  IRON_SYNDICATE: '#ff622c',
  OUTLAND_COLLECTIVE: '#eeb749',
};
export function ship(code: string, paint = '#ff7136', modules = 0, enemy = false) {
  const scout = code.startsWith('SCOUT'),
    miner = code.startsWith('MINER'),
    fighter = code.startsWith('INTER'),
    hauler = code.startsWith('HAUL'),
    cruiser = code.startsWith('CRUIS');
  const group = new T.Group();
  const white = metal(enemy ? '#532536' : '#e1e8ea'),
    gray = metal('#708397'),
    dark = metal('#26364a'),
    trim = metal(paint),
    glass = metal('#074961', 0.17, 0.64);
  const lights = basic(enemy ? '#ff3546' : '#72faff'),
    hot = basic('#eeffff'),
    amber = basic('#ff9631');
  const span = hauler ? 1.5 : miner ? 1.9 : cruiser ? 2.35 : fighter ? 2.85 : 2.48;
  const w = cruiser ? 0.92 : hauler ? 0.76 : 0.55;
  hull(group, dark, [
    [-3, 0, -0.07, 0.09, 0.07],
    [-1, 0, 0, w, 0.37],
    [1.4, 0, 0, w * 1.45, 0.42],
    [2.22, 0, 0, w, 0.28],
  ]);
  hull(group, white, [
    [-3.08, 0, 0.02, 0.065, 0.04],
    [-1.46, 0, 0.15, 0.38, 0.18],
    [-0.35, 0, 0.18, w, 0.24],
    [1.38, 0, 0.18, w * 1.22, 0.31],
    [1.8, 0, 0.16, w, 0.13],
  ]);
  hull(group, gray, [
    [-2.9, 0, -0.14, 0.08, 0.034],
    [-1.35, 0, -0.2, 0.38, 0.09],
    [1.68, 0, -0.32, 0.6, 0.15],
  ]);
  hull(group, trim, [
    [-3.09, 0, 0.06, 0.036, 0.02],
    [-1.47, 0, 0.34, 0.078, 0.016],
    [-0.42, 0, 0.43, 0.09, 0.02],
  ]);
  hull(group, dark, [
    [-1.65, 0, 0.32, 0.2, 0.055],
    [-0.62, 0, 0.45, 0.385, 0.31],
    [0.32, 0, 0.5, 0.365, 0.27],
    [1.05, 0, 0.45, 0.3, 0.06],
  ]);
  hull(group, glass, [
    [-1.57, 0, 0.36, 0.19, 0.04],
    [-0.59, 0, 0.505, 0.35, 0.27],
    [0.09, 0, 0.565, 0.32, 0.202],
    [0.21, 0, 0.57, 0.33, 0.155],
  ]);
  hull(group, gray, [
    [-0.64, 0, 0.509, 0.356, 0.274],
    [-0.58, 0, 0.51, 0.357, 0.274],
  ]);
  for (const s of [-1, 1]) {
    const edge = span * s,
      aft = fighter ? 2.16 : 1.4;
    hull(group, dark, [
      [-1.47, 0.34 * s, 0, 0.068, 0.07],
      [0.96, edge * 0.58, 0.03, span * 0.44, 0.15],
      [aft + 0.6, edge, 0.02, 0.09, 0.08],
    ]);
    hull(group, white, [
      [-1.32, 0.38 * s, 0.055, 0.08, 0.045],
      [0.99, edge * 0.59, 0.117, span * 0.43, 0.1],
      [aft + 0.4, edge, 0.09, 0.07, 0.059],
    ]);
    hull(group, trim, [
      [-0.86, 0.76 * s, 0.137, 0.09, 0.035],
      [1.02, edge * 0.82, 0.185, 0.16, 0.043],
      [aft + 0.32, edge, 0.15, 0.073, 0.04],
    ]);
    hull(group, gray, [
      [-0.34, 1 * s, 0.11, 0.08, 0.035],
      [1.13, edge * 0.63, 0.18, 0.23, 0.05],
      [1.72, edge * 0.79, 0.15, 0.085, 0.04],
    ]);
    for (let i = 0; i < 4; i++)
      box(group, dark, s * (1.16 + i * 0.07), 0.22, 0.34 + i * 0.16, 0.26, 0.041, 0.062).rotation.y =
        -s * 0.27;
    const ex = s * (hauler || cruiser ? 1.09 : 0.86);
    hull(group, dark, [
      [-1.05, ex, 0.02, 0.16, 0.18],
      [-0.15, ex, 0, 0.31, 0.3],
      [1.98, ex, 0.06, 0.38, 0.4],
      [2.26, ex, 0.08, 0.3, 0.3],
    ]);
    hull(group, white, [
      [-1.14, ex, 0.145, 0.095, 0.066],
      [0.15, ex, 0.22, 0.316, 0.18],
      [1.61, ex, 0.26, 0.36, 0.235],
      [1.88, ex, 0.24, 0.34, 0.13],
    ]);
    hull(group, trim, [
      [-1.15, ex, 0.18, 0.06, 0.04],
      [0.18, ex, 0.39, 0.083, 0.022],
      [1.68, ex, 0.47, 0.127, 0.023],
    ]);
    for (let i = 0; i < 7; i++)
      box(group, gray, ex, 0.366 + i * 0.014, -0.014 + i * 0.118, 0.35, 0.06, 0.048);
    for (let i = 0; i < 5; i++) box(group, gray, ex + s * 0.31, 0, 1.31 + 0.13 * i, 0.081, 0.46, 0.077);
    for (const [z, r, l, m] of [
      [1.97, 0.39, 0.16, dark],
      [2.08, 0.372, 0.084, gray],
      [2.21, 0.34, 0.21, dark],
      [2.329, 0.311, 0.04, gray],
      [2.36, 0.269, 0.043, lights],
      [2.39, 0.189, 0.044, hot],
    ] as const)
      tube(group, m, ex, 0.044, z, r, l).rotation.x = Math.PI / 2;
    hull(group, white, [
      [0.65, ex, 0.421, 0.043, 0.066],
      [1.75, ex + s * 0.19, 0.77, 0.084, 0.385],
      [2.07, ex + s * 0.2, 0.81, 0.028, 0.34],
    ]);
    hull(group, trim, [
      [1.385, ex + s * 0.14, 0.83, 0.06, 0.1],
      [1.89, ex + s * 0.2, 1.094, 0.058, 0.08],
      [2.09, ex + s * 0.2, 1.13, 0.035, 0.033],
    ]);
    box(group, lights, ex, 0.137, -1.15, 0.115, 0.07, 0.036);
    box(group, lights, s * 0.408, 0.19, -1.27, 0.047, 0.06, 0.64);
    box(group, amber, edge, 0.132, aft + 0.26, 0.07, 0.07, 0.183);
    box(group, trim, 0.497 * s, 0.16, -0.88, 0.12, 0.107, 0.26);
    if (miner || fighter || cruiser) {
      const hand = (miner ? 1.7 : 1.42) * s;
      box(group, gray, hand, 0.012, -0.184, 0.24, 0.32, 2.32);
      box(group, trim, hand, 0.03, -0.58, 0.32, 0.36, 0.79);
      tube(group, dark, hand, 0.04, -1.51, 0.122, 1.41).rotation.x = Math.PI / 2;
      box(group, lights, hand, 0.04, -2.23, 0.15, 0.15, 0.11);
      if (miner)
        for (let i = 0; i < 4; i++)
          box(
            group,
            trim,
            hand + Math.cos(i * 1.57) * 0.177,
            Math.sin(i * 1.57) * 0.177,
            -2.17,
            0.13,
            0.13,
            0.55,
          );
    }
    if (hauler || cruiser)
      for (let i = 0; i < 5; i++) {
        box(group, dark, 1.55 * s, 0.01, i * 0.62 - 1, 0.84, 0.97, 0.6);
        box(group, hauler ? trim : white, 1.56 * s, 0.035, i * 0.62 - 1, 0.86, 0.99, 0.5);
        box(group, gray, 1.56 * s, 0.543, i * 0.62 - 1, 0.79, 0.066, 0.12);
      }
    if (scout || fighter) box(group, dark, s * (span - 0.17), 0.03, aft - 0.208, 0.111, 0.119, 1.36);
    const jet = glow(group, ex, 0.05, 2.52, 1.65, enemy ? '#ff4928' : '#08caff');
    jet.name = 'jet';
    const streak = glow(group, ex, 0.05, 2.94, 1.05, enemy ? '#ff4928' : '#1288ff');
    streak.name = 'trail';
  }
  for (let i = 0; i < 5; i++) box(group, dark, 0, 0.534, 1.06 + 0.134 * i, 0.69, 0.088, 0.072);
  for (let i = 0; i < modules; i++) {
    const x = (i - (modules - 1) / 2) * 0.33;
    box(group, dark, x, 0.65, 1.42, 0.306, 0.29, 0.7);
    box(group, lights, x, 0.81, 1.42, 0.17, 0.04, 0.32);
  }
  return batch(group);
}
export function port(relay = false) {
  const g = new T.Group(),
    porcelain = metal('#d9e4f2'),
    metalwork = metal('#4e617a'),
    light = basic(relay ? '#1fffe1' : '#fff4ba'),
    trim = metal('#cc6225');
  for (const [r, w, m] of [
    [0.92, 0.072, metalwork],
    [0.832, 0.013, light],
    [1, 0.031, porcelain],
  ] as const)
    place(g, new T.TorusGeometry(r, w, 8, 64), m).rotation.x = Math.PI / 2;
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16,
      x = Math.sin(a),
      z = Math.cos(a);
    box(
      g,
      i % 4 === 0 ? trim : porcelain,
      x * 0.95,
      0,
      z * 0.95,
      0.165,
      i % 4 === 0 ? 0.22 : 0.14,
      0.22,
    ).rotation.y = a;
    box(g, light, x * 1.067, 0, z * 1.067, 0.13, 0.032, 0.012).rotation.y = a;
    if (!relay && i % 4 === 0) box(g, metalwork, x * 0.54, 0, z * 0.54, 0.08, 0.1, 0.9).rotation.y = a;
  }
  if (!relay) {
    tube(g, metalwork, 0, 0, 0, 0.31, 1.58, 0.22);
    for (let i = 0; i < 7; i++)
      tube(g, i % 3 ? porcelain : light, 0, i * 0.19 - 0.5, 0, 0.4 - i * 0.017, 0.115);
    tube(g, porcelain, 0, 0.94, 0, 0.16, 0.57, 0.054);
    glow(g, 0, 1.25, 0, 0.54, '#ff8553');
  } else g.rotation.x = 1.2;
  return batch(g);
}
export function landscape(level: number) {
  const g = new T.Group(),
    ice = metal('#8a9bab'),
    iron = metal('#213d57'),
    light = basic('#8afaff');
  const terrain = new T.PlaneGeometry(150, 150, 112, 112);
  terrain.rotateX(-Math.PI / 2);
  const p = terrain.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      r = Math.hypot(x, z);
    p.setY(
      i,
      Math.min(1, Math.max(0, (r - 8) / 14)) *
        (Math.sin(x * 0.39 + z * 0.3) * 1.6 + 2.8 * Math.cos(z * 0.63) + Math.sin(x * 42 + z * 61) + 3.7),
    );
  }
  terrain.computeVertexNormals();
  place(g, terrain, metal('#586378'));
  tube(g, iron, 0, 0.1, 0, 4, 0.22);
  const slate = metal('#11263a'),
    ore = metal('#b6703c'),
    beacon = basic('#ffbe63');
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16;
    const x = Math.cos(a),
      z = Math.sin(a);
    box(g, slate, x * 3.22, 0.222, z * 3.22, 0.021, 0.03, 0.96).rotation.y = Math.PI / 2 - a;
    if (i % 2 === 0) box(g, beacon, x * 3.53, 0.23, z * 3.53, 0.16, 0.026, 0.055).rotation.y = -a;
  }
  tube(g, slate, 0, 0.224, 0, 2.45, 0.024);
  for (let i = 0; i < 14; i++) {
    const x = 4.32 + Math.sin(i * 41) * 0.65,
      z = -2.28 + Math.cos(i * 19) * 1.21;
    const crystal = place(g, new T.OctahedronGeometry(0.34), i % 4 ? ore : beacon, x, 0.23, z);
    crystal.scale.y = 1.3 + (i % 5) * 0.5;
    crystal.rotation.z = Math.sin(i) * 0.42;
  }
  const drill = new T.Group();
  drill.name = 'drill';
  drill.position.set(3.95, 0.64, -2);
  g.add(drill);
  for (let i = 0; i < 18; i++) box(drill, beacon, 0, 0, 0, 0.04, 0.085, 0.04);
  for (const r of [2.7, 3.76])
    place(g, new T.TorusGeometry(r, 0.035, 5, 64), light, 0, 0.235, 0).rotation.x = Math.PI / 2;
  for (let i = 0; i < level * 3 + 3; i++) {
    const x = (i % 2 ? 1 : -1) * (5 + (i % 4)),
      z = -4 - i * 0.53,
      h = 1 + ((i * 317) % 5) * 0.99;
    tube(g, ice, x, h / 2, z, 0.73, h, 0.57);
    tube(g, light, x, h * 0.86, z, 0.641, 0.11);
    tube(g, iron, x, h, z, 0.64, 0.6, 0.17);
  }
  return batch(g);
}
