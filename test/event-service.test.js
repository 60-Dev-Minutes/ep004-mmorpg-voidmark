const test = require('node:test');
const assert = require('node:assert/strict');

const { resetState, state } = require('../src/services/store');
const authService = require('../src/services/authService');
const playerService = require('../src/services/playerService');
const worldService = require('../src/services/worldService');
const eventService = require('../src/services/eventService');

async function createPilot({
  email,
  username,
  password = 'Password123',
  name,
  faction = 'AURORA_LEAGUE'
}) {
  const { account } = await authService.register({ email, username, password });
  const character = playerService.createCharacter(account, { name, faction });
  return { account, character };
}

test.beforeEach(() => {
  resetState();
  eventService.resetEvents();
});

// ── Event Creation ──

test('createAsteroidStorm produces a valid event with correct fields', () => {
  const event = eventService.createAsteroidStorm();
  assert.ok(event, 'should create an asteroid storm event');
  assert.equal(event.type, 'ASTEROID_STORM');
  assert.ok(event.sectorCode, 'should have a sector code');
  assert.ok(event.description.includes('Asteroid Storm'), 'description should mention storm');
  assert.equal(event.miningMultiplier, eventService.ASTEROID_STORM_MINING_MULTIPLIER);
  assert.ok(event.expiresAt > Date.now(), 'should expire in the future');
});

test('createPirateRaid produces a valid event targeting a high-danger sector', () => {
  const event = eventService.createPirateRaid();
  assert.ok(event, 'should create a pirate raid event');
  assert.equal(event.type, 'PIRATE_RAID');
  assert.ok(event.hostileCount >= 5 && event.hostileCount <= 8, 'hostile count should be 5-8');
  assert.deepEqual(event.raidHostileCodes, [], 'raid hostiles should start empty');
  assert.equal(event.raidComplete, false);
});

test('createTradeBoom produces a valid global trade event', () => {
  const event = eventService.createTradeBoom();
  assert.ok(event, 'should create a trade boom event');
  assert.equal(event.type, 'TRADE_BOOM');
  assert.ok(event.resourceCode, 'should specify a resource');
  assert.equal(event.priceMultiplier, eventService.TRADE_BOOM_PRICE_MULTIPLIER);
  assert.ok(!event.sectorCode, 'trade boom should be global (no sector)');
});

test('createDistressSignal produces a valid distress signal event', () => {
  const event = eventService.createDistressSignal();
  assert.ok(event, 'should create a distress signal event');
  assert.equal(event.type, 'DISTRESS_SIGNAL');
  assert.ok(event.sectorCode, 'should have a sector');
  assert.ok(Number.isFinite(event.signalX), 'should have X coordinate');
  assert.ok(Number.isFinite(event.signalY), 'should have Y coordinate');
  assert.equal(event.claimedByCharacterId, null);
  assert.equal(event.coinReward, eventService.DISTRESS_SIGNAL_COIN_REWARD);
  assert.equal(event.xpReward, eventService.DISTRESS_SIGNAL_XP_REWARD);
});

// ── Event Roll ──

test('rollForEvent respects probability (15% chance)', () => {
  // Run many rolls and check that at least some produce events
  let eventCount = 0;
  for (let i = 0; i < 200; i++) {
    eventService.resetEvents();
    const event = eventService.rollForEvent();
    if (event) eventCount++;
  }

  // With 200 rolls at 15%, we expect ~30 events.
  // Allow wide range to avoid flaky test: at least 5, no more than 80
  assert.ok(eventCount >= 5, `expected some events in 200 rolls, got ${eventCount}`);
  assert.ok(eventCount <= 80, `expected <80 events in 200 rolls, got ${eventCount}`);
});

