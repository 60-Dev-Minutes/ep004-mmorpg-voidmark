import {
  byId as $,
  escapeText as e,
  readable,
  dist,
  type Entity,
  type Pilot,
  type World,
  type Hardware,
} from './types';
import { lessons, mineTarget, saleTarget, firstSurvey } from './training';
import type { Space } from './space';

type Bridge = {
  api: (path: string, data?: object) => Promise<any>;
  send: (key: string, data?: object) => boolean;
  read: () => { pilot: Pilot; world: World; selected: string };
  space: Space;
  notify: (t: string) => void;
  select: (id: string) => void;
  course: (id: string, warp?: boolean) => void;
  logout: () => void;
  resume: () => void;
  pause: () => void;
  apply: (p: Pilot) => void;
  map: () => void;
};
type Quest = {
  description: string;
  templateCode: string;
  displayName: string;
  questInstanceId: number;
  isDaily: boolean;
  dailyIndex: number;
  completed: boolean;
  accepted: boolean;
  objectives: { current: number; amount: number }[];
  rewards: { xp: number; coin: number };
};
type Message = { channel: string; fromPilot: string; text: string; sectorCode: string };
const labels: Record<string, string> = {
  training: 'Flight school',
  nav: 'Sector',
  ship: 'Shipyard',
  market: 'Marketplace',
  cargo: 'Cargo hold',
  quests: 'Mission log',
  chat: 'Communications',
  user: 'Pilot record',
  settings: 'Settings',
  help: "Pilot's guide",
  inspect: 'Target intel',
  clan: 'Clan network',
};
const box = (text: string) => '<div class="box">' + text + '</div>';
const head = (text: string) => '<h3>' + e(text) + '</h3>';
const row = (a: string, b: string) => '<div class="row"><span>' + a + '</span>' + b + '</div>';
const form = (path: string, inputs: string, label: string) =>
  `<form data-api="${path}">${inputs}<button>${label}</button></form>`;
const text = (name: string, label: string, max = 30) =>
  `<label>${label}<input name="${name}" required maxlength="${max}"></label>`;
const hidden = (name: string, value: string | number) =>
  `<input type="hidden" name="${name}" value="${e(value)}">`;
const amount = (max: number, value = 1, name = 'amount', label = 'Quantity') =>
  `<label>${label}<input type="number" required min="1" max="${max}" name="${name}" value="${value}"></label>`;
const btn = (label: string, act: string, params: object = {}, classes = '') =>
  `<button type="button" class="${classes}" data-act="${act}" data-params="${e(JSON.stringify(params))}">${e(label)}</button>`;
