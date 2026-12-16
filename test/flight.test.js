const test = require('node:test');
const assert = require('node:assert/strict');
const { state, resetState } = require('../src/services/store');
const player = require('../src/services/playerService');
const world = require('../src/services/worldService');
const training = require('../src/services/onboardingService');
const chat = require('../src/services/chatService');
const saves = require('../src/services/statePersistenceService');

function pilot(id = 1) {
  const account = { accountId: id, username: 'Pilot' + id };
  state.accounts.set(id, account);
  return player.createCharacter(account, { name: account.username, faction: 'IRON_SYNDICATE' });
}
function node(id, type) {
  return world.getWorldSnapshot(id).nodes.find((n) => n.type === type);
}
test.beforeEach(() => resetState());
test('old two-axis navigation migrates to zero altitude and accepts bounded diagonal input', () => {
  const { characterId: id } = pilot();
  const nav = player.getNavigation(id);
  delete nav.z;
  delete nav.vz;
  delete nav.thrustZ;
  assert.equal(player.summarizeCharacter(id).position.z, 0);
  assert.throws(() => player.setPilotVector(id, 1, 1, Infinity));
  world.setPilotInput(id, 3, 4, 12);
  assert.ok(Math.abs(Math.hypot(nav.thrustX, nav.thrustY, nav.thrustZ) - 1) < 0.00001);
  world.simulateWorldStep(200);
  assert.ok(nav.z > 0 && nav.vz > 0);
  assert.ok(player.summarizeCharacterRealtime(id).velocity.z > 0);
  nav.z = 35;
  world.simulateWorldStep(200);
  assert.equal(nav.z, 35);
  assert.equal(nav.vz, 0);
});
test('empty ship can climb but cannot refuel in deep space', () => {
  const { characterId: id } = pilot();
  const nav = player.getNavigation(id);
  nav.fuel = 0;
  nav.z = 20;
  world.setPilotInput(id, 0, 0, 1);
  for (let i = 0; i < 20; i++) world.simulateWorldStep(200);
  assert.ok(nav.z > 20 && nav.vz <= 0.9);
  assert.equal(nav.fuel, 0);
});
test('mining, docking and revealing a planet require vertical proximity and landing', () => {
  const { characterId: id } = pilot();
  const nav = player.getNavigation(id),
    planet = node(id, 'planet');
  Object.assign(nav, { x: planet.x, y: planet.y, z: 13, docked: false, dockedNodeType: null });
  assert.throws(() => world.mineAtCurrentLocation(id), /range/);
  assert.throws(() => world.dockAtNearestNode(id), /range/);
  nav.z = 5;
  world.simulateWorldStep(200);
  assert.equal(node(id, 'planet').intelLocked, true);
  assert.throws(() => world.mineAtCurrentLocation(id), /Land/);
  world.dockAtNearestNode(id);
  assert.equal(node(id, 'planet').intelLocked, false);
  assert.ok(world.mineAtCurrentLocation(id).amount > 0);
});
test('autopilot can be cancelled and arrives at an elevated asteroid', () => {
  const { characterId: id } = pilot();
  const goal = world.getWorldSnapshot(id).nodes.find((n) => n.z > 0);
  world.moveCharacterToNode(id, goal.code);
  world.stopPilotInput(id);
  const nav = player.getNavigation(id);
  assert.equal(nav.autopilotNodeCode, null);
  player.setAutopilotNode(id, goal.code);
  for (let i = 0; i < 200 && !nav.docked; i++) world.simulateWorldStep(250);
  assert.equal(nav.docked, true);
  assert.equal(player.getCharacter(id).locationNode, goal.code);
  assert.ok(Math.abs(nav.z - goal.z) < 3);
});
test('warp checks costs and cooldown and clears all thrust', () => {
  const { characterId: id } = pilot();
  const goal = world.getWorldSnapshot(id).nodes.find((n) => n.z < 0);
  const nav = player.getNavigation(id);
  nav.fuel = 19;
  assert.throws(() => world.warpToNode(id, goal.code), /20 fuel/);
  nav.fuel = 44;
  world.setPilotInput(id, 0.2, 0.7, 0.8);
  world.warpToNode(id, goal.code);
  assert.equal(nav.z, goal.z);
  assert.equal(nav.fuel, 24);
  assert.equal(nav.thrustZ, 0);
  assert.equal(nav.docked, true);
  assert.throws(() => world.warpToNode(id, node(id, 'station').code), /recharging/);
});
test('station refit is atomic, preserves progress and cannot create a second ship', () => {
  const p = pilot(),
    id = p.characterId;
  assert.throws(() => player.refitShip(id, { paint: '<bad>' }));
  p.coin = 100000;
  const before = p.coin;
  player.getRuntime(id).shipProgress.skills.engine = 3;
  player.refitShip(id, { paint: '#123abc', shipCode: 'HAULER_MK1' });
  assert.ok(p.coin < before);
  assert.equal(p.ships.length, 1);
  assert.equal(player.summarizeCharacter(id).activeShip.shipCode, 'HAULER_MK1');
  assert.equal(player.summarizeCharacter(id).shipProgress.skills.engine, 3);
  player.addResource(id, 'iron_ore', 32);
  const coin = p.coin;
  assert.throws(() => player.refitShip(id, { shipCode: 'SCOUT_MK1' }), /Unload/);
  assert.equal(p.coin, coin);
  assert.equal(p.ships[0].shipCode, 'HAULER_MK1');
});
test('two-trip training reaches level 4 exactly once, even if the hold was sold early', () => {
  const p = pilot(),
    id = p.characterId;
  training.onDock(id, 'planet');
  assert.equal(p.level, 2);
  training.onMine(id, 28);
  training.onSell(id, 28);
  assert.equal(p.level, 2);
  training.onMine(id, 2);
  assert.equal(p.level, 4);
  assert.ok(training.isTutorialComplete(id));
  training.onDock(id, 'planet');
  training.onSell(id, 18);
  assert.equal(p.level, 4);
});
test('peaceful sectors show online ships, not offline pilots, and cap at 24 others', () => {
  const p = pilot();
  pilot(2);
  assert.equal(world.getWorldSnapshot(p.characterId).players.length, 0);
  for (let i = 3; i < 34; i++) {
    const c = pilot(i);
    state.activeConnections.set(c.characterId, {});
    player.getNavigation(c.characterId).z = i - 2;
  }
  const w = world.getWorldSnapshot(p.characterId);
  assert.equal(w.pvpEnabled, false);
  assert.equal(w.players.length, 24);
  assert.equal(w.players[0].z, 1);
  assert.equal(w.players.at(-1).z, 24);
});
test('private clan history does not leak to faction peers', () => {
  const a = pilot(),
    b = pilot(2);
  a.clanId = 3;
  b.clanId = 4;
  chat.createMessage(a, { channel: 'CLAN', text: 'test' });
  assert.equal(chat.listHistory(b).length, 0);
  b.clanId = 3;
  assert.equal(chat.listHistory(b).length, 1);
});
test('JSON save round trip keeps flight, paint, account ownership and typed daily sets', () => {
  const p = pilot(),
    id = p.characterId;
  state.dailyCompletions.set(id, { completed: new Set([0, 1]) });
  state.clans.set(12, { clanId: 12, name: 'Ring' });
  player.refitShip(id, { paint: '#2255ff' });
  world.warpToNode(id, node(id, 'planet').code);
  player.getNavigation(id).z = 9;
  player.addResource(id, 'silica', 11);
  const data = JSON.parse(JSON.stringify(saves.serializeState()));
  resetState();
  saves.restoreState(data);
  const result = player.summarizeCharacter(id);
  assert.equal(result.position.z, 9);
  assert.equal(result.paint, '#2255ff');
  assert.equal(result.cargoUsed, 11);
  assert.equal(result.coin, 500);
  assert.equal(state.clans.get(12).name, 'Ring');
  assert.ok(state.dailyCompletions.get(id).completed.has(1));
  assert.equal(node(id, 'planet').intelLocked, false);
  assert.equal(player.getCharactersForAccount(1).length, 1);
});

