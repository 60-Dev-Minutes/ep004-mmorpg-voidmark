// Bake deterministic, seamless spherical noise once at build time.
const fs = require('node:fs');
const jpeg = require('jpeg-js');
const dir = 'flight/public/art';
fs.mkdirSync(dir, { recursive: true });
let seed = 3204;
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const table = Float32Array.from({ length: 65536 }, random);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (x) => x * x * (3 - 2 * x);
const sat = (x) => Math.max(0, Math.min(1, x));
function noise(x, y, z) {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z);
  const p = i + j * 211 + k * 1223;
  const u = smooth(x - i),
    v = smooth(y - j);
  const line = (a) => lerp(table[a & 65535], table[(a + 1) & 65535], u);
  return lerp(lerp(line(p), line(p + 211), v), lerp(line(p + 1223), line(p + 1434), v), smooth(z - k));
}
function fractal(x, y, z, steps = 7, fall = 0.55) {
  let sum = 0,
    weight = 1;
  for (let i = 0; i < steps; i++) {
    sum += (noise(x, y, z) - 0.5) * weight;
    weight *= fall;
    x = x * 2.07 + 13;
    y = y * 2.03 - 37;
    z = z * 2.01 + 11;
  }
  return sum;
}
function bake(name, width, paint) {
  const path = dir + '/' + name + '.jpg';
  if (fs.existsSync(path) && fs.statSync(path).mtimeMs > fs.statSync(__filename).mtimeMs) return;
  const height = width / 2,
    data = Buffer.alloc(width * height * 4);
  for (let j = 0; j < height; j++) {
    const phi = (j / height - 0.5) * Math.PI;
    for (let i = 0; i < width; i++) {
      const t = (i / width) * 2 * Math.PI;
      const rgb = paint(Math.cos(phi) * Math.cos(t), Math.sin(phi), Math.cos(phi) * Math.sin(t));
      for (let c = 0; c < 3; c++) data[(j * width + i) * 4 + c] = Math.min(255, Math.max(0, rgb[c]));
    }
  }
  fs.writeFileSync(path, jpeg.encode({ width, height, data }, 93).data);
}
bake('astra', 2048, (x, y, z) => {
  const h = fractal(x * 3 + 87, y * 3, z * 3, 10, 0.63);
  const w = fractal(5 * x, 5 * y, 5 * z, 6) * 0.55;
  const cloud = fractal(x * 10 + w, y * 16 + w * 3, z * 10 + w, 9, 0.63);
  const billow = sat((cloud - 0.08) * 1.7) * 0.89;
  const contours = fractal(80 * x, 80 * y, 80 * z, 5, 0.73);
  const land = sat((h - 0.08) * 32);
  const sand = 30 + h * 78 + contours * 43,
    coast = sat((h + 0.07) * 9);
  const snow = sat((Math.abs(y) + h * 0.23 - 0.82) * 8);
  const surface = [
    lerp(6, sand, land),
    lerp(47 + coast * 58, sand * 1.23, land),
    lerp(86 + coast * 47, sand * 1.4, land),
  ];
  return surface.map((n) => lerp(lerp(n, 210, snow), 245 + contours * 32, billow) + random() * 7);
});
bake('lumen', 1024, (x, y, z) => {
  const h = fractal(x * 4, y * 4, z * 4, 9, 0.77);
  const n = 136 + 85 * h + random() * 11;
  return [n, n * 0.94, n * 0.9];
});
bake('veil', 2048, (x, y, z) => {
  const a = fractal(x * 3, y * 3, z * 3, 5);
  const b = fractal(x * 5 + a, y * 6 + a * 2, z * 5 - a, 8, 0.64);
  const c = fractal(x * 7 + b, y * 9 + a, z * 9 - b, 8, 0.65);
  const band = Math.exp(-Math.abs(y + x * 0.25 + z * 0.18 + a * 0.44) * 4);
  const dust = Math.pow(sat(0.46 + b * 0.85), 2) * band;
  const gas = Math.pow(sat(0.4 + c * 0.77), 2) * band;
  const grain = random() * 3;
  return [
    3 + grain + gas * 47 + dust * 20,
    7 + grain + gas * 53 + dust * 88,
    16 + grain + gas * 88 + dust * 133,
  ];
});
