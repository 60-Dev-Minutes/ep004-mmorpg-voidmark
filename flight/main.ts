import './style.css';
import { Vector3 } from 'three';
import { Space } from './space';
import { byId as $, escapeText as esc, readable, dist, type Pilot, type World } from './types';
import { Sound, icon } from './console';
import { FlightSchool, lessons } from './training';
import { Panels } from './panels';
import { FlightInput } from './input';

for (const el of document.querySelectorAll<HTMLElement>('[data-icon]')) el.innerHTML = icon(el.dataset.icon!);
let space: Space;
try {
  space = new Space();
} catch (err) {
  $('failure').hidden = false;
  throw err;
}
const sound = new Sound();
let inviteOnly = false;
let subscriberUrl = '';
let pilot: Pilot,
  world: World,
  selected = '',
  token = localStorage.voidmark_token || '',
  socket: WebSocket | undefined,
  connected = false,
  noticeId = 0;
const status = (text: string, ok = false) => {
  $('connection').classList.toggle('ok', ok);
  $('connection').textContent = text;
};
function notify(text: string) {
  clearTimeout(noticeId);
  $('notice').textContent = text;
  noticeId = window.setTimeout(() => ($('notice').textContent = ''), 3000);
}
async function api(path: string, data?: object) {
  const r = await fetch('/api/' + path, {
    method: data ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: data ? JSON.stringify(data) : undefined,
  });
  const json = await r.json();
  if (!r.ok) throw Object.assign(new Error(json.error || 'Server unavailable'), { status: r.status });
  return json;
}
function logout() {
  for (const k of ['voidmark_token', 'voidmark_offline_snapshot_v1', 'vm-last', 'vm-guest'])
    localStorage.removeItem(k);
  location.replace('/');
}
function send(type: string, params: object = {}) {
  if (!connected || socket?.readyState !== WebSocket.OPEN) {
    notify('Offline view. Waiting for the server.');
    return false;
  }
  if (['pilot', 'move', 'warp', 'jump', 'stoppilot'].includes(type)) school.stop();
  socket.send(JSON.stringify({ type, ...params }));
  return true;
}
const node = (type: string) => world.nodes.find((n) => n.type === type)!;
function select(code: string) {
  const a = space.actors.get(code);
  if (a) {
    selected = code;
    space.aim(a.data, pilot);
    hud();
  }
}
space.onSelect = select;
function course(code: string, warp = false) {
  select(code);
  send(warp ? 'warp' : 'move', { nodeCode: code });
}
function action(cmd: string) {
  if (!pilot) return;
  switch (cmd) {
    case 'camera':
      space.cycle();
      hud();
      return;
    case 'map':
      toggleMap();
      return;
    case 'go':
      course(selected);
      return;
    case 'warp':
      course(selected, true);
      return;
    case 'inspect':
      void panels.open('inspect');
      return;
    case 'fire': {
      const target = space.actors.get(selected)?.data;
      send('fire', {
        weaponCode: pilot.combat.selectedWeaponCode,
        targetCode: target && ['pilot', 'hostile'].includes(target.type) ? selected : undefined,
      });
      return;
    }
    case 'stop':
      send('stoppilot');
      return;
    case 'launch':
      course(node(pilot.navigation.dockedNodeType === 'planet' ? 'station' : 'planet').code);
      return;
    default:
      send(cmd);
  }
}
const controls = new FlightInput(
  space,
  send,
  action,
  () => !!pilot && connected,
  () => {
    if (space.mapping) toggleMap();
    else panels.close();
  },
);
const school = new FlightSchool({ open: (key) => panels.open(key), course, send, redraw: hud });
const panels = new Panels({
  api,
  send,
  notify,
  space,
  course,
  select,
  logout,
  read: () => ({ pilot, world, selected }),
  map: toggleMap,
  resume: () => school.expand(),
  pause: () => school.stop(),
  apply: (p) => sync(p, world),
});
$('settings').onclick = () => panels.open('settings');
$('manual').onclick = () => panels.open('help');
$('sound').onclick = () => {
  sound.toggle();
  $('sound').innerHTML = icon(sound.enabled ? 'audio' : 'muted');
  $('sound').setAttribute('aria-pressed', String(sound.enabled));
};
const ships = ['Scout', 'Miner', 'Interceptor', 'Hauler', 'Cruiser'];
let index = 0;
function preview(dir: number) {
  index = (index + dir + ships.length) % ships.length;
  space.showShip(ships[index].toUpperCase() + '_MK1');
  $('classTag').textContent = 'Fleet preview  /  0' + (index + 1) + ' of 05';
  $('modelName').textContent = ships[index] + ' Mk I';
}
$('prev').onclick = () => preview(-1);
$('next').onclick = () => preview(1);
preview(0);
function access(register = false) {
  $('feedback').textContent = '';
  const field = (
    name: string,
    label: string,
    placeholder: string,
    type = 'text',
    autocomplete = 'username',
  ) =>
    `<label>${label}<div class="input">${icon(name === 'identity' ? 'user' : name === 'invite' ? 'password' : name)}<input required name="${name}" type="${type}" autocomplete="${autocomplete}" placeholder="${placeholder}"></div></label>`;
  $('auth').innerHTML =
    `<div class="switch"><button class="${register ? '' : 'on'}">Sign in</button><button class="${register ? 'on' : ''}">Register</button><a class="news-link" href="/news">${icon('email')} Get updates</a></div><form>
 ${register ? field('user', 'Username', 'Choose a username') + field('email', 'Email', 'pilot@example.com', 'email', 'email') : field('identity', 'Email or username', 'Enter your email or username')}
 ${field('password', 'Password', register ? 'At least 8 characters' : 'Enter your password', 'password', register ? 'new-password' : 'current-password')}
 ${register && inviteOnly ? field('invite', 'Pilot invite code', 'Enter your invite code', 'password', 'off') : ''}
 <button class="primary">${register ? 'Create account' : 'Launch game'} ${icon('arrow')}</button></form>
 ${inviteOnly ? `<p class="pilot-note">Alpha invite codes are for <a href="${esc(subscriberUrl || '/news')}">60 Dev Minutes subscribers</a>.</p>` : register ? '' : '<button class="minor" id="trial" title="Browser session only. Signing out ends access.">' + icon('ship') + ' Fly as guest</button>'}`;
  $('auth')
    .querySelectorAll('div.switch button')
    .forEach((el, i) => el.addEventListener('click', () => access(!!i)));
  $('auth').querySelector('form')!.onsubmit = (e) => {
    e.preventDefault();
    const data = new FormData(e.target as HTMLFormElement);
    void login(
      register
        ? {
            username: data.get('user'),
            email: data.get('email'),
            password: data.get('password'),
            invite: data.get('invite'),
          }
        : Object.fromEntries(data),
      register,
    );
  };
  if (!register && !inviteOnly)
    $('trial').onclick = () => {
      const id = crypto.getRandomValues(new Uint32Array(4));
      const name = 'Pilot' + id[0].toString(36);
      void login(
        { username: name, email: name + '@example.invalid', password: id.slice(1).join('-') },
        true,
        name,
      );
    };
}
let busy = false;
async function login(body: object, register: boolean, guest?: string) {
  if (busy) return;
  busy = true;
  $('feedback').textContent = '';
  try {
    token = (await api(register ? 'register' : 'login', body)).token;
    localStorage.voidmark_token = token;
    localStorage.removeItem('vm-last');
    if (guest) {
      localStorage['vm-guest'] = '1';
      await create(guest, 'AURORA_LEAGUE');
    } else {
      localStorage.removeItem('vm-guest');
      await resume();
    }
  } catch (err) {
    $('feedback').textContent = (err as Error).message;
  } finally {
    busy = false;
  }
}
async function create(name: string, faction: string) {
  const { character } = await api('characters', { name, faction });
  connect(character.characterId);
}
async function resume() {
  const me = await api('me');
  if (me.characters[0]) return connect(me.characters[0].characterId);
  $('auth').innerHTML =
    `<form><label>Call sign<input name="pilot" required minlength="3" maxlength="20" value="${esc(me.account.username)}"></label>
 <label>Allegiance<select name="faction"><option value="AURORA_LEAGUE">Aurora League</option><option value="IRON_SYNDICATE">Iron Syndicate</option><option value="OUTLAND_COLLECTIVE">Outland Collective</option></select></label>
 <p id="lore"></p><button class="primary">Launch Scout Mk I ${icon('arrow')}</button><button type="button" id="back">Sign out</button></form>`;
  $('back').onclick = logout;
  const f = $('auth').querySelector('select')!;
  const lore = () => {
    $('lore').textContent = [
      'Supply remote settlements. Allied bonus: +15% mining yield.',
      'Defend the shipyards. Allied bonus: +15% combat damage.',
      'Keep outer colonies independent. Allied bonus: +15% colony trade prices.',
    ][f.selectedIndex];
  };
  f.onchange = lore;
  lore();
  $('auth').querySelector('form')!.onsubmit = (e) => {
    e.preventDefault();
    void create($('auth').querySelector('input')!.value, f.value).catch(
      (err) => ($('feedback').textContent = err.message),
    );
  };
}
let lastSave = 0;
function sync(p: Pilot, w: World) {
  const start = !pilot,
    changed = start || world.sectorCode !== w.sectorCode,
    landed =
      p.navigation.docked && (start || !pilot.navigation.docked || p.locationNode !== pilot.locationNode);
  if (!start && p.isRespawning && !pilot.isRespawning) space.impact(true);
  if (!start && (changed || p.navigation.warpUntil > pilot.navigation.warpUntil)) {
    sound.play('warp');
    $('entry').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 950 });
  }
  const previous = !start ? lessons(pilot) : null;
  const step = lessons(p);
  const advanced = previous && step.tutorialStage !== previous.tutorialStage;
  const levelUp = !start && p.level > pilot.level;
  pilot = p;
  world = w;
  if (start) {
    document.body.classList.add('play');
    $('welcome').hidden = true;
    $('auth').replaceChildren();
    $('hud').hidden = $('system').hidden = false;
    panels.close();
    sound.play('start');
    if (localStorage['vm-guest']) notify('Guest flight. Signing out ends access to this pilot.');
  }
  space.sync(w, p);
  if (changed && space.mapping) toggleMap();
  if (changed || !space.actors.has(selected)) {
    selected = p.navigation.autopilotNodeCode || node('planet').code;
    if (changed) space.aim(space.actors.get(selected)!.data, p);
  }
  if (landed && (!start || p.navigation.dockedNodeType === 'planet')) {
    if (p.navigation.dockedNodeType !== 'station') selected = p.locationNode;
    if (!start) notify('Docked at ' + space.actors.get(p.locationNode)?.data.name);
  }
  if (advanced) school.expand();
  if (levelUp && advanced && !p.onboarding.practice)
    notify(
      'Pilot level ' +
        p.level +
        (step.tutorialCompleted
          ? ' · Flight school complete'
          : ' · ' + (step.tutorialStage === 2 ? 'Planet intel unlocked' : 'Mining lesson passed')),
    );
  hud();
  panels.update(p);
  if (connected && (landed || changed || advanced || Date.now() - lastSave > 5000)) {
    lastSave = Date.now();
    try {
      localStorage['vm-last'] = JSON.stringify({ p, w });
    } catch {}
  }
}
function connect(id: number) {
  status('Connecting');
  const ws = (socket = new WebSocket(
    (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws',
  ));
  ws.onopen = () => ws.send(JSON.stringify({ type: 'auth', token, characterId: id }));
  ws.onmessage = (event) => {
    const { type, payload: d } = JSON.parse(event.data);
    school.receive(type, d.now);
    if (d.activeQuests) school.contracts = d.activeQuests;
    if (type === 'error') {
      if (!connected) {
        ws.close(4000);
        status(d.message.includes('server full') ? 'Full' : 'Signed out');
        if (pilot) {
          notify(d.message);
          return;
        }
        access();
        $('feedback').textContent = d.message;
      } else notify(d.message);
      return;
    }
    if (type === 'shot') {
      space.beam(d.origin, d.target, d.color, d.hit);
      if (d.hit && d.target.code === 'PLAYER_' + id) {
        space.impact(d.destroyed);
        sound.play('damage');
      }
      return;
    }
    if (type === 'chatMessage' || type === 'chatHistory') {
      panels.chat(d.messages || [d.message], !!d.messages);
      return;
    }
    if (type === 'snapshot') {
      status('Online', true);
      connected = true;
    }
    const before = pilot?.navigation.docked;
    const oldLevel = pilot?.level;
    if (d.character || d.characterRealtime) {
      const p = d.character || { ...pilot, ...d.characterRealtime };
      sync(p, d.world || { ...world, ...d.worldDelta });
      if (
        (type === 'tick' &&
          ((!before && p.navigation.docked) || d.world || d.characterRealtime?.isRespawning)) ||
        (type !== 'snapshot' && (d.dockedAt || d.scan || d.questUpdates?.length))
      )
        send('snapshot');
    }
    for (const s of d.worldDelta?.events || []) {
      if (s.type === 'npcShot') {
        space.beam({ x: s.fromX, y: s.fromY, z: s.fromZ }, { x: s.toX, y: s.toY, z: s.toZ }, s.color, s.hit);
        if (s.hit && s.targetCharacterId === id) {
          space.impact();
          sound.play('damage');
        }
      }
    }
    for (const item of d.characterRealtime?.recentActions || [])
      if (item.action === 'assist') notify('Assist · ' + item.target + ' · +' + item.xp + ' XP');
    if (d.mining) {
      sound.play('mine');
      space.beam(
        pilot.position,
        space.actors.get(d.mining.nodeCode)?.data || pilot.position,
        '#77ffda',
        true,
        0.78,
      );
      if (pilot.level === oldLevel)
        notify(
          '+' +
            d.mining.amount +
            ' ' +
            readable(d.mining.resourceCode) +
            '  /  ' +
            pilot.cargoUsed +
            ' of ' +
            pilot.cargoLimit,
        );
    }
    if (d.fire) {
      const f = d.fire;
      sound.play('fire');
      space.beam(f.origin, f.target, f.weapon.color, f.hit);
      notify(f.target.name + ' · ' + (f.destroyed ? 'Destroyed' : f.hit ? f.damage + ' damage' : 'Miss'));
    }
    if (type === 'scanNodeResult') notify('Scan complete · +' + d.scan.xpGained + ' XP');
    if (type === 'escortQuestFailed') notify('Convoy lost. Escort contract failed.');
    if (d.etaSeconds) notify('Autopilot · ' + Math.ceil(d.etaSeconds) + ' s');
  };
  ws.onclose = (e) => {
    connected = false;
    school.receive('close');
    if (pilot) hud();
    controls.reset();
    if (e.code === 4002) {
      logout();
      return;
    }
    if (e.code === 4000 || e.code === 4001 || e.code === 4003) {
      status('Disconnected');
      if (e.code === 4001) notify('This pilot connected in another tab.');
      return;
    }
    status('Reconnecting');
    window.setTimeout(() => connect(id), 2400);
  };
}
function button(key: string, label: string, glyph = key) {
  return `<button data-cmd="${key}">${icon(glyph)}${label}</button>`;
}
$('controls').innerHTML =
  button('camera', 'Camera') +
  button('dock', 'Dock') +
  button('mine', 'Mine') +
  button('scannode', 'Scan', 'scan') +
  button('fire', 'Fire');
$('combat').innerHTML = '<select aria-label="Weapon"></select>' + button('fire', 'Fire');
const weapon = $('combat').querySelector('select')!;
weapon.onchange = () => {
  send('selectweapon', { weaponCode: weapon.value });
  weapon.blur();
};
$('bar').innerHTML = Object.entries({
  nav: 'Sector',
  map: 'Map',
  ship: 'Ship',
  cargo: 'Cargo',
  quests: 'Quests',
  market: 'Trade',
  chat: 'Chat',
  user: 'Pilot',
})
  .map(([k, v]) => button(k, v))
  .join('');
$('hud').onclick = (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>('[data-cmd]');
  if (!b) return;
  const key = b.dataset.cmd!;
  if (b.parentElement === $('bar') && key !== 'map') void panels.open(key);
  else action(key);
};
function hud() {
  const p = pilot,
    nav = p.navigation,
    h = p.shipDurability || p.activeShip;
  const meter = (name: string, n: number, max: number, color = '#5aebff') =>
    `<div class="meter"><span>${name}</span><div class="track"><i style="width:${Math.min(100, (n / max) * 100)}%;background:${color}"></i></div><span>${Math.ceil(n)}/${max}</span></div>`;
  $('system').textContent = world.sectorName + ' · ' + (world.pvpEnabled ? 'PVP · ' : '') + p.coin + ' cr';
  const protection = Math.max(0, Math.ceil(((p.safety?.newbieProtectionUntil || 0) - Date.now()) / 60000));
  const edge = Object.entries(world.sectors.find((s) => s.code === world.sectorCode)?.edgeLinks || {}).find(
    ([k]) =>
      (
        ({
          left: p.position.x,
          right: 100 - p.position.x,
          top: p.position.y,
          bottom: 100 - p.position.y,
        }) as Record<string, number>
      )[k] < 8,
  );
  $('courseInfo').textContent = edge
    ? readable(edge[0]) + ' edge / ' + edge[1]
    : protection
      ? 'Protected · ' + protection + 'm'
      : world.pvpEnabled
        ? 'PvP sector'
        : 'Danger ' + world.dangerLevel;
  $('player').innerHTML =
    `<span class="mono">Lv ${p.level} / ${esc(p.activeShip.displayName)}</span><b>${esc(p.name)}</b>` +
    meter('Hull', h.hull, h.hullMax, '#a5f3bc') +
    meter('Shield', h.shield, h.shieldMax) +
    meter('Fuel', nav.fuel, nav.fuelMax, '#ffbe7b') +
    meter('Cargo', p.cargoUsed, p.cargoLimit, '#c5d8ff');
  $('readouts').textContent =
    (nav.docked ? 'Docked' : nav.autopilotNodeCode ? 'Auto' : p.velocity.speed.toFixed(1) + ' u/s') +
    '   /   Alt ' +
    p.position.z.toFixed(1) +
    '   /   ' +
    space.mode;
  $('cockpit').hidden = space.mode !== 'Cockpit' || nav.dockedNodeType === 'planet';
  $('reticle').hidden = nav.dockedNodeType === 'planet';
  if (!weapon.options.length) for (const w of p.combat.weapons) weapon.add(new Option(w.name, w.code));
  if (document.activeElement !== weapon && weapon.value !== p.combat.selectedWeaponCode)
    weapon.value = p.combat.selectedWeaponCode;
  school.update(p, world, connected);
  const obj = space.actors.get(selected)?.data;
  if (obj) {
    const at = nav.docked && p.locationNode === selected,
      moving = nav.autopilotNodeCode === selected;
    const delay = Math.ceil((nav.warpUntil - school.time) / 1000);
    const close = dist(obj, p.position) < 5.9;
    const warpReady = delay <= 0 && nav.fuel >= 20;
    const key = [selected, at, moving, close, warpReady, delay > 0 ? delay : 0].join(':');
    const box = $('target');
    if (box.dataset.key !== key) {
      box.dataset.key = key;
      const btn = (cmd: string, label: string, disabled = false) =>
        `<button class="minor" data-cmd="${cmd}" ${disabled ? 'disabled' : ''}>${label}</button>`;
      const travel = world.nodes.includes(obj)
        ? at
          ? btn('launch', 'Launch')
          : btn(moving ? 'stop' : 'go', moving ? 'Stop' : 'Fly') +
            (close ? btn('dock', 'Dock') : btn('warp', delay > 0 ? delay + 's' : 'Warp', !warpReady))
        : '';
      box.innerHTML = `<div class="mono">${at ? 'Docked' : readable(obj.type)}</div><strong>${esc(obj.name)}</strong><small></small><div class="row">${travel}${btn('inspect', 'Intel')}</div>`;
    }
    box.querySelector('small')!.textContent = at
      ? 'Local operations'
      : dist(obj, p.position).toFixed(1) +
        ' u · ' +
        (obj.hp != null ? obj.hp + ' HP' : obj.intelLocked ? 'Uncharted' : 'Alt ' + obj.z);
  }
  radar();
}
function radar() {
  const c = ($('radar') as HTMLCanvasElement).getContext('2d')!;
  c.clearRect(0, 0, 304, 304);
  c.save();
  c.translate(152, 152);
  c.fillStyle = '#031323cc';
  c.strokeStyle = '#74dafa70';
  c.lineWidth = 2;
  const ring = (x: number, y: number, r: number) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
  };
  ring(0, 0, 149);
  c.fill();
  c.stroke();
  c.clip();
  ring(0, 0, 80);
  c.stroke();
  for (const a of space.actors.values()) {
    const t = a.data;
    c.fillStyle = t.type === 'hostile' ? '#ff7378' : t.code === selected ? '#ffde77' : '#84dfff';
    ring((t.x - pilot.position.x) * 2, (t.y - pilot.position.y) * 2, t.code === selected ? 8 : 5);
    c.fill();
  }
  c.rotate(-space.yaw);
  c.fillStyle = 'white';
  c.beginPath();
  c.moveTo(0, -14);
  c.lineTo(-9, 9);
  c.lineTo(9, 9);
  c.fill();
  c.restore();
}
function toggleMap() {
  panels.close();
  controls.reset();
  school.stop();
  space.toggleMap(world);
  $('atlas').hidden = !space.mapping;
  document.body.classList.toggle('mapping', space.mapping);
  if (space.mapping) space.onMap(world.sectorCode);
}
$('radarBtn').onclick = $('mapClose').onclick = toggleMap;
space.onMap = (code) => {
  space.mapFocus = code;
  const s = world.sectors.find((x) => x.code === code)!,
    jump = world.jumpOptions.find((x) => x.toSectorCode === code);
  const routes = Object.entries(s.edgeLinks || {})
    .map(([side, id]) => side + ' ' + id.slice(2))
    .join('  /  ');
  $('mapInfo').textContent = (code === world.sectorCode ? 'Current sector · ' : '') + routes;
  $('destination').innerHTML =
    `<div class="mono">${s.name} · Danger ${s.dangerLevel} ${s.pvpEnabled ? '· PvP' : ''}</div><div class="row"><button class="minor" id="relay">${jump ? 'Jump · ' + jump.fuelCost + ' fuel' : pilot.navigation.dockedNodeType === 'relay' ? 'View routes' : 'Fly to relay'}</button><button class="minor" id="exitMap">Return</button></div>`;
  $('exitMap').onclick = toggleMap;
  $('relay').onclick = () => {
    toggleMap();
    if (jump) send('jump', { sectorCode: code });
    else if (pilot.navigation.dockedNodeType === 'relay') void panels.open('nav');
    else course(node('relay').code);
  };
};
function frame(t: number) {
  controls.update(t);
  space.draw(pilot, selected);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
setInterval(() => sound.update(space.throttle), 200);
async function start() {
  try {
    const health = await api('health');
    inviteOnly = !!health.inviteOnly;
    subscriberUrl = health.subscriberUrl || '';
    status('Online', true);
    if (token) await resume();
    else access();
  } catch (err) {
    if (err instanceof TypeError || (err as { status?: number }).status !== 401) {
      status('Offline');
      if (token && localStorage['vm-last']) {
        const { p, w } = JSON.parse(localStorage['vm-last']);
        sync(p, w);
        connect(p.characterId);
        return;
      }
    } else {
      localStorage.removeItem('voidmark_token');
      localStorage.removeItem('vm-last');
      token = '';
    }
    access();
    $('feedback').textContent = (err as Error).message;
  }
}
void start();
if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/service-worker.js');