test('subsecond economy ticks do not instantly depopulate a new colony', () => {
  const planets = require('../src/services/planetService');
  planets.initializePlanetEconomies();
  const colony = state.planetEconomy.values().next().value;
  colony.population = 24;
  for (let i = 0; i < 50; i++) planets.simulateColonyTick(200);
  assert.equal(colony.population, 24);
  planets.simulateColonyTick(3600000);
  assert.ok(colony.population < 24);
});
test('a mining burst fits the last free unit of cargo', () => {
  const id = pilot().characterId;
  world.warpToNode(id, node(id, 'planet').code);
  player.addResource(id, 'silica', 27);
  assert.equal(world.mineAtCurrentLocation(id).amount, 1);
  assert.equal(player.summarizeCharacter(id).cargoUsed, 28);
});
test('a recent online helper gets XP and bounty progress but not the kill payout', (t) => {
  const a = pilot(),
    b = pilot(2),
    offline = pilot(3);
  const id = a.characterId;
  const sector = world.getSectorRuntime(a.sectorCode);
  const npc = sector.hostiles[0];
  const original = { ...npc };
  t.after(() => {
    Object.assign(npc, original);
    delete npc.contributors;
  });
  t.mock.method(Math, 'random', () => 0.1);
  Object.assign(npc, { x: 50, y: 50, z: 0, alive: true, hp: 26, hostileType: 'pirate_fighter' });
  state.activeConnections.set(id, {});
  state.questsByCharacter.set(id, new Set([1]));
  const objective = { kind: 'defeat', target: 'pirate_fighter', amount: 2, current: 0 };
  state.questInstances.set(1, {
    questInstanceId: 1,
    characterId: id,
    status: 'ACCEPTED',
    questType: 'BOUNTY',
    objectives: [objective],
  });
  const shot = world.fireWeapon(id, { targetCode: npc.code });
  assert.equal(shot.destroyed, false);
  npc.contributors.set(offline.characterId, Date.now());
  const last = world.fireWeapon(b.characterId, { targetCode: npc.code });
  assert.ok(last.destroyed);
  assert.equal(a.xp, Math.floor(last.rewards.xp / 2));
  assert.equal(a.coin, 500);
  assert.equal(offline.xp, 0);
  assert.equal(objective.current, 1);
  assert.equal(npc.contributors.size, 0);
});
test('fractional mining taxes accumulate across small Scout bursts', () => {
  const planets = require('../src/services/planetService');
  const owner = pilot(),
    miner = pilot(2);
  owner.level = 9;
  owner.coin = 3000;
  const code = node(owner.characterId, 'planet').code;
  planets.claimPlanet(owner.characterId, owner.sectorCode, code);
  for (let i = 0; i < 7; i++) planets.applyMiningTax(owner.sectorCode, code, miner.characterId, 2);
  assert.equal(owner.coin, 801);
});

