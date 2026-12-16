import * as T from 'three';
import { globe, rocks } from '../flight/space';
import { ship, port, glow, landscape } from '../flight/models';
import { space as s, sync, live } from '../flight/main';

const vertical = innerHeight > innerWidth;
const W = vertical ? 1080 : 1920,
  H = vertical ? 1920 : 1080,
  el = (id) => document.getElementById(id),
  vec = (...v) => new T.Vector3(...v);
const { sin, cos, PI, pow, min, max } = Math,
  sat = (v) => min(1, max(0, v)),
  ease = (u) => sat(u) ** 2 * (3 - 2 * sat(u)),
  out = (u) => 1 - pow(1 - sat(u), 3);
const canvas = document.createElement('canvas');
canvas.width = W;
canvas.height = H;
const c = canvas.getContext('2d', { alpha: false });
const ice = '#76efff',
  white = '#f2fbff';
const stage = new T.Scene(),
  cam = new T.PerspectiveCamera(44, W / H, 0.08, 1400);
const backdrop = s.skyDome.clone(),
  sun = s.sun.clone(),
  warm = new T.DirectionalLight(0xffe5bf, 3.2),
  rim = new T.DirectionalLight(0x44bcff, 3.5);
stage.add(backdrop, sun, warm, rim, new T.HemisphereLight(0xc6eaff, 0x465786, 1.15));
const objects = [];
function asset(m) {
  objects.push(m);
  stage.add(m);
  return m;
}
function place(m, x, y, z, scale = 1, xr = 0, yr = 0, zr = 0) {
  m.visible = true;
  m.position.set(x, y, z);
  m.scale.setScalar(scale);
  m.rotation.set(xr, yr, zr, 'YXZ');
  return m;
}
function look(x, y, z, a, b, d, fov = 44, roll = 0) {
  cam.position.set(x, y, z);
  cam.lookAt(a, b, d);
  cam.rotateZ(roll);
  cam.fov = fov;
  cam.updateProjectionMatrix();
  backdrop.position.copy(cam.position);
}
const blue = asset(globe(1, 0)),
  ring = asset(globe(1, 1)),
  moon = asset(globe(1, 0, true)),
  belt = asset(rocks(200, 10)),
  belt2 = asset(rocks(125, 10));
const scout = asset(ship('SCOUT', '#04cdeb', 1)),
  fighter = asset(ship('INTERCEPTOR', '#ff632c', 2)),
  hauler = asset(ship('HAULER', '#ffc037', 1)),
  wing = asset(ship('SCOUT', '#acddfa')),
  station = asset(port()),
  gate = asset(port(true)),
  base = asset(landscape(4)),
  foe = asset(ship('INTERCEPTOR', '#fc4242', 0, true));
const target = asset(new T.Group());
glow(target, 0, 0, 0, 2, '#f8b956');
const laser = asset(
  new T.Mesh(
    new T.CylinderGeometry(0.018, 0.018, 1, 8),
    new T.MeshBasicMaterial({ color: 0x93ffff, transparent: true, blending: T.AdditiveBlending }),
  ),
);
function beam(a, b) {
  const delta = b.clone().sub(a);
  place(laser, ...a.clone().lerp(b, 0.5).toArray());
  laser.scale.y = delta.length();
  laser.quaternion.setFromUnitVectors(vec(0, 1, 0), delta.normalize());
}
const jets = [scout, fighter, hauler, wing, foe].flatMap((m) => m.children.filter((o) => o.name === 'jet'));
for (const o of jets) {
  const trail = glow(o.parent, o.position.x, o.position.y, 2.65, 2.3, '#269aff');
  trail.material.opacity = 0.47;
}
let replay, chart;
const route = new T.Group(),
  stops = [];
let head;
let frame = 0;

function radial(x, y, r, col) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col);
  g.addColorStop(1, '#0000');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}