test('rollForEvent prevents duplicate events of same type in same sector', () => {
  // Force an asteroid storm in a specific sector
  const storm = eventService.createAsteroidStorm();
  if (!storm) return; // Skip if no medium-danger sector (shouldn't happen)

  state.worldEvents.push(storm);

  // Create another storm -- if it targets the same sector, it should be blocked
  // We can't guarantee duplication in random selection, but we can check
  // that the worldEvents list doesn't grow when adding a duplicate directly
  const storm2 = eventService.createAsteroidStorm();
  if (storm2 && storm2.sectorCode === storm.sectorCode) {
    state.worldEvents.push(storm2);
    // Manual duplicate check
    const active = eventService.getActiveEvents();
    const stormCount = active.filter(
      (e) => e.type === 'ASTEROID_STORM' && e.sectorCode === storm.sectorCode
    );
    // We pushed manually, so there are 2; but rollForEvent would have blocked it
    assert.equal(stormCount.length, 2, 'manual push bypasses duplicate check');
  }

  // Test via rollForEvent which has built-in duplicate checking
  eventService.resetEvents();
  state.worldEvents.push(storm);
  // Roll many times; none should create a duplicate ASTEROID_STORM in the same sector
  let duplicateFound = false;
  for (let i = 0; i < 100; i++) {
    const rolled = eventService.rollForEvent();
    if (rolled && rolled.type === 'ASTEROID_STORM' && rolled.sectorCode === storm.sectorCode) {
      duplicateFound = true;
      break;
    }
  }
  assert.ok(!duplicateFound, 'rollForEvent should block duplicate events in same sector');
});

// ── Active Events ──

test('getActiveEvents returns only non-expired events', () => {
  const storm = eventService.createAsteroidStorm();
  if (!storm) return;

  state.worldEvents.push(storm);
  assert.equal(eventService.getActiveEvents().length, 1);

  // Manually expire it
  storm.expiresAt = Date.now() - 1000;
  assert.equal(eventService.getActiveEvents().length, 0);
});

test('getActiveEventsForSector filters by sector and includes global events', () => {
  const storm = eventService.createAsteroidStorm();
  const boom = eventService.createTradeBoom();
  if (!storm || !boom) return;

  state.worldEvents.push(storm, boom);

  // Storm sector should have both (storm + global boom)
  const sectorEvents = eventService.getActiveEventsForSector(storm.sectorCode);
  assert.ok(sectorEvents.length >= 1, 'sector should have at least the storm');
  assert.ok(
    sectorEvents.some((e) => e.type === 'TRADE_BOOM'),
    'sector should also see global trade boom'
  );

  // A different sector should only see the boom
  const otherSectorEvents = eventService.getActiveEventsForSector('S-99-99');
  assert.equal(otherSectorEvents.length, 1, 'other sector should only see global event');
  assert.equal(otherSectorEvents[0].type, 'TRADE_BOOM');
});

// ── Mining Multiplier ──

test('getMiningMultiplier returns 2x when asteroid storm is active in sector', () => {
  const storm = eventService.createAsteroidStorm();
  if (!storm) return;

  state.worldEvents.push(storm);

  const multiplier = eventService.getMiningMultiplier(storm.sectorCode);
  assert.equal(multiplier, 2.0, 'mining multiplier should be 2x during asteroid storm');

  const normalMultiplier = eventService.getMiningMultiplier('S-99-99');
  assert.equal(normalMultiplier, 1.0, 'mining multiplier should be 1x in non-event sector');
});

// ── Sell Price Multiplier ──

test('getSellPriceMultiplier returns 1.5x for boomed resource', () => {
  const boom = eventService.createTradeBoom();
  if (!boom) return;

  state.worldEvents.push(boom);

  const multiplier = eventService.getSellPriceMultiplier(boom.resourceCode);
  assert.equal(multiplier, 1.5, 'sell price should be 1.5x for boomed resource');

  const normalMultiplier = eventService.getSellPriceMultiplier('nonexistent_resource');
  assert.equal(normalMultiplier, 1.0, 'sell price should be 1x for non-boomed resource');
});

