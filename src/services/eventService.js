const worldData = require('../data/world');
const { state } = require('./store');
const playerService = require('./playerService');

const EVENT_TYPES = {
  ASTEROID_STORM: 'ASTEROID_STORM',
  PIRATE_RAID: 'PIRATE_RAID',
  TRADE_BOOM: 'TRADE_BOOM',
  DISTRESS_SIGNAL: 'DISTRESS_SIGNAL'
};

const ROLL_CHANCE = 0.15;
const ASTEROID_STORM_DURATION_MS = 5 * 60 * 1000;
const PIRATE_RAID_DURATION_MS = 3 * 60 * 1000;
const TRADE_BOOM_DURATION_MS = 5 * 60 * 1000;
const DISTRESS_SIGNAL_DURATION_MS = 3 * 60 * 1000;

const ASTEROID_STORM_MINING_MULTIPLIER = 2.0;
const TRADE_BOOM_PRICE_MULTIPLIER = 1.5;
const PIRATE_RAID_MIN_HOSTILES = 5;
const PIRATE_RAID_MAX_HOSTILES = 8;
const DISTRESS_SIGNAL_COIN_REWARD = 500;
const DISTRESS_SIGNAL_XP_REWARD = 120;

const TRADEABLE_RESOURCES = [
  'iron_ore',
  'copper_ore',
  'silica',
  'water_ice',
  'titanium_ore',
  'uranium_ore',
  'xenon_gas',
  'cobalt_ore'
];

const RESOURCE_DISPLAY_NAMES = {
  iron_ore: 'Iron Ore',
  copper_ore: 'Copper Ore',
  silica: 'Silica',
  water_ice: 'Water Ice',
  titanium_ore: 'Titanium Ore',
  uranium_ore: 'Uranium Ore',
  xenon_gas: 'Xenon Gas',
  cobalt_ore: 'Cobalt Ore'
};

let nextEventId = 1;

function createEventId() {
  return nextEventId++;
}

function pickRandomSector(filterFn) {
  const sectors = worldData.sectors.filter(filterFn || (() => true));
  if (!sectors.length) return null;
  return sectors[Math.floor(Math.random() * sectors.length)];
}

function pickRandomResource() {
  return TRADEABLE_RESOURCES[Math.floor(Math.random() * TRADEABLE_RESOURCES.length)];
}

function createAsteroidStorm() {
  const sector = pickRandomSector((s) => s.dangerLevel >= 2 && s.dangerLevel <= 4);
  if (!sector) return null;

  return {
    eventId: createEventId(),
    type: EVENT_TYPES.ASTEROID_STORM,
    sectorCode: sector.code,
    sectorName: sector.name,
    miningMultiplier: ASTEROID_STORM_MINING_MULTIPLIER,
    startedAt: Date.now(),
    expiresAt: Date.now() + ASTEROID_STORM_DURATION_MS,
    description: `Asteroid Storm in ${sector.name} -- 2x mining yield!`
  };
}

function createPirateRaid() {
  const sector = pickRandomSector((s) => s.dangerLevel >= 3);
  if (!sector) return null;

  const hostileCount = PIRATE_RAID_MIN_HOSTILES +
    Math.floor(Math.random() * (PIRATE_RAID_MAX_HOSTILES - PIRATE_RAID_MIN_HOSTILES + 1));

  return {
    eventId: createEventId(),
    type: EVENT_TYPES.PIRATE_RAID,
    sectorCode: sector.code,
    sectorName: sector.name,
    hostileCount,
    raidHostileCodes: [],
    raidComplete: false,
    startedAt: Date.now(),
    expiresAt: Date.now() + PIRATE_RAID_DURATION_MS,
    description: `Pirate Raid in ${sector.name} -- ${hostileCount} hostiles incoming!`
  };
}

function createTradeBoom() {
  const resourceCode = pickRandomResource();
  const displayName = RESOURCE_DISPLAY_NAMES[resourceCode] || resourceCode;

  return {
    eventId: createEventId(),
    type: EVENT_TYPES.TRADE_BOOM,
    resourceCode,
    priceMultiplier: TRADE_BOOM_PRICE_MULTIPLIER,
    startedAt: Date.now(),
    expiresAt: Date.now() + TRADE_BOOM_DURATION_MS,
    description: `Trade Boom -- ${displayName} sells for 1.5x at all stations!`
  };
}