function block(x, y, w, h, col) {
  c.fillStyle = col;
  c.fillRect(x, y, w, h);
}
function stripe(x, y, l, col = ice) {
  block(x, y, l, 3, col);
}
function txt(value, x, y, size, spacing, color = white, align = 'left', font = 'Orbitron', weight = 800) {
  c.font = weight + ' ' + size + 'px "' + font + '"';
  c.textAlign = align;
  c.fillStyle = color;
  c.letterSpacing = spacing + 'px';
  c.fillText(value, x, y);
}
function mono(value, x, y, size = 22, spacing = 4, color = ice, align = 'left') {
  txt(value, x, y, size, spacing, color, align, 'IBM Plex Mono', 500);
}
function brand(x, y, k) {
  c.save();
  c.translate(x - 29 * k, y - 25 * k);
  c.scale(k, k);
  c.fillStyle = ice;
  c.fill(new Path2D('M0 2h12l17 29L46 2h12L29 50z M19 2h20L29 19z'));
  c.restore();
}
function fadeInOut(t, dur) {
  return ease(t / 0.32) * ease((dur - t) / 0.33);
}
function shade(side, amount = 1) {
  const grad = c.createLinearGradient(side === 1 ? 0 : W, 0, side === 1 ? W : 0, 0);
  grad.addColorStop(0, 'rgba(1,7,17,' + 0.88 * amount + ')');
  grad.addColorStop(0.26, 'rgba(3,10,20,' + 0.65 * amount + ')');
  grad.addColorStop(0.63, '#03122200');
  c.fillStyle = grad;
  c.fillRect(0, 0, W, H);
}
function title(t, d, small, lines, x = 135, y = 664, size = 79, shadeDir = 1) {
  c.save();
  c.globalAlpha = fadeInOut(t, d);
  shade(shadeDir);
  c.translate(x + 24 * (out(t / 0.6) - 1), y);
  c.shadowColor = '#020813b0';
  c.shadowBlur = 18;
  stripe(0, -69, 49 * out(t / 0.54));
  mono(small, 76, -60, 23, 4.6);
  for (let i = 0; i < lines.length; i++) {
    const progress = out((t - i * 0.07) / 0.48);
    c.save();
    c.beginPath();
    c.rect(-4, i * size * 1.12 - 43, 1100, size * 1.15);
    c.clip();
    txt(lines[i], 0, 24 + i * size * 1.12 + (1 - progress) * size, size, 1.4, i === 0 ? white : ice);
    c.restore();
  }
  c.restore();
}
function grade() {
  const g = c.createRadialGradient(W * 0.5, H * 0.46, 250, W * 0.5, H * 0.49, 1180);
  g.addColorStop(0, '#00000000');
  g.addColorStop(0.59, '#02092018');
  g.addColorStop(1, '#0004119e');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  const bar = c.createLinearGradient(0, 0, 0, H);
  bar.addColorStop(0, '#02081760');
  bar.addColorStop(0.2, '#03071500');
  bar.addColorStop(0.7, '#03071500');
  bar.addColorStop(1, '#0307158c');
  c.fillStyle = bar;
  c.fillRect(0, 0, W, H);
}
function flash(time, duration, color = '#b2faff') {
  const v = Math.max(0, 1 - Math.abs(frame / 30 - time) / duration);
  if (v <= 0) return;
  c.save();
  c.globalCompositeOperation = 'screen';
  c.globalAlpha = v ** 2;
  block(0, 0, W, H, color);
  radial(W * 0.5, H * 0.5, 1350, 'white');
  c.restore();
}
function scene(t) {
  for (const m of objects) m.visible = false;
  stage.fog = null;
  sun.visible = true;
  sun.children[2].visible = true;
  warm.position.set(-6, 5, 2);
  rim.position.set(5, -1, -6);
  warm.intensity = 3.45;
  rim.intensity = 3.1;
  backdrop.rotation.set(0, 0.35, 0);
  for (const o of jets) o.scale.setScalar(1.68 + 0.06 * sin(t * 37));
  if (t < 4) {
    const u = t / 4;
    backdrop.rotation.y = 0.67;
    warm.position.set(-11, 5, -13);
    warm.intensity = 4.9;
    place(blue, 10.4, 6, -24, 14.5, 0, 0.02 + t * 0.04);
    place(moon, -10.6, 3.55, -14, 1.15);
    place(sun, 1.9, 2.3, -22);
    if (frame >= 0) place(station, -4, -0.38, -7, 1.26, 0.02, t * 0.12, -0.12);
    place(
      scout,
      1.12 + 0.76 * u,
      0.18 + 0.44 * u,
      0.84 - 5 * u ** 3,
      0.72,
      0,
      -0.58 - 0.24 * u,
      -0.13 * sin(u * PI),
    );
    look(-3.9 + 5.45 * u, 1.9 - 0.58 * u, 6.1 - 1.4 * u, 0.3, 0.78, -0.9, 48 - 4 * u, 0.075 - 0.12 * u);
  } else if (t < 10) {
    const u = (t - 8) / 2;
    stage.fog = new T.FogExp2(0x8299b1, 0.026);
    place(base, 0, 0, 0);
    base.getObjectByName('drill').visible = false;
    place(scout, 0, 1.15 + 4 * (1 - u) ** 3, 0.14, 0.6, 0, -0.32, 0.11 * (1 - u));
    place(sun, -88, 44, -135);
    sun.children[2].visible = false;
    backdrop.rotation.y = 1.1;
    look(5.2 - 2.6 * u, 2.3 + 4 * (1 - u) ** 2, 6.5, 0, 1.05 + 4 * (1 - u) ** 2, 0, 47, -0.04 + 0.04 * u);
  } else if (t < 16) {
    const u = (t - 12) / 4;
    stage.fog = new T.FogExp2(0x7589aa, 0.024);
    place(base, 0, 0, 0);
    base.getObjectByName('drill').visible = false;
    place(scout, 0, 1.22 + 0.05 * cos(t * 2), 0, 0.64, 0, -0.32, 0);
    place(sun, 36, 22, -135);
    sun.children[2].visible = false;
    place(moon, 31, 19, -70, 10, 0.06, t * 0.02);
    warm.position.set(-5, 3, 1);
    const a = -0.25 + 0.86 * u;
    look(
      sin(a) * (8 + 5 * u),
      2.3 + 4.5 * u,
      cos(a) * (8 + 5 * u),
      -2.1 - u,
      1.27,
      -1.5,
      49,
      -0.03 + 0.04 * u,
    );
  } else if (t < 20) {
    const u = (t - 16) / 4;
    place(ring, -11, 7, -29, 11.9, 0, 0.64 + t * 0.055, -0.12);
    place(moon, 15, -1, -38, 3.5);
    place(sun, 12, 6, -22);
    backdrop.rotation.y = 1.16;
    place(hauler, -1.6, 1.95, -4 - 3 * u, 0.81, 0, 0.05, 0);
    place(scout, -1.4, -0.42, 0.58 - 3.2 * u, 0.65, 0.04, 0.06, -0.15 + 0.17 * sin(t * 2));
    place(fighter, 3, 0.22, -3.5 - 6 * u, 0.57, 0.06, 0.17, 0.12);
    place(wing, -6.5, 0.88, -2 - 6 * u, 0.48, -0.06, -0.15, 0.2);
    const a = -0.92 + 1.2 * u;
    look(-1 + sin(a) * 7, 1.7 + cos(PI * u), cos(a) * 7 - 3 * u, 1.12, 0.08, -1 - 4 * u, 54, 0.12 - 0.21 * u);
  } else if (t < 23.5) {
    const u = (t - 20) / 3.5;
    backdrop.rotation.y = 3.18;
    place(blue, 16, 11, -32, 11, 0, t * 0.046);
    place(sun, -26, 4, -102);
    place(belt, -7, -3, -21 + 34 * u, 1.32, 0.43, 0.32, -0.17);
    place(belt2, 10, 2, -32 + 40 * u, 1.34, -0.4, 0.4, 0);
    const x = sin(u * 6.1) * 1.27;
    place(fighter, x, -0.35 + sin(t * 3) * 0.14, 0, 0.48, 0.01, -0.15 * cos(u * 6.1), -0.34 * cos(u * 6.1));
    place(foe, -2 + 4 * u, 1.6 - 1.5 * u, -10 + 2 * u, 0.52, 0, -0.1, 0.34 * sin(u * 7));
    look(x * 0.9, 1.1, 4.1, x * 0.6, 0.42, -6, 56, -0.145 * cos(u * 6.1));
    const v = t - 20;
    if ([0.47, 1.48, 2.49].some((k) => v >= k && v < k + 0.22)) {
      beam(fighter.position, foe.position);
      place(target, ...foe.position.toArray(), 1.6);
    } else if ((v > 0.97 && v < 1.2) || (v > 1.97 && v < 2.1)) {
      beam(foe.position, vec(x + 0.88, -0.12, 0.28));
    }
  } else if (t < 25.5) {
    const u = (t - 23.5) / 2;
    backdrop.rotation.y = 1.3;
    place(sun, 36, 21, -132);
    place(blue, -33, 1, -70, 17, 0, t * 0.04);
    place(gate, 0, 0, -18 + 22 * pow(u, 1.85), 4.25, PI / 2, t * 0.16, 0.15);
    place(scout, 0, -0.65 + 0.49 * u, 0, 0.44, 0, 0, -0.54 * cos(u * PI));
    look(1.65 * (1 - u), 1.15 - 0.74 * u, 4.32 - 0.65 * u, 0, 0.3, -4, 49 + 18 * u, 0.17 - 0.31 * u);
  } else if (t < 28) {
    const u = (t - 25.5) / 2.5;
    sun.visible = false;
    chart.visible = true;
    chart.rotation.y = 0.2 + u * 0.45;
    look(0, 4.6 + 3.4 * u, 6 + 1.8 * u, -3.3, 0, 0, 49, 0.08);
    const q = 9 * ease(u * 1.12);
    for (let i = 0; i < 9; i++) {
      const segment = route.children[i];
      segment.scale.y = max(0.0001, sat(q - i));
      segment.visible = q > i;
      const a = stops[i],
        b = stops[i + 1];
      segment.position.copy(a).lerp(b, sat(q - i) / 2);
    }
    const j = min(8, Math.floor(q));
    head.position.copy(stops[j]).lerp(stops[j + 1], q - j);
    head.scale.setScalar(1.67 + 0.25 * sin(u * 27));
  } else {
    const u = (t - 28) / 4;
    backdrop.rotation.y = 0.56 + 0.092 * u;
    place(blue, 0, -28 + 1.8 * u, -33, 23.35, 0, t * 0.025);
    place(moon, 13, 5.8, -31, 1.6);
    place(sun, -30, -5.5, -62);
    warm.position.set(-8, 13, -18);
    look(0, 0.1, 7, 0, 0.1, 0, 43 - 2 * u);
  }
  if (vertical) {
    if (t < 4) {
      const u = t / 4;
      place(blue, 3.8, 8, -24, 12.2, 0, 0.05 + t * 0.045);
      place(station, -2.4, -2.4, -8, 1.4, 0, 0.12 * t, -0.12);
      place(scout, 1.37, 0.2, -u, 0.68, 0, -0.48 - 0.3 * u, -0.11);
      look(-2.8 + 5 * u, 2.7 - u, 7.3 + 0.7 * u, 1.25, 0.74, -u, 62, 0.14 - 0.21 * u);
    } else if (t >= 16 && t < 20) {
      const u = (t - 16) / 4;
      place(hauler, -2.38, 1.42, -4 - 3 * u, 0.65, 0, 0.05, 0);
      place(fighter, 1.32, 0.54, -3.4 - 5 * u, 0.57, 0.06, 0.17, 0.1);
      place(scout, -1, -1.01, 0.45 - 3 * u, 0.59, 0.04, 0.06, -0.1 + 0.2 * sin(t * 2));
      place(ring, -5.9, 14, -30, 14.3, 0, t * 0.06);
      moon.visible = false;
      const a = -0.55 + 0.92 * u;
      look(
        -1 + sin(a) * 8,
        2 + cos(u * PI),
        cos(a) * 8 - 3 * u,
        -0.74,
        0.42,
        -3 * u - 1,
        68,
        0.12 - 0.18 * u,
      );
    } else if (t >= 20 && t < 23.5) {
      const u = (t - 20) / 3.5,
        x = sin(u * 6.1) * 1.27;
      look(x * 0.89, 1.6, 5.4, x * 0.78, 0.35, -4, 68, -0.23 * cos(u * 6.1));
      place(blue, 10, 15, -32, 13, 0, t * 0.046);
    } else if (t >= 23.5 && t < 25.5) {
      const u = (t - 23.5) / 2;
      look(0.97 * (1 - u), 1.47 - 0.93 * u, 5.8 - 0.33 * u, 0, 0.47, -4, 72 + 13 * u, 0.19 - 0.31 * u);
      place(blue, -14, 14, -70, 21, 0, t * 0.04);
    } else if (t >= 25.5 && t < 28) {
      const u = (t - 25.5) / 2.5;
      look(0, 6.3 + 4 * u, 7.1 + u, -0.53, 1.8, 0.67, 74, -0.14);
    } else if (t >= 28) {
      const u = (t - 28) / 4;
      place(moon, 7.8, 9.8, -31, 1.82);
      place(sun, -16, -4, -54);
      place(blue, 0, -37 + 2 * u, -33, 23, 0, t * 0.026);
      look(0, 0, 7, 0, 0, 0, 69 - 4 * u);
    }
  }
  s.renderer.render(stage, cam);
  c.drawImage(el('view'), 0, 0, W, H);
  grade();
}
function cards(t) {
  if (t < 4) {
    title(t - 0.28, 3.52, 'NEW HORIZON  /  0-0', ['ONE SHIP.'], 111, 918, 87);
    c.save();
    c.globalAlpha = ease((t - 0.17) / 0.52) * ease((3.9 - t) / 0.33);
    brand(147, 121, 1.12);
    txt('VOIDMARK', 203, 135, 35, 6.1);
    c.restore();
    block(0, 0, W, H, 'rgba(1,4,11,' + (1 - ease(t / 0.57)) + ')');
  } else if (t >= 12 && t < 16) title(t - 12, 4, 'PLANETARY MINING', ['BUILD YOUR', 'COLONY.'], 119, 663, 77);
  else if (t >= 16 && t < 20) title(t - 16, 4, 'MULTIPLAYER', ['FLY', 'TOGETHER.'], 1152, 649, 78, -1);
  else if (t >= 25.5 && t < 28) title(t - 25.5, 2.5, 'ONE SHARED GALAXY', ['100', 'SECTORS.'], 132, 540, 98);
  else if (t >= 28) {
    const u = t - 28;
    block(0, 0, W, H, '#000b1f64');
    radial(963, 633, 670, '#0106179e');
    c.save();
    c.globalAlpha = ease(u / 0.42) * ease((4 - u) / 0.4);
    const factor = 1 - 0.065 * out(u / 3.7);
    c.translate(W / 2, 453);
    c.scale(factor, factor);
    c.shadowColor = '#00121d';
    c.shadowBlur = 28;
    brand(0, -157, 2.17);
    txt('VOIDMARK', 10, 64, 150, 20 + 9 * out(u / 3.6), white, 'center');
    c.restore();
    c.save();
    c.globalAlpha = ease((u - 0.42) / 0.49) * ease((4 - u) / 0.4);
    mono('MULTIPLAYER SPACE RPG   /   IN YOUR BROWSER', 963, 616, 29, 5, ice, 'center');
    c.globalAlpha *= ease((u - 0.75) / 0.48);
    c.shadowColor = '#00030b';
    c.shadowBlur = 18;
    mono('PRIVATE ALPHA    /    ASK FOR AN INVITE', 963, 874, 30, 5, white, 'center');
    stripe(898, 765, 124);
    c.restore();
    block(0, 0, W, H, 'rgba(0,2,6,' + (1 - ease((4 - u) / 0.43)) + ')');
  }
  if (t >= 8) flash(8, 0.34, '#b4efff');
  flash(25.5, 0.34);
  flash(28, 0.19);
}
function verticalTitles(t) {
  const copy = (msg, small, u, total, y = 398) => {
    c.save();
    c.globalAlpha = fadeInOut(u, total);
    radial(540, y - 48, 700, '#02091be6');
    c.shadowColor = '#010613';
    c.shadowBlur = 20;
    mono(small, 543, y - 99, 33, 5, ice, 'center');
    txt(msg, 545, y + 23 + 22 * (1 - out(u / 0.6)), 85, 3, white, 'center');
    c.restore();
  };
  if (t < 2) {
    copy('ONE SHIP.', 'NEW HORIZON   /   0-0', t, 2, 1470);
    c.save();
    c.globalAlpha = fadeInOut(t, 2);
    brand(304, 238, 1.35);
    txt('VOIDMARK', 365, 253, 49, 5);
    c.restore();
    block(0, 0, W, H, 'rgba(1,4,11,' + (1 - ease(t / 0.32)) + ')');
  } else if (t >= 6 && t < 8) copy('TOGETHER.', 'FLY THE FRONTIER', t - 6, 2, 423);
  else if (t >= 11.5 && t < 14) copy('100 SECTORS.', 'ONE SHARED GALAXY', t - 11.5, 2.5, 496);
  else if (t >= 14) {
    const u = t - 14;
    block(0, 0, W, H, '#010a1e42');
    radial(540, 896, 710, '#000613b0');
    c.save();
    c.globalAlpha = ease(u / 0.45) * ease((4 - u) / 0.48);
    c.shadowColor = '#000513';
    c.shadowBlur = 28;
    brand(540, 602, 2.38);
    txt('VOIDMARK', 545, 829, 101, 6 + 5 * out(u / 3.45), white, 'center');
    c.globalAlpha *= ease((u - 0.32) / 0.4);
    mono('MULTIPLAYER SPACE RPG', 543, 925, 36, 5, ice, 'center');
    mono('PLAY IN YOUR BROWSER', 543, 998, 33, 5, white, 'center');
    c.globalAlpha *= ease((u - 0.68) / 0.46);
    radial(540, 1342, 455, '#030c22c4');
    stripe(456, 1230, 168);
    mono('PRIVATE ALPHA', 543, 1321, 38, 5, ice, 'center');
    mono('ASK FOR AN INVITE', 543, 1395, 34, 5, white, 'center');
    c.restore();
    block(0, 0, W, H, 'rgba(0,2,6,' + (1 - ease((4 - u) / 0.48)) + ')');
  }
  flash(11.5, 0.31);
  flash(14, 0.18);
}
function gameplay(t) {
  const mining = t >= 10;
  const u = (t - (mining ? 10 : 4)) / (mining ? 2 : 4);
  const i = min(42, Math.floor(u * 42)),
    tr = replay.shots[i],
    next = replay.shots[i + 1],
    sub = u * 42 - i;
  const snap = mining ? (u < 0.16 ? replay.landing : replay.mines[+(u >= 0.86)]) : tr;
  const p = structuredClone(snap.pilot);
  if (!mining)
    for (const k of ['x', 'y', 'z']) p.position[k] += (next.pilot.position[k] - p.position[k]) * sub;
  live();
  sync(p, snap.world);
  el('notice').textContent = '';
  s.clock.elapsedTime = mining ? 10 + u * 2 : t;
  s.clock.getDelta = () => 1 / 30;
  s.flight.copy(vec(p.position.x, p.position.z, p.position.y));
  s.lastUpdate = performance.now();
  s.craft.quaternion.copy(s.orientation());
  s.zoom = mining ? 1 : 1.08 - 0.16 * u;
  if (mining) {
    s.landing = 0;
    if (snap.mine) {
      const phase = (u - 0.16) % 0.7;
      if (phase < 0.39) {
        if (!s.sparkles.size) s.beam(p.position, p.position, '#77ffda', true, 0.78);
        el('notice').textContent =
          '+' + snap.mine.amount + ' Copper Ore  /  ' + p.cargoUsed + ' of ' + p.cargoLimit;
      }
    }
  }
  s.draw(p, 'PLANET_0_0');
  if (vertical && mining) {
    s.camera.position.set(7 + 1.7 * u, 3.98 + u, 6.02 - 1.94 * u);
    s.camera.lookAt(1.31 + 0.49 * u, 1.02, -0.96);
    s.camera.fov = 58;
    s.camera.updateProjectionMatrix();
    s.skyDome.position.copy(s.camera.position);
    s.renderer.render(s.scene, s.camera);
  }
  el('entry').style.display = 'block';
  el('entry').style.opacity = String(
    mining ? (vertical ? 0.95 * (1 - ease(u / 0.115)) : 0) : sat((u - 0.925) / 0.075) ** 2 * 0.9,
  );
  el('entry')
    .getAnimations()
    .forEach((a) => a.cancel());
}
window.reel = (n) => {
  frame = n;
  const a = n / 30;
  if (n === -2) {
    scene(1.94);
    return canvas.toDataURL('image/webp', 0.88);
  }
  if (n === -1) {
    scene(1.94);
    shade(1);
    c.save();
    c.shadowColor = '#000914';
    c.shadowBlur = 25;
    brand(181, 367, 2.36);
    txt('VOIDMARK', 105, 559, 103, 8);
    stripe(112, 643, 88);
    mono('PRIVATE ALPHA TRAILER', 235, 655, 34, 5);
    c.restore();
    return canvas.toDataURL('image/jpeg', 0.98);
  }
  const t = !vertical
    ? a
    : a < 2
      ? a * 2
      : a < 4
        ? 4 + (a - 2) * 2
        : a < 6
          ? 10 + a - 4
          : a < 8
            ? 16 + (a - 6) * 2
            : a < 10
              ? 20 + (a - 8) * 1.75
              : a < 11.5
                ? 23.5 + ((a - 10) * 4) / 3
                : a + 14;
  if ((t >= 4 && t < 8) || (t >= 10 && t < 12)) {
    gameplay(t);
    return null;
  }
  scene(t);
  if (vertical) verticalTitles(a);
  else cards(t);
  return canvas.toDataURL('image/jpeg', 0.96);
};
async function init() {
  replay = await (await fetch('/run.json')).json();
  await Promise.all([
    document.fonts.load('800 124px Orbitron'),
    document.fonts.load('500 24px "IBM Plex Mono"'),
    document.fonts.load('500 24px Barlow'),
  ]);
  s.toggleMap(replay.landing.world);
  chart = asset(s.chart);
  s.chart = undefined;
  chart.add(route);
  for (const [i, k] of [70, 71, 61, 62, 52, 53, 43, 44, 34, 35].entries()) {
    const point = chart.getObjectByName('S-' + (k % 10) + '-' + Math.floor(k / 10));
    stops.push(point.position);
    if (i === 0) continue;
    const line = new T.Mesh(
      new T.CylinderGeometry(0.021, 0.021, 1, 8),
      new T.MeshBasicMaterial({ color: '#80ffdc' }),
    );
    const delta = stops[i].clone().sub(stops[i - 1]);
    line.geometry.scale(1, delta.length(), 1);
    line.quaternion.setFromUnitVectors(vec(0, 1, 0), delta.normalize());
    route.add(line);
  }
  head = glow(chart, 0, 0, 0, 2, '#9dffdd');
  s.renderer.setPixelRatio(1);
  s.renderer.setSize(W, H, false);
  while (
    !blue.children[0].material.map.image ||
    !backdrop.material.map.image ||
    !moon.children[0].material.map.image
  )
    await new Promise((r) => setTimeout(r, 30));
  window.ready = true;
}
init();
