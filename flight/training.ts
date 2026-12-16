import { byId as $, dist, readable, type Entity, type Pilot, type World } from './types';
import targets from '../src/data/training.json';

export const { minedUnits: mineTarget, soldUnits: saleTarget } = targets;
export const firstSurvey = 'SCAN_T1_01';
export const lessons = (p: Pilot) => p.onboarding.practice ?? p.onboarding;

type Contract = {
  displayName: string;
  templateCode: string;
  isDaily: boolean;
  objectives: { current: number; amount: number; scannedKeys?: string[] }[];
};
type Commands = {
  open: (key: string) => void;
  course: (code: string, warp?: boolean) => void;
  send: (name: string, params?: object) => boolean;
  redraw: () => void;
};
type Step = {
  goal: string;
  tip: string;
  label: string;
  run?: () => void;
  alternate?: { label: string; run: () => void };
};

export class FlightSchool {
  private runAt = '';
  private pending = false;
  private clockOffset = 0;
  private guide = $('guide') as HTMLButtonElement;
  private alternate = $('alternate') as HTMLButtonElement;
  contracts: Contract[] = [];

  constructor(private game: Commands) {
    $('briefing').onclick = () => game.open('training');
    $('fold').onclick = () => this.expand($('lesson').hidden);
    window.addEventListener('blur', () => this.stop());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.stop();
    });
  }
  expand(show = true) {
    if (!show) this.stop();
    $('lesson').hidden = !show;
    $('fold').setAttribute('aria-expanded', String(show));
  }
  stop() {
    this.runAt = '';
  }
  receive(type: string, now?: number) {
    if (now) this.clockOffset = now - Date.now();
    if (type === 'mineResult' || type === 'error' || type === 'close') this.pending = false;
    if (type === 'error' || type === 'close') this.stop();
  }
  get time() {
    return Date.now() + this.clockOffset;
  }
  private route(p: Pilot, to: Entity, goal: string, tip: string): Step {
    const range = dist(p.position, to);
    const nav = p.navigation;
    if (range < 5.9)
      return {
        goal,
        tip: 'In range. Dock to finish the approach.',
        label: 'Dock at ' + to.name,
        run: () => this.game.send('dock'),
      };
    if (nav.autopilotNodeCode !== to.code)
      return {
        goal,
        tip,
        label: 'Fly to ' + to.name,
        run: () => this.game.course(to.code),
      };
    const wait = Math.ceil((nav.warpUntil - this.time) / 1000);
    return {
      goal,
      tip: range.toFixed(1) + ' u left. Autopilot will dock for you.',
      label: nav.fuel < 20 ? 'Cruising' : wait > 0 ? 'Warp in ' + wait + 's' : 'Warp · 20 fuel',
      run: nav.fuel >= 20 && wait <= 0 ? () => this.game.course(to.code, true) : undefined,
      alternate: { label: 'Stop', run: () => this.game.send('stoppilot') },
    };
  }
  private next(p: Pilot, w: World): Step {
    const progress = lessons(p);
    const at = p.navigation.docked ? w.nodes.find((n) => n.code === p.locationNode) : undefined;
    const station = w.nodes.find((n) => n.type === 'station')!;
    const planet = w.nodes.find((n) => n.type === 'planet')!;
    const missions = () => this.game.open('quests');
    if (progress.tutorialCompleted) {
      if (p.onboarding.practice)
        return {
          goal: 'Practice complete',
          tip: 'All three lessons passed. Your career stays unlocked.',
          label: 'Review flight',
          run: () => this.game.open('training'),
        };
      const quest = this.contracts.find((q) => !q.isDaily);
      if (quest?.templateCode === firstSurvey) {
        const obj = quest.objectives[0];
        const goal = quest.displayName + ' · ' + obj.current + '/' + obj.amount;
        if (obj.current >= obj.amount)
          return {
            goal,
            tip: 'Survey complete. Choose Complete in Quests to collect your reward.',
            label: 'Collect reward',
            run: missions,
          };
        const fresh = (n: Entity) => !obj.scannedKeys?.includes(w.sectorCode + ':' + n.code);
        if (at && fresh(at)) {
          const delay = Math.ceil((p.scanUntil - this.time) / 1000);
          return {
            goal,
            tip: 'Scan this site. Each location counts once.',
            label: delay > 0 ? 'Scan in ' + delay + 's' : 'Scan ' + at.name,
            run: delay > 0 ? undefined : () => this.game.send('scannode'),
          };
        }
        const to = [station, planet, ...w.nodes].find(fresh);
        if (to) return this.route(p, to, goal, 'Dock at a different site to log a new signal.');
      }
      if (quest)
        return {
          goal: quest.displayName,
          tip: '',
          label: 'View objectives',
          run: missions,
        };
      if (!p.totalQuestsCompleted)
        return {
          goal: 'Flight school complete',
          tip: 'Contracts and trade unlocked. Start with a two-site survey.',
          label: 'Choose contract',
          run: missions,
        };
      const visited = p.onboarding.sectorsVisited.length;
      return {
        goal:
          visited < 3
            ? 'Explore sectors · ' + visited + '/3'
            : w.activeEvents[0]?.description || 'Explore the frontier',
        tip: visited < 3 ? 'Cross an edge or jump from a relay.' : '',
        label: 'View missions',
        run: missions,
      };
    }
    if (progress.tutorialStage === 1) {
      const target = at?.type === 'planet' ? at : planet;
      return this.route(
        p,
        target,
        'Land on ' + target.name,
        matchMedia('(pointer: coarse), (max-width: 760px)').matches
          ? 'Tap Fly for autopilot or steer with the stick.'
          : 'Fly starts autopilot. Prefer manual? Use W to thrust and drag to steer.',
      );
    }
    const remaining = Math.max(0, mineTarget - progress.minedUnits);
    const sales = Math.max(0, saleTarget - progress.soldUnits);
    const full = p.cargoUsed >= p.cargoLimit;
    if (full || (!remaining && p.cargoUsed > 0)) {
      const goal = full
        ? 'Hold full · ' + p.cargoUsed + ' units'
        : 'Sell resources · ' + progress.soldUnits + '/' + saleTarget;
      const tip = sales
        ? 'Sell ' + sales + ' more units. Early sales count.'
        : 'Free space for the last ' + remaining + ' units.';
      if (at?.type === 'planet' || at?.type === 'station')
        return {
          goal,
          tip: at.type === 'planet' ? 'Sell here or fly to a station. ' + tip : tip,
          label: 'Open cargo',
          run: () => this.game.open('cargo'),
          alternate:
            at.type === 'planet'
              ? { label: 'Fly to station', run: () => this.game.course(station.code) }
              : undefined,
        };
      return this.route(p, p.navigation.autopilotNodeCode === planet.code ? planet : station, goal, tip);
    }
    const goal = remaining
      ? 'Mine resources · ' + progress.minedUnits + '/' + mineTarget
      : 'Restock for sale';
    if (at?.type !== 'planet')
      return this.route(p, planet, goal, 'Return to a planet to mine. Your totals carry over.');
    const resource = Object.entries(at.resources || {}).find(([, r]) => r.current >= 1)?.[0];
    if (!resource) {
      this.stop();
      const other = w.nodes.find((n) => n.type === 'planet' && n.code !== at.code);
      if (other) return this.route(p, other, goal, 'Local veins depleted. Try another planet.');
      return {
        goal,
        tip: 'Wait for deposits to recover or try a new sector.',
        label: 'View sector',
        run: () => this.game.open('nav'),
      };
    }
    const single = progress.minedUnits === 0;
    const space = p.cargoLimit - p.cargoUsed;
    const needed = remaining || sales;
    const ready = !this.pending && this.time >= (p.mineCooldownUntil || 0);
    const extract = () => {
      if (!this.pending) this.pending = this.game.send('mine', { resourceCode: resource });
    };
    const toggle = () => {
      this.runAt = this.runAt ? '' : at.code;
      this.game.redraw();
    };
    if (this.runAt === at.code) {
      if (ready) extract();
      return {
        goal,
        tip:
          readable(resource) +
          ' · Hold ' +
          p.cargoUsed +
          '/' +
          p.cargoLimit +
          '. Stops at the goal or a full hold.',
        label: 'Stop mining',
        run: toggle,
      };
    }
    if (single)
      return {
        goal,
        tip: 'Landed. Intel unlocked. Mine your first ' + readable(resource).toLowerCase() + '.',
        label: ready ? 'Mine ore' : 'Cooling down',
        run: ready ? extract : undefined,
      };
    return {
      goal,
      tip:
        remaining > space
          ? 'Your hold fits ' + p.cargoLimit + '. Fill it, then sell to make room.'
          : 'Mine ' + needed + ' more units. Stop the run at any time.',
      label: needed > space ? 'Fill hold' : 'Mine remaining',
      run: toggle,
    };
  }
  update(p: Pilot, w: World, online: boolean) {
    const progress = lessons(p);
    const practice = !!p.onboarding.practice;
    const stage = progress.tutorialStage;
    const active = !progress.tutorialCompleted;
    const available = online && !p.isRespawning;
    if (
      !available ||
      !active ||
      document.hidden ||
      !p.navigation.docked ||
      this.runAt !== p.locationNode ||
      p.cargoUsed >= p.cargoLimit ||
      (stage === 3 && p.cargoUsed > 0)
    )
      this.stop();
    const step: Step = available
      ? this.next(p, w)
      : {
          goal: online ? 'Recovering · ' + Math.ceil(p.respawnRemainingMs / 1000) + 's' : 'Flight paused',
          label: online ? 'Respawning' : 'Offline',
          tip: online ? '' : 'Reconnect to continue.',
        };
    const title = practice ? 'Practice' : active ? 'Flight school' : 'Mission log';
    $('phase').textContent = title + (active ? ' ' + stage + '/3' : '');
    $('progress').hidden = !active;
    const completion = [
      progress.dockedPlanets,
      progress.minedUnits / mineTarget,
      progress.soldUnits / saleTarget,
    ];
    Array.from($('progress').children).forEach((bar, i) => {
      bar.classList.toggle('current', i === stage - 1);
      (bar as HTMLElement).style.setProperty(
        '--done',
        (i < stage - 1 ? 100 : Math.min(100, completion[i] * 100)) + '%',
      );
    });
    if ($('goal').textContent !== step.goal) $('goal').textContent = step.goal;
    $('hint').textContent = step.tip;
    this.guide.textContent = step.label;
    this.guide.disabled = !step.run;
    this.guide.onclick = step.run ?? null;
    this.alternate.hidden = !step.alternate;
    this.alternate.textContent = step.alternate?.label ?? '';
    this.alternate.onclick = step.alternate?.run ?? null;
  }
}