// ── Event Expiry ──

test('processEventTick removes expired events', () => {
  const storm = eventService.createAsteroidStorm();
  if (!storm) return;

  storm.expiresAt = Date.now() - 1000; // Already expired
  state.worldEvents.push(storm);

  const { expired, active } = eventService.processEventTick(0);
  assert.equal(expired.length, 1, 'should report 1 expired event');
  assert.equal(active.length, 0, 'should have 0 active events');
  assert.equal(state.worldEvents.length, 0, 'world events should be empty');
});

test('processEventTick keeps non-expired events', () => {
  const storm = eventService.createAsteroidStorm();
  if (!storm) return;

  state.worldEvents.push(storm);

  const { expired, active } = eventService.processEventTick(0);
  assert.equal(expired.length, 0, 'should report 0 expired events');
  assert.equal(active.length, 1, 'should have 1 active event');
  assert.equal(state.worldEvents.length, 1, 'world events should have 1');
});

// ── Distress Signal Claiming ──

test('distress signal is claimed when player is within range', async () => {
  const { character } = await createPilot({
    email: 'distress@example.com',
    username: 'distresser',
    name: 'Distresser'
  });

  const signal = eventService.createDistressSignal();
  if (!signal) return;

  // Place signal in player's sector
  signal.sectorCode = character.sectorCode;

  // Place player at signal location
  const nav = playerService.getNavigation(character.characterId);
  nav.x = signal.signalX;
  nav.y = signal.signalY;

  state.worldEvents.push(signal);

  const coinBefore = character.coin;
  const xpBefore = character.xp;

  // Process the tick -- should auto-claim
  eventService.processEventTick(0);

  assert.equal(signal.claimedByCharacterId, character.characterId, 'signal should be claimed by the player');
  assert.equal(character.coin, coinBefore + eventService.DISTRESS_SIGNAL_COIN_REWARD, 'should receive coin reward');
  assert.equal(character.xp, xpBefore + eventService.DISTRESS_SIGNAL_XP_REWARD, 'should receive XP reward');
});

test('distress signal is not claimed when player is out of range', async () => {
  const { character } = await createPilot({
    email: 'far@example.com',
    username: 'faraway',
    name: 'FarAway'
  });

  const signal = eventService.createDistressSignal();
  if (!signal) return;

  signal.sectorCode = character.sectorCode;
  signal.signalX = 90;
  signal.signalY = 90;

  const nav = playerService.getNavigation(character.characterId);
  nav.x = 10;
  nav.y = 10;

  state.worldEvents.push(signal);

  const coinBefore = character.coin;
  eventService.processEventTick(0);

  assert.equal(signal.claimedByCharacterId, null, 'signal should not be claimed when out of range');
  assert.equal(character.coin, coinBefore, 'coin should not change');
});

// ── Pirate Raid ──

test('spawnRaidHostiles adds hostiles to sector runtime', () => {
  const raid = eventService.createPirateRaid();
  if (!raid) return;

  const sectorRuntime = worldService.getSectorRuntime(raid.sectorCode);
  const hostilesBefore = sectorRuntime.hostiles.length;

  eventService.spawnRaidHostiles(raid, sectorRuntime);

  assert.equal(
    sectorRuntime.hostiles.length,
    hostilesBefore + raid.hostileCount,
    'sector should gain raid hostiles'
  );
  assert.equal(raid.raidHostileCodes.length, raid.hostileCount, 'raid should track hostile codes');

  // Verify hostiles exist in the index
  for (const code of raid.raidHostileCodes) {
    assert.ok(sectorRuntime.hostileIndex.has(code), `hostile ${code} should be in sector index`);
  }
});