const sub = (key: string) => btn(labels[key], 'panel', { key });
const guide = `<h3>First flight</h3><p>Select a marker or use Sector. Fly starts autopilot. Warp skips the approach for 20 fuel and has a 12 second cooldown. The first landing surveys a planet for your account.</p>
<h3>Flight controls</h3><p>W / S thrust and reverse. A / D turn. Drag to look and steer, or use the arrow keys. R / V climb and descend. Z / X roll. Scroll to zoom.</p>
<p>G autopilot to selected node. B cancel. E dock. F mine. Q scan. Space fire. M map. C switches Chase, Tactical and Cockpit. Esc closes panels.</p>
<h3>Touch</h3><p>Hold the stick up to accelerate, down to reverse. Slide sideways to turn. Drag the sky to aim, and use the arrows for altitude.</p>
<h3>From ore to credits</h3><p>Mine 30 units across trips. The Scout holds 28. Use Cargo to sell to the colony or at a station. Sell 15 units in total, then finish mining. Check Quests for contracts and daily rewards.</p>
<h3>Travel and risk</h3><p>Cross an edge or dock at a relay to jump. Red map points allow PvP. Stay near stations for protection. Only a landed ship refuels. Empty tanks still allow low-speed travel.</p>
<h3>Controls offline</h3><p>Cached telemetry is read-only. Reconnect to resume. Classic shares this pilot and session.</p><div class="row"><a href="/classic">Open Classic</a></div>`;
export class Panels {
  private key = '';
  private version = 0;
  private channel = 'SECTOR';
  private body = $('content');
  private pending = false;
  private trainingState = '';
  update(p: Pilot) {
    const o = lessons(p);
    const state = [o.tutorialStage, o.minedUnits, o.soldUnits, p.navigation.dockedNodeType].join(':');
    const changed = state !== this.trainingState;
    this.trainingState = state;
    if (
      !this.pending &&
      changed &&
      (this.key === 'training' || this.key === 'quests' || this.key === 'cargo')
    ) {
      void this.open(this.key, true);
    }
  }
  constructor(private game: Bridge) {
    $('dismiss').onclick = () => this.close();
    this.body.onclick = (event) => {
      const b = (event.target as Element).closest<HTMLButtonElement>('[data-act]');
      if (b) void this.run(b.dataset.act!, JSON.parse(b.dataset.params!));
    };
    this.body.onsubmit = (event) => {
      event.preventDefault();
      const f = event.target as HTMLFormElement;
      const values = Object.fromEntries(new FormData(f)) as Record<string, string>;
      void this.run(f.dataset.api!, values);
    };
  }
  close() {
    this.version++;
    this.key = '';
    $('drawer').hidden = true;
    this.highlight();
  }
  private highlight() {
    document
      .querySelectorAll<HTMLButtonElement>('#bar button')
      .forEach((b) => b.classList.toggle('active', this.key === b.dataset.cmd));
  }
  async open(key: string, refresh = false) {
    if (!refresh && key === this.key) {
      this.close();
      return;
    }
    if (!refresh) this.game.pause();
    const id = ++this.version;
    this.key = key;
    this.highlight();
    $('title').textContent = labels[key];
    $('drawer').hidden = false;
    const scroll = refresh ? this.body.scrollTop : 0;
    if (!refresh) this.body.innerHTML = '<p>Loading...</p>';
    try {
      const html = await this.render(key);
      if (id !== this.version) return;
      this.body.innerHTML = html;
      this.body.scrollTop = scroll;
      if (key === 'chat') this.game.send('chathistory', { channel: this.channel });
    } catch (err) {
      if (this.version === id) this.body.textContent = (err as Error).message;
    }
  }
  chat(messages: Message[], replace: boolean) {
    const d = $('discussion');
    if (this.key !== 'chat' || !d) return;
    if (replace) d.replaceChildren();
    for (const m of messages)
      if (
        m.channel === this.channel &&
        (m.channel !== 'SECTOR' || m.sectorCode === this.game.read().world.sectorCode)
      ) {
        const p = document.createElement('p');
        p.innerHTML = '<b>' + e(m.fromPilot) + '</b> ' + e(m.text);
        d.append(p);
      }
    while (d.childElementCount > 80) d.firstChild?.remove();
    d.scrollTop = d.scrollHeight;
  }
  private async run(action: string, params: Record<string, string>) {
    const g = this.game,
      p = g.read().pilot;
    switch (action) {
      case 'resume':
        g.resume();
        this.close();
        return;
      case 'panel':
        return this.open(params.key);
      case 'select':
        g.select(params.code);
        this.close();
        return;
      case 'go':
      case 'warp':
        g.course(params.code, action === 'warp');
        this.close();
        return;
      case 'jump':
      case 'mine':
        g.send(action, params);
        this.close();
        return;
      case 'map':
        g.map();
        return;
      case 'chat':
        if (g.send('chat', { ...params, channel: this.channel })) {
          const input = this.body.querySelector('input')!;
          input.value = '';
          input.focus();
        }
        return;
      case 'channel':
        this.channel = params.channel;
        return this.open('chat', true);
      case 'logout':
        if (!localStorage['vm-guest'] || confirm('Signing out ends guest access permanently. Continue?'))
          g.logout();
        return;
      case 'quality':
        g.space.quality = localStorage['vm-quality'] = params.quality;
        g.space.resize();
        return this.open('settings', true);
      case 'camera':
        g.space.cycle();
        return this.open('settings', true);
    }
    if (this.pending) return;
    if (
      action === 'ships/buy' &&
      params.shipCode &&
      !confirm('Replace your only ship? The old hull will not be refunded.')
    )
      return;
    if (action === 'clan/leave' && !confirm('Leave this clan?')) return;
    this.pending = true;
    const id = this.version;
    try {
      const result = await g.api(action, { ...params, characterId: p.characterId });
      g.send('snapshot');
      const { sold, rewardsGranted: rewards } = result;
      const practice = action === 'onboarding/practice';
      const survey = action === 'quests/accept' && params.templateCode === firstSurvey;
      if (result.character) g.apply(result.character);
      const message = sold
        ? 'Sold ' +
          sold.amount +
          ' ' +
          readable(sold.resourceCode) +
          ' · +' +
          (sold.totalCoin ?? sold.coin) +
          ' cr'
        : rewards
          ? 'Contract complete · +' + rewards.xp + ' XP · +' + rewards.coin + ' cr'
          : practice
            ? params.mode === 'start'
              ? 'Practice started'
              : 'Back to your career'
            : action === 'quests/accept'
              ? 'Contract accepted · ' + result.quest.displayName
              : result.message || 'Saved';
      g.notify(message);
      if (id === this.version) {
        if (
          practice ||
          survey ||
          (sold &&
            !lessons(p).tutorialCompleted &&
            (action === 'colony/sell' || lessons(result.character).tutorialCompleted))
        ) {
          g.resume();
          this.close();
        } else if (action.startsWith('planets/')) this.close();
        else await this.open(this.key, true);
      }
    } catch (err) {
      g.notify((err as Error).message);
    } finally {
      this.pending = false;
    }
  }
  private async render(key: string) {
    const g = this.game,
      { pilot: p, world: w, selected } = g.read();
    if (key === 'help') return (p ? sub('training') : '') + guide;
    if (key === 'training') {
      const o = lessons(p);
      const practice = !!p.onboarding.practice;
      const step = (stage: number, title: string, count: number, target: number, tip: string) => {
        const done = o.tutorialStage > stage || count >= target;
        const state = done ? 'passed' : o.tutorialStage === stage ? 'current' : '';
        return (
          '<section class="lesson ' +
          state +
          '">' +
          row(
            '<b>0' + stage + ' / ' + title + '</b>',
            '<small>' + (done ? 'Done' : count + ' / ' + target) + '</small>',
          ) +
          '<p>' +
          tip +
          '</p></section>'
        );
      };
      return (
        head(practice ? 'Practice run' : o.tutorialCompleted ? 'Graduated' : 'Welcome, ' + p.name) +
        '<p>' +
        (practice
          ? 'Practice uses your real ship, cargo and fuel. No repeat graduation bonus.'
          : 'Complete three lessons to unlock open contracts and reach pilot level 4. Your progress is saved automatically.') +
        '</p>' +
        step(
          1,
          'First landing',
          o.dockedPlanets,
          1,
          'Fly starts autopilot. Warp spends 20 fuel to skip the trip. Dock within 6 units or wait for automatic landing. Planets refuel your ship and unlock Intel.',
        ) +
        step(
          2,
          'Extract ore',
          o.minedUnits,
          mineTarget,
          'Mine once, then start a mining run. Your hold fits ' +
            p.cargoLimit +
            ' units. Sell when full. Mining totals carry over.',
        ) +
        step(
          3,
          'Earn credits',
          o.soldUnits,
          saleTarget,
          'Open Cargo while landed. Sell ' +
            saleTarget +
            ' units to a colony or station. Sales count even before you finish mining.',
        ) +
        row(
          btn(o.tutorialCompleted ? 'Return to flight' : 'Resume lesson', 'resume', {}, 'on'),
          practice
            ? btn('End practice', 'onboarding/practice', { mode: 'end' })
            : o.tutorialCompleted
              ? btn('Replay training', 'onboarding/practice', { mode: 'start' })
              : sub('help'),
        ) +
        (o.tutorialCompleted && !practice
          ? '<p>Replay with your current ship and inventory. Your unlocks stay active. Trades and fuel costs are real.</p>'
          : '') +
        head('Manual flight') +
        '<p>Drag to steer. Use W / S or push the stick for thrust. Use R / V or the lift arrows for altitude. Stop cancels autopilot.</p>'
      );
    }
    if (key === 'settings') {
      return (
        head('Graphics') +
        row(
          'Detail',
          ['Eco', 'High']
            .map((quality) => btn(quality, 'quality', { quality }, g.space.quality === quality ? 'on' : ''))
            .join(''),
        ) +
        (p ? row('Camera', btn(g.space.mode, 'camera')) : '') +
        head('Flight') +
        (p ? sub('training') : '') +
        row(sub('help'), '<a href="/classic">Classic view</a>') +
        (p
          ? head(p.name) +
            (localStorage['vm-guest'] ? '<p>Guest profile. Signing out ends access.</p>' : '') +
            btn('Sign out', 'logout')
          : '')
      );
    }
    const get = (path: string) => g.api(path + '?characterId=' + p.characterId);
    const node = (n: Entity) =>
      box(
        row('<b>' + e(n.name) + '</b>', btn('Target', 'select', { code: n.code })) +
          row(
            '<small>' +
              e(readable(n.type)) +
              ' · ' +
              dist(n, p.position).toFixed(1) +
              ' u · Alt ' +
              (n.z || 0) +
              '</small>',
            w.nodes.includes(n)
              ? p.navigation.docked && p.locationNode === n.code
                ? 'Docked'
                : btn('Fly', 'go', { code: n.code }) + btn('Warp', 'warp', { code: n.code })
              : e(n.hp ?? ''),
          ),
      );
    if (key === 'nav')
      return (
        row(
          e(w.sectorName) + ' · Danger ' + w.dangerLevel + (w.pvpEnabled ? ' · PvP' : ''),
          btn('Galaxy map', 'map'),
        ) +
        '<p>Position ' +
        [p.position.x, p.position.y, p.position.z].join(' / ') +
        '</p>' +
        w.activeEvents.map((t) => box(e(t.description))).join('') +
        head('Relay routes') +
        (w.jumpOptions
          .map((j) =>
            row(
              e(w.sectors.find((s) => s.code === j.toSectorCode)?.name),
              btn('Jump · ' + j.fuelCost, 'jump', { sectorCode: j.toSectorCode }),
            ),
          )
          .join('') || '<p>Dock at a relay to jump, or fly across a sector edge.</p>') +
        head('Local contacts') +
        [...g.space.actors.values()].map((a) => node(a.data)).join('')
      );
    if (key === 'inspect') {
      const n = g.space.actors.get(selected)?.data;
      if (!n) return '<p>Target lost</p>';
      if (n.intelLocked) return node(n) + '<p>Land here to unlock deposits, ownership and colony prices.</p>';
      const owner = n.ownership,
        here = p.navigation.docked && p.locationNode === selected;
      return (
        node(n) +
        Object.entries(n.resources || {})
          .map(([resourceCode, r]) =>
            row(
              readable(resourceCode) + ' · ' + r.current + ' / ' + r.max,
              here ? btn('Mine', 'mine', { resourceCode }) : '',
            ),
          )
          .join('') +
        (n.type === 'planet'
          ? head('Colony') +
            (owner
              ? row(
                  owner.ownerCharacterId === p.characterId
                    ? 'Your colony'
                    : 'Pilot #' + owner.ownerCharacterId,
                  'Level ' + owner.colonyLevel + ' · ' + Math.round(owner.taxRate * 100) + '% tax',
                )
              : '<p>Unclaimed</p>') +
            (here
              ? owner?.ownerCharacterId === p.characterId
                ? btn('Upgrade · ' + owner.colonyLevel * 1400 + ' cr', 'planets/upgrade-colony')
                : !owner
                  ? btn('Claim · 2200 cr · Lv 9', 'planets/claim')
                  : ''
              : '') +
            head('Population · ' + (n.economy?.population ?? 0)) +
            '<table><thead><tr><th>Import</th><th>Credits / unit</th></tr></thead><tbody>' +
            (n.economy?.priceList || [])
              .map((r) => '<tr><td>' + readable(r.resourceCode) + '</td><td>' + r.unitPrice + '</td></tr>')
              .join('') +
            '</tbody></table>' +
            row(sub('cargo'), sub('market'))
          : '')
      );
    }
    if (key === 'ship') {
      const [{ ships }, { modules }]: [{ ships: Hardware[] }, { modules: Hardware[] }] = await Promise.all([
        get('ships/catalog'),
        get('modules/catalog'),
      ]);
      const s = p.shipProgress;
      return (
        head(p.activeShip.displayName + ' · Lv ' + s.level) +
        row(s.xp + ' / ' + s.nextLevelXp + ' ship XP', s.skillPoints + ' points') +
        Object.entries(s.skills)
          .map(([skillKey, v]) =>
            row(
              readable(skillKey) + ' · ' + v,
              s.skillPoints ? btn('Upgrade', 'ships/upgrade-skill', { skillKey }) : '',
            ),
          )
          .join('') +
        head('Hull paint') +
        ['#71e7ff', '#ff632c', '#efbf58', '#7ff59c', '#c1adff', '#e6edf4']
          .map((paint) =>
            btn('', 'ships/buy', { paint }, 'swatch').replace(
              '<button',
              '<button aria-label="Paint ' + paint + '" style="background:' + paint + '"',
            ),
          )
          .join('') +
        head('Modules · ' + p.modules.length + ' / ' + p.activeShip.moduleSlots) +
        modules
          .map((m) =>
            box(
              row(
                e(m.displayName),
                p.modules.some((i) => i.code === m.code)
                  ? btn('Remove', 'modules/remove', { moduleCode: m.code })
                  : btn('Fit · ' + m.price, 'modules/buy', { moduleCode: m.code }),
              ) +
                '<small>' +
                e(m.description) +
                '</small>',
            ),
          )
          .join('') +
        head('Station refit') +
        '<p>One hull per pilot. The new ship replaces your current ship. Skills and fittings transfer.</p>' +
        ships
          .map((s) =>
            box(
              row(
                e(s.displayName),
                s.code === p.activeShip.shipCode
                  ? 'Current'
                  : btn('Refit · ' + s.price, 'ships/buy', { shipCode: s.code }),
              ) +
                '<small>Hull ' +
                s.hull +
                ' · Shield ' +
                s.shield +
                ' · Cargo ' +
                s.cargoCapacity +
                ' · Slots ' +
                s.moduleSlots +
                '</small>',
            ),
          )
          .join('') +
        head('Loadout') +
        p.combat.weapons.map((w) => row(e(w.name), w.damage + ' dmg · ' + w.range + ' u')).join('')
      );
    }
    if (key === 'cargo') {
      const planet = p.navigation.dockedNodeType === 'planet';
      const canSell = p.navigation.docked && (planet || p.navigation.dockedNodeType === 'station');
      const o = lessons(p);
      return (
        head('Hold · ' + p.cargoUsed + ' / ' + p.cargoLimit) +
        (!o.tutorialCompleted
          ? '<p>Flight school · ' +
            Math.min(saleTarget, o.soldUnits) +
            '/' +
            saleTarget +
            ' sold. ' +
            (o.soldUnits >= saleTarget
              ? 'Sale goal met. Free up space to finish mining.'
              : 'Early sales count toward graduation.') +
            '</p>'
          : '') +
        (canSell
          ? '<p>Sell to ' + (planet ? 'the local colony' : 'the station') + ' for credits.</p>'
          : '<p>Dock at a planet or station to sell.</p>') +
        (p.inventoryEntries
          .map((i) =>
            box(
              row(readable(i.resourceCode), i.amount + ' units') +
                (canSell
                  ? form(
                      planet ? 'colony/sell' : 'market/sell',
                      hidden('resourceCode', i.resourceCode) + amount(i.amount, i.amount),
                      planet ? 'Sell to colony' : 'Sell at station',
                    )
                  : ''),
            ),
          )
          .join('') || '<p>No cargo yet.</p>') +
        (o.tutorialCompleted ? sub('market') : btn('Resume lesson', 'resume')) +
        head('Crew · ' + p.crew.current + ' / ' + p.crew.capacity) +
        row(btn('Recruit · 50', 'crew/recruit', { amount: 1 }), btn('Drop off', 'crew/drop', { amount: 1 }))
      );
    }
    if (key === 'market') {
      if (p.level < 4)
        return (
          head('Trading opens at level 4') +
          '<p>Finish flight school to unlock player listings. To sell resources now, dock at a colony or station and open Cargo.</p>' +
          row(sub('training'), sub('cargo'))
        );
      const { listings } = await get('market/listings');
      return (
        row('Credits · ' + p.coin, sub('cargo')) +
        '<p>Trading unlocks at level 4. Dock at a station to list or purchase cargo.</p>' +
        head('Create offer') +
        (p.inventoryEntries.length
          ? form(
              'market/listings/create',
              '<label>Cargo<select name="resourceCode">' +
                p.inventoryEntries
                  .map(
                    (i) =>
                      `<option value="${e(i.resourceCode)}">${readable(i.resourceCode)} (${i.amount})</option>`,
                  )
                  .join('') +
                '</select></label>' +
                amount(p.cargoUsed) +
                amount(1000000, 10, 'unitPrice', 'Credits per unit'),
              'List cargo',
            )
          : '<p>Mine resources to list your cargo.</p>') +
        head('Open orders') +
        (listings
          .map(
            (l: {
              resourceCode: string;
              listingId: number;
              sellerCharacterId: number;
              sectorCode: string;
              unitPrice: number;
              amountRemaining: number;
            }) =>
              box(
                row(readable(l.resourceCode) + ' · ' + l.amountRemaining, l.unitPrice + ' cr / unit') +
                  e(l.sectorCode) +
                  (l.sellerCharacterId === p.characterId
                    ? btn('Cancel', 'market/listings/cancel', { listingId: l.listingId })
                    : form(
                        'market/listings/buy',
                        hidden('listingId', l.listingId) + amount(l.amountRemaining),
                        'Buy',
                      )),
              ),
          )
          .join('') || '<p>No active listings.</p>')
      );
    }
    if (key === 'quests') {
      const [{ active }, { available }, daily, { onboarding: o }] = await Promise.all([
        get('quests/active'),
        p.onboarding.tutorialCompleted ? get('quests/available') : { available: [] },
        get('dailies'),
        get('onboarding'),
      ]);
      const options = available.filter(
        (q: Quest) => !active.some((a: Quest) => a.templateCode === q.templateCode),
      );
      const recommended =
        !p.totalQuestsCompleted &&
        !active.some((q: Quest) => !q.isDaily) &&
        options.find((q: Quest) => q.templateCode === firstSurvey);
      const quest = (q: Quest) =>
        box(
          '<h4>' +
            e(q.displayName) +
            '</h4><p>' +
            (q.templateCode === firstSurvey
              ? 'Scan at your dock, then land at another site. Each site counts once.'
              : e(q.description)) +
            '</p><small>' +
            q.rewards.xp +
            ' XP · ' +
            q.rewards.coin +
            ' cr</small>' +
            (q.questInstanceId
              ? row(
                  q.objectives.map((t) => t.current + '/' + t.amount).join(', '),
                  btn('Complete', q.isDaily ? 'dailies/complete' : 'quests/complete', {
                    questInstanceId: q.questInstanceId,
                  }) + btn('Abandon', 'quests/abandon', { questInstanceId: q.questInstanceId }),
                )
              : row(
                  '',
                  q.dailyIndex != null
                    ? q.completed
                      ? 'Complete'
                      : q.accepted
                        ? 'Accepted'
                        : btn('Accept daily', 'dailies/accept', { dailyIndex: q.dailyIndex })
                    : btn('Accept', 'quests/accept', { templateCode: q.templateCode }),
                )),
        );
      return (
        row(o.practice ? 'Practice · Stage ' + o.practice.tutorialStage : e(o.objective), sub('training')) +
        (!o.tutorialCompleted
          ? '<p>Finish the three lessons to unlock contracts. Daily missions are available now.</p>' +
            btn('Resume lesson', 'resume')
          : '') +
        (recommended ? head('Suggested first contract') + quest(recommended) : '') +
        head('Active') +
        (active.map(quest).join('') || 'No active missions') +
        (o.tutorialCompleted
          ? '<details><summary>All contracts</summary>' +
            options
              .filter((q: Quest) => q !== recommended)
              .map(quest)
              .join('') +
            '</details>'
          : '') +
        head('Daily dispatch') +
        (daily.loginReward.claimedToday
          ? 'Reward claimed'
          : btn('Claim login reward', 'dailies/login-reward')) +
        daily.missions.map(quest).join('') +
        head('Milestones') +
        o.milestones
          .map((m: { level: number; objective: string; current: number; required: number }) =>
            row(m.level + ' · ' + e(m.objective), m.current + '/' + m.required),
          )
          .join('')
      );
    }
    if (key === 'chat')
      return (
        '<div class="row">' +
        ['SECTOR', 'GLOBAL', 'CLAN']
          .map((channel) =>
            btn(
              channel === 'CLAN' && !p.clanId ? 'Faction' : readable(channel),
              'channel',
              { channel },
              this.channel === channel ? 'on' : '',
            ),
          )
          .join('') +
        '</div><div id="discussion"></div>' +
        form('chat', text('text', 'Message', 280), 'Send') +
        sub('clan')
      );
    const me = await get('me');
    if (key === 'clan') {
      const clan = me.clans.find((c: { clanId: number }) => c.clanId === p.clanId && p.clanId);
      return (
        head('Pilot #' + p.characterId) +
        (clan
          ? head(clan.name) +
            clan.members
              .map((m: { characterId: number; name: string; role: string }) => {
                const ids = { clanId: p.clanId, targetCharacterId: m.characterId };
                return box(
                  row(e(m.name || '#' + m.characterId), e(m.role)) +
                    (m.characterId !== p.characterId && clan.leaderId === p.characterId
                      ? row(
                          btn('Change role', 'clan/promote', {
                            ...ids,
                            role: m.role === 'MEMBER' ? 'OFFICER' : 'MEMBER',
                          }),
                          btn('Remove', 'clan/kick', ids),
                        )
                      : ''),
                );
              })
              .join('') +
            form(
              'clan/invite',
              hidden('clanId', clan.clanId) + amount(99999999, 1, 'targetCharacterId', 'Pilot ID'),
              'Invite',
            ) +
            btn('Leave clan', 'clan/leave')
          : me.invites
              .map((i: { clanId: number; clanName: string }) =>
                row(e(i.clanName), btn('Join', 'clan/accept', { clanId: i.clanId })),
              )
              .join('') +
            form('clan/create', text('name', 'Clan name') + text('tag', 'Tag', 4), 'Create · 5000 cr')) +
        head('Legions') +
        me.clans
          .filter((c: { isLoreFaction: boolean }) => c.isLoreFaction)
          .map((c: { name: string; backstory: string; doctrine: string }) =>
            box('<b>' + e(c.name) + '</b><p>' + e(c.backstory) + '</p>' + e(c.doctrine)),
          )
          .join('')
      );
    }
    const [a, l, r] = await Promise.all([get('achievements'), get('leaderboard'), get('faction/reputation')]);
    return (
      head(p.name + ' · #' + p.characterId) +
      row('Level ' + p.level, p.xp + ' / ' + (p.nextLevelXp ?? 'MAX') + ' XP') +
      row(e(me.account.membershipTier), sub('clan')) +
      (me.demoMembership && me.account.membershipTier === 'FREE'
        ? btn('Activate Enhanced · 30 day demo', 'membership/upgrade')
        : '') +
      head('Reputation') +
      r.factions
        .map((f: { displayName: string; level: string; value: number }) =>
          row(e(f.displayName), e(f.level) + ' · ' + f.value),
        )
        .join('') +
      head('Leaderboard') +
      l.entries.map((i: { name: string; level: number }) => row(e(i.name), 'Lv ' + i.level)).join('') +
      head('Achievements · ' + a.earned.length) +
      [...a.earned, ...a.progress]
        .map((i) =>
          box(row(e(i.name), i.earnedAt ? 'Earned' : i.current + '/' + i.threshold) + e(i.description)),
        )
        .join('')
    );
  }
}