test('lesson reconciliation repairs old unlocks once without discarding XP, cargo or history', () => {
  const p = pilot(),
    id = p.characterId;
  const o = training.ensureOnboardingState(id);
  player.addXp(id, 62);
  player.addResource(id, 'iron_ore', 4);
  Object.assign(o, { tutorialCompleted: true, minedUnits: 28, soldUnits: 56 });
  const credits = p.coin;
  training.reconcileTutorial(id);
  training.reconcileTutorial(id);
  assert.deepEqual([p.level, p.xp, p.coin, o.tutorialStage], [4, 62, credits, 4]);
  assert.deepEqual(
    [o.dockedPlanets, o.minedUnits, o.soldUnits, player.getRuntime(id).cargoUsed],
    [0, 28, 56, 4],
  );
  p.level = 8;
  training.reconcileTutorial(id);
  assert.equal(p.level, 8);
});

test('a partial early sale leaves only the balance due, even with more than 30 mined', () => {
  const p = pilot(),
    id = p.characterId;
  assert.throws(() => training.setPractice(id, 'start'), /Finish flight school/);
  training.onDock(id, 'station');
  assert.equal(p.level, 1);
  training.onDock(id, 'planet');
  training.onMine(id, 28);
  training.onSell(id, 6);
  training.onMine(id, 4);
  const o = training.getOnboardingState(id);
  assert.equal(p.level, 3);
  assert.match(o.objective, /colony or station \(6\/15\)/);
  training.onSell(id, 8);
  assert.equal(training.isTutorialComplete(id), false);
  training.onSell(id, 1);
  assert.equal(p.level, 4);
  assert.equal(training.isTutorialComplete(id), true);
});

test('practice survives a save, leaves real totals and unlocks intact and never repays graduation', () => {
  const achievements = require('../src/services/achievementService');
  const p = pilot(),
    id = p.characterId;
  world.warpToNode(id, node(id, 'planet').code);
  training.onMine(id, 28);
  training.onSell(id, 15);
  world.mineAtCurrentLocation(id);
  assert.ok(achievements.getAchievements(id).earned.some((a) => a.code === 'FIRST_STEPS'));
  const balance = [p.level, p.xp, p.coin];
  assert.throws(() => training.setPractice(id, 'skip'), /Invalid/);
  training.setPractice(id, 'start');
  assert.ok(training.isTutorialComplete(id));
  const before = player.summarizeCharacterRealtime(id);
  world.dockAtNearestNode(id);
  training.onMine(id, 12);
  training.setPractice(id, 'start');
  assert.equal(before.onboarding.practice.tutorialStage, 1);
  const after = player.summarizeCharacterRealtime(id);
  assert.equal(after.onboarding.practice.tutorialStage, 2);
  assert.equal(after.onboarding.practice.minedUnits, 12);
  assert.equal(after.cargoUsed, 2);
  assert.ok(after.mineCooldownUntil > 0);
  const data = JSON.parse(JSON.stringify(saves.serializeState()));
  resetState();
  saves.restoreState(data);
  training.reconcileTutorial(id);
  training.onSell(id, 15);
  training.onMine(id, 18);
  const graduate = player.summarizeCharacter(id);
  assert.equal(graduate.onboarding.practice.tutorialCompleted, true);
  assert.equal(graduate.onboarding.minedUnits, 60);
  assert.equal(graduate.onboarding.soldUnits, 30);
  assert.deepEqual(achievements.checkAchievements(id), []);
  assert.deepEqual([graduate.level, graduate.xp, graduate.coin], balance);
  training.setPractice(id, 'end');
  assert.equal(training.getOnboardingState(id).practice, null);
  assert.ok(training.isTutorialComplete(id));
});