function createDistressSignal() {
  const sector = pickRandomSector(() => true);
  if (!sector) return null;

  const signalX = 10 + Math.random() * 80;
  const signalY = 10 + Math.random() * 80;

  return {
    eventId: createEventId(),
    type: EVENT_TYPES.DISTRESS_SIGNAL,
    sectorCode: sector.code,
    sectorName: sector.name,
    signalX: Math.round(signalX * 10) / 10,
    signalY: Math.round(signalY * 10) / 10,
    claimedByCharacterId: null,
    coinReward: DISTRESS_SIGNAL_COIN_REWARD,
    xpReward: DISTRESS_SIGNAL_XP_REWARD,
    startedAt: Date.now(),
    expiresAt: Date.now() + DISTRESS_SIGNAL_DURATION_MS,
    description: `Distress Signal detected in ${sector.name}! First responder gets ${DISTRESS_SIGNAL_COIN_REWARD} cr + ${DISTRESS_SIGNAL_XP_REWARD} XP.`
  };
}

const EVENT_CREATORS = [
  createAsteroidStorm,
  createPirateRaid,
  createTradeBoom,
  createDistressSignal
];

function rollForEvent() {
  if (Math.random() > ROLL_CHANCE) {
    return null;
  }

  // Avoid duplicate active events of same type in same sector
  const creatorIndex = Math.floor(Math.random() * EVENT_CREATORS.length);
  const event = EVENT_CREATORS[creatorIndex]();
  if (!event) return null;

  // Check for duplicates: same type in same sector (or same type for global events like TRADE_BOOM)
  const isDuplicate = state.worldEvents.some((existing) => {
    if (existing.type !== event.type) return false;
    if (event.sectorCode && existing.sectorCode === event.sectorCode) return true;
    if (event.type === EVENT_TYPES.TRADE_BOOM && existing.resourceCode === event.resourceCode) return true;
    return false;
  });

  if (isDuplicate) return null;

  state.worldEvents.push(event);
  return event;
}

function getActiveEvents() {
  const now = Date.now();
  return state.worldEvents
    .filter((event) => now < event.expiresAt)
    .map((event) => ({ ...event }));
}

function getActiveEventsForSector(sectorCode) {
  const now = Date.now();
  const normalized = String(sectorCode || '').trim().toUpperCase();
  return state.worldEvents.filter((event) => {
    if (now >= event.expiresAt) return false;
    // Global events (TRADE_BOOM) apply everywhere
    if (!event.sectorCode) return true;
    return String(event.sectorCode).toUpperCase() === normalized;
  });
}

function getMiningMultiplier(sectorCode) {
  const events = getActiveEventsForSector(sectorCode);
  for (const event of events) {
    if (event.type === EVENT_TYPES.ASTEROID_STORM) {
      return event.miningMultiplier;
    }
  }
  return 1.0;
}

function getSellPriceMultiplier(resourceCode) {
  const now = Date.now();
  for (const event of state.worldEvents) {
    if (now >= event.expiresAt) continue;
    if (event.type === EVENT_TYPES.TRADE_BOOM && event.resourceCode === resourceCode) {
      return event.priceMultiplier;
    }
  }
  return 1.0;
}

function claimDistressSignal(characterId, sectorCode) {
  const now = Date.now();
  const normalized = String(sectorCode || '').trim().toUpperCase();
  const character = playerService.getCharacter(characterId);
  if (!character) return null;

  const nav = playerService.getNavigation(characterId);
  if (!nav) return null;

  for (const event of state.worldEvents) {
    if (event.type !== EVENT_TYPES.DISTRESS_SIGNAL) continue;
    if (now >= event.expiresAt) continue;
    if (event.claimedByCharacterId) continue;
    if (String(event.sectorCode).toUpperCase() !== normalized) continue;

    const distance = Math.hypot(nav.x - event.signalX, nav.y - event.signalY, nav.z || 0);
    if (distance > 8) continue;

    event.claimedByCharacterId = characterId;
    event.expiresAt = now; // Expire immediately after claim

    playerService.addCoin(characterId, event.coinReward);
    playerService.addXp(characterId, event.xpReward);

    return {
      eventId: event.eventId,
      coinReward: event.coinReward,
      xpReward: event.xpReward
    };
  }

  return null;
}

function processEventTick(elapsedMs) {
  const now = Date.now();
  const expired = [];
  const remaining = [];

  for (const event of state.worldEvents) {
    if (now >= event.expiresAt) {
      expired.push(event);
    } else {
      remaining.push(event);
    }
  }

  for (const event of expired) {
    cleanupEvent(event);
  }

  state.worldEvents = remaining;

  // Check distress signal proximity for all active players
  for (const event of remaining) {
    if (event.type !== EVENT_TYPES.DISTRESS_SIGNAL) continue;
    if (event.claimedByCharacterId) continue;

    for (const characterId of playerService.getAllCharacterIds()) {
      const character = playerService.getCharacter(characterId);
      if (!character) continue;
      const charSector = String(character.sectorCode || '').toUpperCase();
      if (charSector !== String(event.sectorCode).toUpperCase()) continue;

      const nav = playerService.getNavigation(characterId);
      if (!nav) continue;

      const distance = Math.hypot(nav.x - event.signalX, nav.y - event.signalY, nav.z || 0);
      if (distance <= 8) {
        event.claimedByCharacterId = characterId;
        event.expiresAt = now;
        playerService.addCoin(characterId, event.coinReward);
        playerService.addXp(characterId, event.xpReward);
        break;
      }
    }
  }

  return { expired, active: remaining };
}

