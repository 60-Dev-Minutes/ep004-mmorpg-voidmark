// Original stereo cue. Time is seconds, pitch in MIDI semitones. Output: 48 kHz stereo float.
const fs = require('node:fs');
const { sin, cos, min, max, exp, tanh, PI, pow } = Math;
const S = 48000,
  dur = 32,
  N = dur * S;
const dry = new Float32Array(N * 2),
  send = new Float32Array(N * 2),
  out = new Float32Array(N * 2);
let seed = 11;
const noise = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1;
const freq = (n) => 440 * pow(2, (n - 69) / 12),
  tau = PI * 2;
const sat = (x) => max(0, min(1, x));
function voice(time, length, vol, pan, fx, osc) {
  const start = Math.round(time * S),
    n = min(N - start, Math.ceil(length * S));
  const l = vol * Math.sqrt((1 - pan) * 0.5),
    r = vol * Math.sqrt((1 + pan) * 0.5);
  for (let i = max(0, -start); i < n; i++) {
    const t = i / S,
      k = (start + i) * 2;
    const v = osc(t, t / length) * min(1, (n - i) / 90, i / 48);
    dry[k] += v * l;
    dry[k + 1] += v * r;
    send[k] += v * l * fx;
    send[k + 1] += v * r * fx;
  }
}
function pad(time, chord, len, vol, rise = 0.42) {
  for (const [k, n] of chord.entries())
    for (const side of [-1, 1]) {
      const f = tau * freq(n + side * 0.077),
        a = noise() * 3;
      voice(time + k * 0.014, len + 0.92, vol * (k >= 3 ? 0.7 : 1), side * 0.67, 0.48, (t, u) => {
        const env = sat(t / rise) * sat((len + 0.92 - t) / 1.1);
        const p = f * t + a + 0.02 * sin(21 * t + a);
        const open = 0.38 + 0.27 * cos(3 * t + a) + 0.33 * env;
        return (
          (sin(p) +
            0.39 * sin(2 * p) +
            open * (0.27 * sin(3 * p) + 0.16 * sin(4 * p) + 0.135 * sin(5 * p) + 0.078 * sin(7 * p))) *
          env *
          (0.92 + 0.08 * cos(t * 5 + a))
        );
      });
    }
}
function pluck(time, n, vol, pan = 0, decay = 5) {
  const f = tau * freq(n);
  voice(time, 1.45, vol, pan, 0.65, (t, u) => {
    const p = f * t + 0.42 * sin(f * t * 2) * exp(-13 * t);
    return (
      sat(t * 400) *
      exp(-t * decay) *
      (sin(p) +
        0.55 * sin(2.003 * p) * exp(-8 * t) +
        0.215 * sin(3.992 * p) * exp(-12 * t) +
        0.09 * sin(6.01 * p) * exp(-25 * t))
    );
  });
}
function bass(time, pitch, len, vol, drive = 1) {
  const p = tau * freq(pitch);
  voice(time, len, vol, 0, 0.07, (t, u) => {
    const k = p * t - 0.12 * exp(-49 * t);
    return (
      sat(t / 0.008) *
      sat((1 - u) * 8) *
      (0.61 * sin(k) +
        0.62 *
          tanh(drive * (sin(k) + 0.62 * sin(2 * k) + 0.24 * sin(3 * k) + 0.15 * sin(5 * k) * exp(-12 * t)))) *
      (1 - 0.37 * u)
    );
  });
}
function noiseBand(time, len, gain, lo, hi, attack, decay, pan = 0, fx = 0.28) {
  let upper = 0,
    lower = 0;
  voice(time, len, gain, pan, fx, (t, u) => {
    const n = noise();
    upper += (n - upper) * hi;
    lower += (n - lower) * lo;
    return (upper - lower) * sat(t / attack) * exp(-decay * max(0, t - attack)) * sat((1 - u) * 7);
  });
}
function drum(t, gain = 1, boomy = false) {
  const decay = boomy ? 2.75 : 8;
  voice(t, boomy ? 1.46 : 0.65, 0.55 * gain, 0, 0.11, (s, u) => {
    const phi = tau * (48 * s + 1.9 * (1 - exp(-s * 42)) + 1.19 * (1 - exp(-s * 185)));
    return tanh(1.4 * sin(phi)) * exp(-s * decay) + 0.21 * noise() * exp(-140 * s);
  });
  noiseBand(t, 0.23, gain * 0.27, 0.003, 0.088, 0.002, 22, 0, 0.2);
}
function snap(t, gain) {
  voice(
    t,
    0.37,
    0.25 * gain,
    0,
    0.25,
    (s) => sin(tau * (168 * s + 0.49 * (1 - exp(-70 * s)))) * exp(-19 * s),
  );
  noiseBand(t, 0.33, 0.31 * gain, 0.092, 0.88, 0.0035, 15, -0.12, 0.42);
  noiseBand(t + 0.014, 0.35, 0.28 * gain, 0.03, 0.48, 0.003, 11, 0.2, 0.38);
}
function rush(t, len, vol, pan = 0) {
  for (const side of [-1, 1]) {
    let a = 0,
      b = 0;
    voice(t - len, len + 0.5, vol, pan + side * 0.22, 0.42, (s) => {
      const v = sat(s / len),
        w = v ** 2 * exp(-max(0, s - len) * 5),
        r = noise();
      a += (r - a) * (0.012 + 0.43 * w * w);
      b += (r - b) * 0.009;
      return (a - b) * w;
    });
  }
}
function bend(t, len, lo, hi, vol, pan = 0, fx = 0.4) {
  const k = Math.log(hi / lo) / len;
  voice(t, len, vol, pan, fx, (s, u) => {
    const p = (tau * lo * (exp(k * s) - 1)) / k;
    return sat(s * 46) * sat((1 - u) * 4) * (sin(p) + 0.31 * sin(2.01 * p) + 0.14 * sin(3.996 * p));
  });
}
// D minor, Bbmaj7, F add9, suspended C. The final bar resolves to an open ninth.
const harmony = [
  [26, [50, 57, 62, 64, 69]],
  [26, [50, 57, 62, 64, 69]],
  [22, [46, 53, 57, 62, 65]],
  [22, [46, 53, 57, 62, 65]],
  [29, [53, 60, 65, 67, 69]],
  [29, [53, 60, 65, 67, 69]],
  [24, [48, 55, 60, 64, 67]],
  [24, [48, 55, 60, 64, 67]],
  [26, [50, 57, 62, 65, 69]],
  [22, [46, 53, 57, 62, 65]],
  [29, [53, 60, 65, 67, 72]],
  [24, [48, 55, 60, 64, 67]],
  [22, [46, 53, 57, 62, 69]],
  [24, [48, 55, 60, 62, 67]],
  [26, [50, 57, 62, 64, 69]],
  [26, [50, 57, 62, 64, 69]],
];
for (let i = 0; i < 16; i++) {
  const [root, notes] = harmony[i],
    t = i * 2;
  if (i < 8 ? i % 2 === 0 : i !== 15)
    pad(
      t,
      notes,
      i < 8 || i === 14 ? 3.9 : 2,
      i < 4 ? 0.044 : i === 14 ? 0.063 : 0.056,
      i === 14 ? 0.09 : 0.33,
    );
  if (i < 2 || i === 4 || i === 14 || i === 15) {
    bass(t, root, 1.97, i === 15 ? 0.12 : 0.235, 1.2);
  } else {
    const shape = i >= 8 ? [0, 2, 3, 4, 6, 7, 8, 10, 12, 14, 15] : [0, 3, 6, 8, 11, 14];
    for (const hit of shape) {
      if (t + hit * 0.125 >= 25.5) break;
      bass(
        t + 0.125 * hit,
        root + (hit === 7 || hit === 15 ? 12 : 0),
        hit % 4 === 0 ? 0.226 : 0.116,
        hit % 4 === 0 ? 0.245 : 0.155,
        i < 8 ? 1.3 : 2.35,
      );
    }
  }
  const pattern = [0, 1, 2, 1, 4, 2, 3, 1, 0, 1, 2, 1, 4, 3, 2, 1];
  const step = i === 0 ? 8 : i < 2 || i === 4 ? 4 : i < 8 ? 2 : 1;
  if (i < 14)
    for (let j = 0; j < 16; j += step) {
      if (t + j * 0.125 >= 25.5) break;
      const key = pattern[j];
      pluck(
        t + j * 0.125,
        notes[key] + 12,
        (i === 0 ? 0.096 : i < 8 ? 0.08 : 0.068) * (j % 4 === 0 ? 1.32 : j % 2 === 0 ? 0.86 : 0.56),
        0.48 * sin(j * 3.9 + i),
        i < 2 ? 2.6 : 8.2,
      );
    }
  if (i === 0 || i === 4 || i === 14) drum(t, 1.1, true);
  if (i >= 2 && i < 13 && i !== 4) {
    for (const j of i < 8 ? [0, 1.25] : [0, 0.75, 1, 1.625])
      if (t + j < 25.5) drum(t + j, j === 0 ? 1 : 0.72);
    if (i >= 5) snap(t + 0.5, 0.69);
    if (t + 1.5 < 25.5) snap(t + 1.5, 0.81);
    for (let j = 0; j < 8; j++)
      if (t + j * 0.25 < 25.5)
        noiseBand(
          t + j * 0.25,
          0.14,
          j % 2 ? 0.08 : 0.047,
          0.36,
          0.98,
          0.002,
          36,
          j % 2 ? 0.45 : -0.33,
          0.08,
        );
  }
}
for (const [t, n, v] of [
  [0.5, 81, 0.1],
  [2, 76, 0.115],
  [3.5, 74, 0.096],
  [4, 77, 0.11],
  [5.5, 76, 0.102],
  [6, 72, 0.094],
  [8, 81, 0.12],
  [9.5, 79, 0.12],
  [10, 76, 0.091],
  [12, 79, 0.115],
  [13.5, 76, 0.11],
  [14, 74, 0.106],
  [15, 72, 0.12],
  [16, 81, 0.115],
  [17.5, 84, 0.087],
  [18, 82, 0.126],
  [19.5, 81, 0.096],
  [20, 79, 0.104],
  [21.5, 77, 0.089],
  [22, 76, 0.11],
  [23, 72, 0.13],
  [24, 74, 0.14],
  [26, 76, 0.113],
  [26.5, 79, 0.096],
  [27.25, 81, 0.11],
  [28, 86, 0.147],
  [29.5, 81, 0.095],
  [30, 76, 0.09],
])
  pluck(t, n, v, 0.34 * cos(t), 1.98);
