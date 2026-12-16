import {
  Aperture,
  AudioLines,
  VolumeOff,
  Settings2,
  ChevronLeft,
  ChevronRight,
  X,
  Map,
  Rocket,
  Crosshair,
  BriefcaseBusiness,
  MessageSquare,
  ScanLine,
  Pickaxe,
  ArrowRight,
  Wallet,
  Shield,
  Zap,
  Box,
  Users,
  User,
  LockKeyhole,
  Mail,
  ChevronUp,
  ChevronDown,
  BookOpen,
  Orbit,
  Compass,
  Fuel,
  PlaneLanding,
  Package,
  CircleDot,
  Trophy,
  LogOut,
  NotebookText,
  ArrowUpRight,
  type IconNode,
} from 'lucide';
const symbols: Record<string, IconNode> = {
  audio: AudioLines,
  muted: VolumeOff,
  settings: Settings2,
  left: ChevronLeft,
  right: ChevronRight,
  close: X,
  map: Map,
  ship: Rocket,
  fire: Crosshair,
  market: BriefcaseBusiness,
  chat: MessageSquare,
  scan: ScanLine,
  mine: Pickaxe,
  arrow: ArrowRight,
  coin: Wallet,
  shield: Shield,
  warp: Zap,
  cargo: Box,
  clan: Users,
  user: User,
  password: LockKeyhole,
  email: Mail,
  up: ChevronUp,
  down: ChevronDown,
  help: BookOpen,
  planet: Orbit,
  nav: Compass,
  fuel: Fuel,
  dock: PlaneLanding,
  box: Package,
  aim: CircleDot,
  awards: Trophy,
  logout: LogOut,
  quests: NotebookText,
  camera: Aperture,
  external: ArrowUpRight,
};
export function icon(name: string) {
  return (
    '<svg class="glyph" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">' +
    symbols[name]
      .map(
        ([tag, attrs]) =>
          '<' +
          tag +
          ' ' +
          Object.entries(attrs)
            .map(([k, v]) => k + '="' + v + '"')
            .join(' ') +
          '/>',
      )
      .join('') +
    '</svg>'
  );
}
export class Sound {
  context?: AudioContext;
  enabled = false;
  private engine?: GainNode;
  private phrase = 0;
  private next = 0;
  private tone(f: number, duration: number, volume: number, final = f) {
    const c = this.context!;
    const osc = c.createOscillator(),
      gain = c.createGain();
    osc.type = duration > 3 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(f, c.currentTime);
    osc.frequency.exponentialRampToValueAtTime(final, c.currentTime + duration);
    gain.gain.setValueAtTime(0.0001, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(volume, c.currentTime + Math.min(1.2, duration * 0.18));
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + duration);
    osc.connect(gain).connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + duration);
  }
  toggle() {
    if (!this.context) {
      const c = (this.context = new AudioContext());
      this.engine = c.createGain();
      this.engine.gain.value = 0;
      const hum = c.createOscillator();
      hum.frequency.value = 48;
      hum.type = 'triangle';
      hum.connect(this.engine).connect(c.destination);
      hum.start();
    }
    this.enabled = !this.enabled;
    if (this.enabled) {
      void this.context.resume();
      this.play('start');
    } else void this.context.suspend();
  }
  play(kind: string) {
    if (!this.enabled) return;
    if (kind === 'fire') this.tone(820, 0.25, 0.08, 64);
    else if (kind === 'mine') this.tone(115, 0.65, 0.045, 550);
    else if (kind === 'warp') this.tone(43, 1.7, 0.095, 1030);
    else if (kind === 'damage') this.tone(89, 0.48, 0.15, 25);
    else this.tone(520, 0.21, 0.051, 770);
  }
  update(thrust: number) {
    const c = this.context;
    if (!this.enabled || !c) return;
    this.engine!.gain.setTargetAtTime(0.038 * Math.abs(thrust), c.currentTime, 0.15);
    if (c.currentTime > this.next) {
      const note = [110, 165, 220, 146.83, 130.81, 196, 164.81, 246.94][this.phrase++ % 8];
      this.tone(note, 7, 0.044, note * 1.007);
      this.tone(note * 1.5, 6, 0.021);
      this.next = c.currentTime + 2.5;
    }
  }
}