function cleanupEvent(event) {
  // Pirate raid: remove spawned hostiles
  if (event.type === EVENT_TYPES.PIRATE_RAID && event.raidHostileCodes?.length) {
    // Hostiles are cleaned up via their respawn timer naturally,
    // but we mark them for immediate removal by setting respawnAt to 0
    // (handled in worldService by the sector runtime)
  }
  // Other events: effects stop being applied since the event is removed from the active list
}

function spawnRaidHostiles(event, sectorRuntime) {
  if (!event || event.type !== EVENT_TYPES.PIRATE_RAID) return;
  if (event.raidHostileCodes.length > 0) return; // Already spawned

  const count = event.hostileCount || PIRATE_RAID_MIN_HOSTILES;
  const dangerLevel = sectorRuntime.dangerLevel || 3;

  for (let i = 0; i < count; i++) {
    const code = `RAID_${event.eventId}_${i + 1}`;
    const maxHp = 90 + dangerLevel * 25 + Math.floor(Math.random() * 40);
    const speed = 1.8 + Math.random() * 1.6;
    const heading = Math.random() * Math.PI * 2;
    const spawnX = 10 + Math.random() * 80;
    const spawnY = 10 + Math.random() * 80;

    const hostile = {
      code,
      name: `Raider ${i + 1}`,
      hostileType: 'pirate_fighter',
      faction: null,
      spawnX,
      spawnY,
      x: spawnX,
      y: spawnY,
      vx: Math.cos(heading) * speed,
      vy: Math.sin(heading) * speed,
      aggression: 0.7 + Math.random() * 0.2,
      maxHp,
      hp: maxHp,
      respawnSeconds: 999999, // Don't respawn after raid
      alive: true,
      respawnAt: 0,
      attackCooldownUntil: 0,
      weapon: { code: 'PULSE_CANNON', name: 'Pulse Cannon', class: 'energy', damage: 28, range: 22, cooldownMs: 1800, color: '#ff4466' },
      attackRange: 10
    };

    sectorRuntime.hostiles.push(hostile);
    sectorRuntime.hostileIndex.set(code, hostile);
    event.raidHostileCodes.push(code);
  }
}

function checkRaidCompletion(event, sectorRuntime) {
  if (!event || event.type !== EVENT_TYPES.PIRATE_RAID) return false;
  if (event.raidComplete) return false;
  if (!event.raidHostileCodes.length) return false;

  const allDead = event.raidHostileCodes.every((code) => {
    const hostile = sectorRuntime.hostileIndex.get(code);
    return !hostile || !hostile.alive;
  });

  if (allDead) {
    event.raidComplete = true;

    // Reward all players in the sector
    for (const characterId of playerService.getAllCharacterIds()) {
      const character = playerService.getCharacter(characterId);
      if (!character) continue;
      if (String(character.sectorCode || '').toUpperCase() !== String(event.sectorCode).toUpperCase()) continue;

      const bonusCoin = 200 + sectorRuntime.dangerLevel * 50;
      const bonusXp = 80 + sectorRuntime.dangerLevel * 20;
      playerService.addCoin(characterId, bonusCoin);
      playerService.addXp(characterId, bonusXp);
    }

    // End the event early
    event.expiresAt = Date.now();
    return true;
  }

  return false;
}

function removeRaidHostiles(event, sectorRuntime) {
  if (!event || !event.raidHostileCodes?.length) return;

  for (const code of event.raidHostileCodes) {
    const index = sectorRuntime.hostiles.findIndex((h) => h.code === code);
    if (index >= 0) {
      sectorRuntime.hostiles.splice(index, 1);
    }
    sectorRuntime.hostileIndex.delete(code);
  }
}

function resetEvents() {
  state.worldEvents = [];
  nextEventId = 1;
}

module.exports = {
  EVENT_TYPES,
  ROLL_CHANCE,
  ASTEROID_STORM_MINING_MULTIPLIER,
  TRADE_BOOM_PRICE_MULTIPLIER,
  DISTRESS_SIGNAL_COIN_REWARD,
  DISTRESS_SIGNAL_XP_REWARD,
  rollForEvent,
  getActiveEvents,
  getActiveEventsForSector,
  getMiningMultiplier,
  getSellPriceMultiplier,
  claimDistressSignal,
  processEventTick,
  cleanupEvent,
  spawnRaidHostiles,
  checkRaidCompletion,
  removeRaidHostiles,
  resetEvents,
  createAsteroidStorm,
  createPirateRaid,
  createTradeBoom,
  createDistressSignal
};