// Layer the flight and interface cues into the score.
for (const side of [-1, 1]) noiseBand(0, 7.9, 0.21, 0.002, 0.024, 0.59, 0.09, side * 0.72, 0.15);
bend(0.02, 3.85, 48, 82, 0.092, -0.13);
rush(3.97, 1.32, 0.32);
bend(3.14, 0.87, 81, 205, 0.082);
rush(7.98, 1.08, 0.35);
bend(7.24, 0.74, 135, 535, 0.051);
bend(8, 1.04, 154, 39, 0.12);
drum(9.86, 0.68, true);
for (const t of [10.32, 11.72]) {
  bend(t, 0.52, 115, 482, 0.105, 0.33);
  noiseBand(t, 0.6, 0.14, 0.12, 0.57, 0.012, 3, 0.46);
  pluck(t + 0.07, 90, 0.062, 0.21, 8);
}
rush(11.99, 0.57, 0.18);
rush(15.98, 1.7, 0.41);
drum(16, 0.66, true);
for (const side of [-1, 1]) noiseBand(16, 4, 0.13, 0.002, 0.035, 0.25, 0.29, side * 0.62, 0.13);
bend(16, 1.8, 172, 49, 0.075, -0.54);
rush(19.98, 0.88, 0.29);
for (const t of [20.47, 20.97, 21.48, 21.97, 22.49]) {
  const pan = t % 1 > 0.8 ? -0.57 : 0.52;
  bend(t, 0.229, 824, 87, 0.112, pan, 0.46);
  noiseBand(t, 0.19, 0.145, 0.05, 0.67, 0.002, 18, pan, 0.22);
}
rush(23.48, 0.7, 0.32);
bend(23.52, 1.98, 43, 664, 0.092, 0, 0.57);
rush(25.47, 1.74, 0.5);
drum(25.51, 0.88, true);
for (let i = 0; i < 6; i++) pluck(25.76 + 0.24 * i, [81, 84, 86, 88, 91, 93][i], 0.056, 0.5 * sin(i), 8);
rush(27.96, 0.87, 0.32);
bend(28, 2.55, 74, 36.7, 0.18);
noiseBand(28, 3.3, 0.19, 0.01, 0.15, 0.03, 1.7);
// Stereo feedback delay and four diffuse tails.
for (const [seconds, level] of [
  [0.375, 0.22],
  [0.75, 0.102],
  [1.125, 0.05],
]) {
  const shift = Math.round(seconds * S) * 2;
  for (let i = shift; i < out.length; i++) out[i] += level * send[(i - shift) ^ 1];
}
for (const d of [0.0471, 0.0617, 0.0823, 0.1093, 0.1271, 0.1637]) {
  const n = Math.round(d * S) * 2,
    line = new Float32Array(n);
  let l = 0,
    r = 0;
  for (let i = 0; i < out.length; i += 2) {
    const j = i % n;
    l += 0.42 * (line[j] - l);
    r += 0.44 * (line[j + 1] - r);
    line[j] = send[i] + 0.72 * r;
    line[j + 1] = send[i + 1] + 0.71 * l;
    out[i] += 0.101 * l;
    out[i + 1] += 0.105 * r;
  }
}
for (let i = 0; i < N; i++) {
  const t = i / S,
    fade = sat((32 - t) / 1.63) ** 1.55 * sat(t * 70);
  for (const j of [2 * i, 2 * i + 1]) out[j] = 0.91 * tanh(1.41 * (dry[j] + out[j])) * fade;
}
fs.writeFileSync(process.argv[2] || '/tmp/vmfilm/score.raw', Buffer.from(out.buffer));

// Crossfade before each downbeat so the attack lands on the new shot.
if (process.argv[3]) {
  const vertical = new Float32Array(18 * S * 2);
  for (const [start, source, len] of [
    [0, 2, 4],
    [4, 10, 2],
    [6, 16, 2],
    [8, 22, 10],
  ]) {
    const lead = start ? Math.round(0.052 * S) : 0;
    for (let i = -lead; i < len * S; i++) {
      const mix = start ? sat(1 + i / lead) : sat(i / (S * 0.117));
      for (let c = 0; c < 2; c++) {
        const k = 2 * (start * S + i) + c;
        vertical[k] = vertical[k] * (1 - mix) + out[(source * S + i) * 2 + c] * mix;
      }
    }
  }
  fs.writeFileSync(process.argv[3], Buffer.from(vertical.buffer));
}