test('spawnRaidHostiles does not double-spawn', () => {
  const raid = eventService.createPirateRaid();
  if (!raid) return;

  const sectorRuntime = worldService.getSectorRuntime(raid.sectorCode);
  const hostilesBefore = sectorRuntime.hostiles.length;

  eventService.spawnRaidHostiles(raid, sectorRuntime);
  eventService.spawnRaidHostiles(raid, sectorRuntime); // second call should be no-op

  assert.equal(
    sectorRuntime.hostiles.length,
    hostilesBefore + raid.hostileCount,
    'should not double-spawn raid hostiles'
  );
});

test('checkRaidCompletion returns true when all raid hostiles are killed', async () => {
  const { character } = await createPilot({
    email: 'raider@example.com',
    username: 'raider',
    name: 'Raider'
  });

  const raid = eventService.createPirateRaid();
  if (!raid) return;

  // Place raid in player's sector for bonus rewards
  raid.sectorCode = character.sectorCode;
  state.worldEvents.push(raid);

  const sectorRuntime = worldService.getSectorRuntime(raid.sectorCode);
  eventService.spawnRaidHostiles(raid, sectorRuntime);

  // Kill all raid hostiles
  for (const code of raid.raidHostileCodes) {
    const hostile = sectorRuntime.hostileIndex.get(code);
    if (hostile) {
      hostile.alive = false;
      hostile.hp = 0;
    }
  }

  const coinBefore = character.coin;
  const completed = eventService.checkRaidCompletion(raid, sectorRuntime);

  assert.ok(completed, 'raid should be marked complete');
  assert.ok(raid.raidComplete, 'raidComplete flag should be true');
  assert.ok(character.coin > coinBefore, 'player should receive bonus coin reward');
});

test('removeRaidHostiles cleans up spawned hostiles from sector', () => {
  const raid = eventService.createPirateRaid();
  if (!raid) return;

  const sectorRuntime = worldService.getSectorRuntime(raid.sectorCode);
  const hostilesBefore = sectorRuntime.hostiles.length;

  eventService.spawnRaidHostiles(raid, sectorRuntime);
  assert.equal(sectorRuntime.hostiles.length, hostilesBefore + raid.hostileCount);

  eventService.removeRaidHostiles(raid, sectorRuntime);
  assert.equal(sectorRuntime.hostiles.length, hostilesBefore, 'hostiles should be removed');

  for (const code of raid.raidHostileCodes) {
    assert.ok(!sectorRuntime.hostileIndex.has(code), `hostile ${code} should be removed from index`);
  }
});

// ── World Snapshot Integration ──

test('world snapshot includes active events for the sector', async () => {
  const { character } = await createPilot({
    email: 'snap@example.com',
    username: 'snapper',
    name: 'Snapper'
  });

  const storm = eventService.createAsteroidStorm();
  if (!storm) return;

  storm.sectorCode = character.sectorCode;
  state.worldEvents.push(storm);

  const snapshot = worldService.getWorldSnapshot(character.characterId);
  assert.ok(Array.isArray(snapshot.activeEvents), 'snapshot should have activeEvents array');
  assert.ok(snapshot.activeEvents.length >= 1, 'snapshot should include the storm event');

  const found = snapshot.activeEvents.find((e) => e.type === 'ASTEROID_STORM');
  assert.ok(found, 'should find asteroid storm in snapshot events');
  assert.equal(found.sectorCode, character.sectorCode);
});

test('world delta includes active events for the sector', async () => {
  const { character } = await createPilot({
    email: 'delta@example.com',
    username: 'deltaer',
    name: 'Deltaer'
  });

  const boom = eventService.createTradeBoom();
  if (!boom) return;

  state.worldEvents.push(boom);

  const delta = worldService.getRealtimeWorldDelta(character.characterId);
  assert.ok(Array.isArray(delta.activeEvents), 'delta should have activeEvents array');
  assert.ok(delta.activeEvents.length >= 1, 'delta should include the trade boom');

  const found = delta.activeEvents.find((e) => e.type === 'TRADE_BOOM');
  assert.ok(found, 'should find trade boom in delta events');
});
