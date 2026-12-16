import { Vector3 } from 'three';
import type { Space } from './space';
import { byId } from './types';

const shortcuts: Record<string, string> = {
  c: 'camera',
  e: 'dock',
  f: 'mine',
  ' ': 'fire',
  m: 'map',
  q: 'scannode',
  g: 'go',
  b: 'stop',
};
export class FlightInput {
  private held = new Set<string>();
  private previous = 0;
  private lastSent = 0;
  private lastVector = '';
  private x = 0;
  private y = 0;
  private stick = byId('joystick');
  private drag?: { x: number; y: number; distance: number };
  constructor(
    private space: Space,
    private send: (key: string, data?: object) => boolean,
    action: (name: string) => void,
    private active: () => boolean,
    close: () => void,
  ) {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (k === 'escape') {
        close();
        return;
      }
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        !active() ||
        (e.target as Element)?.matches('input,select,textarea')
      )
        return;
      if (space.mapping && k !== 'm') return;
      if (shortcuts[k]) {
        e.preventDefault();
        if (!e.repeat) action(shortcuts[k]);
      } else this.held.add(k);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.reset();
    });
    document.addEventListener('focusin', (e) => {
      if ((e.target as Element).matches('input,select,textarea')) this.reset();
    });
    const canvas = byId('view');
    canvas.onpointerdown = (e) => {
      if (!active()) return;
      canvas.setPointerCapture(e.pointerId);
      this.drag = { x: e.clientX, y: e.clientY, distance: 0 };
    };
    canvas.onpointermove = (e) => {
      const d = this.drag;
      if (!d) return;
      const dx = e.clientX - d.x,
        dy = e.clientY - d.y;
      d.x = e.clientX;
      d.y = e.clientY;
      d.distance += Math.abs(dx) + Math.abs(dy);
      if (space.mapping) space.tilt += dx * 0.007;
      else {
        space.yaw -= dx * 0.005;
        space.pitch -= dy * 0.005;
      }
    };
    canvas.onpointerup = (e) => {
      if (this.drag && this.drag.distance < 7) space.pick(e.clientX, e.clientY);
      this.drag = undefined;
    };
    canvas.onpointercancel = () => {
      this.drag = undefined;
    };
    canvas.onwheel = (e) => {
      space.zoom = Math.min(2.5, Math.max(0.55, space.zoom + e.deltaY * 0.002));
    };
    const stick = this.stick;
    const steer = (e: PointerEvent) => {
      const r = stick.getBoundingClientRect(),
        size = r.width * 0.34;
      const x = e.clientX - r.left - r.width / 2,
        y = e.clientY - r.top - r.height / 2;
      const scale = Math.max(size, Math.hypot(x, y));
      this.x = x / scale;
      this.y = -y / scale;
      this.knob(size);
    };
    stick.onpointerdown = (e) => {
      stick.setPointerCapture(e.pointerId);
      steer(e);
    };
    stick.onpointermove = (e) => {
      if (stick.hasPointerCapture(e.pointerId)) steer(e);
    };
    stick.onlostpointercapture = () => {
      this.x = this.y = 0;
      this.knob(0);
    };
    document.querySelectorAll<HTMLElement>('[data-hold]').forEach((btn) => {
      btn.onpointerdown = (e) => {
        btn.setPointerCapture(e.pointerId);
        this.held.add(btn.dataset.hold!);
      };
      btn.onlostpointercapture = () => this.held.delete(btn.dataset.hold!);
    });
  }
  private knob(size: number) {
    (this.stick.firstElementChild as HTMLElement).style.transform =
      'translate(' + this.x * size + 'px,' + -this.y * size + 'px)';
  }
  reset() {
    this.held.clear();
    this.x = this.y = 0;
    this.knob(0);
    this.drag = undefined;
    if (this.lastVector && this.active()) this.send('stoppilot');
    this.lastVector = '';
  }
  update(t: number) {
    const dt = Math.min(0.075, (t - this.previous) / 1000);
    this.previous = t;
    if (!this.active() || this.space.mapping) return;
    const s = this.space,
      key = (...keys: string[]) => Number(keys.some((k) => this.held.has(k)));
    s.turn = key('a', 'arrowleft') - key('d', 'arrowright') - this.x;
    s.yaw += s.turn * dt * 1.65;
    s.pitch = Math.max(
      -Math.PI / 2,
      Math.min(Math.PI / 2, s.pitch + dt * (key('arrowup') - key('arrowdown'))),
    );
    s.roll += dt * 1.6 * (key('z') - key('x'));
    s.throttle = key('w') - key('s') + this.y;
    const lift = key('r') - key('v');
    if (!lift && Math.abs(s.throttle) < 0.075) {
      if (this.lastVector) this.send('stoppilot');
      this.lastVector = '';
      return;
    }
    if (this.lastVector && t - this.lastSent < 100) return;
    const v = new Vector3(0, 0, -s.throttle).applyQuaternion(s.orientation());
    const data = { x: +v.x.toFixed(3), y: +v.z.toFixed(3), z: +(v.y + lift).toFixed(3) };
    const val = JSON.stringify(data);
    if (this.lastVector !== val || t - this.lastSent > 800) {
      this.send('pilot', data);
      this.lastVector = val;
      this.lastSent = t;
    }
  }
}
