const ships = require('../data/ships');
const worldData = require('../data/world');
const weapons = require('../data/weapons');
const modules = require('../data/modules');
const { state, createCharacterId } = require('./store');
const { getEntitlements } = require('./membershipService');

let nextShipInstanceId = 1;

const allowedFactions = new Set(['AURORA_LEAGUE', 'IRON_SYNDICATE', 'OUTLAND_COLLECTIVE']);
const SHIP_SKILLS = ['mining', 'engine', 'fuel', 'hull', 'shield'];
const MAX_SHIP_SKILL_LEVEL = 10;
const LEVEL_CAP = 10;
const weaponByCode = new Map(weapons.map((weapon) => [weapon.code, weapon]));
const moduleByCode = new Map(modules.map((mod) => [mod.code, mod]));
const DEFAULT_WEAPON_CODE = weapons[0]?.code || 'MINING_LASER';
const OUT_OF_COMBAT_THRESHOLD_MS = 5000;

function roundTo(value, places = 2) {
  const factor = 10 ** places;
  return Math.round(Number(value || 0) * factor) / factor;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function getLevelThreshold(level) {
  return Math.round(130 + level * 95);
}

function getSpawnNode() {
  const defaultSector = worldData.sectors.find((sector) => sector.code === worldData.defaultSectorCode) || worldData.sectors[0];
  const nodes = defaultSector?.nodes || [];
  return (
    nodes.find((node) => node.code === 'NEW_HORIZON_STATION') ||
    nodes[0] || {
      code: 'NEW_HORIZON_STATION',
      type: 'station',
      sectorCode: defaultSector?.code || worldData.defaultSectorCode || 'SOL-1',
      x: 50,
      y: 50
    }
  );
}

function createStarterShip() {
  for (const character of state.characters.values()) {
    for (const ship of character.ships || []) {
      const candidate = Number(ship.shipInstanceId || 0) + 1;
      if (candidate > nextShipInstanceId) {
        nextShipInstanceId = candidate;
      }
    }
  }

  const starter = ships.find((ship) => ship.code === 'SCOUT_MK1') || ships[0];
  return {
    shipInstanceId: nextShipInstanceId++,
    shipCode: starter.code,
    customName: 'Pioneer',
    hull: starter.hull,
    shield: starter.shield,
    isActive: true
  };
}

function createShipProgress() {
  return {
    level: 1,
    xp: 0,
    skillPoints: 0,
    skills: {
      mining: 0,
      engine: 0,
      fuel: 0,
      hull: 0,
      shield: 0
    },
    distanceTravelled: 0,
    totalMined: 0
  };
}

function createCombatState() {
  return {
    selectedWeaponCode: DEFAULT_WEAPON_CODE,
    weaponCooldownUntil: {},
    shotsFired: 0,
    shotsHit: 0,
    kills: 0
  };
}

function normalizeWeaponCode(weaponCode) {
  const code = String(weaponCode || '').trim().toUpperCase();
  return weaponByCode.has(code) ? code : null;
}

function getCharactersForAccount(accountId) {
  const ids = state.charactersByAccount.get(accountId);
  if (!ids) {
    return [];
  }

  return Array.from(ids)
    .map((id) => state.characters.get(id))
    .filter(Boolean);
}

function getCharacter(characterId) {
  return state.characters.get(characterId) || null;
}

function getCharacterForAccount(accountId, characterId) {
  const character = getCharacter(characterId);
  if (!character || character.accountId !== accountId) {
    return null;
  }

  return character;
}

function createCharacter(account, payload) {
  const name = String(payload.name || '').trim();
  const faction = String(payload.faction || '').trim();

  if (!name || name.length < 3 || name.length > 24) {
    throw new Error('Character name must be 3-24 characters.');
  }

  if (!allowedFactions.has(faction)) {
    throw new Error('Invalid faction.');
  }

  const existing = getCharactersForAccount(account.accountId);
  if (existing.length >= 1) {
    throw new Error('MVP rule: only one spaceship (and character) is allowed per account.');
  }

  const limits = getEntitlements(account);
  if (existing.length >= limits.characterSlots) {
    throw new Error(`Membership limit reached. Tier allows ${limits.characterSlots} character slot(s).`);
  }

  const duplicateName = existing.some((character) => character.name.toLowerCase() === name.toLowerCase());
  if (duplicateName) {
    throw new Error('Character name already exists on this account.');
  }

  const spawnNode = getSpawnNode();
  const spawnSectorCode =
    String(
      spawnNode.sectorCode ||
        worldData.defaultSectorCode ||
        worldData.sectors?.[0]?.code ||
        'SOL-1'
    );
  const starterShip = createStarterShip();
  const character = {
    characterId: createCharacterId(),
    accountId: account.accountId,
    name,
    faction,
    level: 1,
    xp: 0,
    reputation: 0,
    coin: 500,
    sectorCode: spawnSectorCode,
    locationNode: spawnNode.code,
    createdAt: Date.now(),
    ships: [starterShip],
    activeQuestIds: []
  };

  state.characters.set(character.characterId, character);

  let byAccount = state.charactersByAccount.get(account.accountId);
  if (!byAccount) {
    byAccount = new Set();
    state.charactersByAccount.set(account.accountId, byAccount);
  }
  byAccount.add(character.characterId);

  state.runtimeByCharacter.set(character.characterId, {
    inventory: {},
    cargoUsed: 0,
    mineCooldownUntil: 0,
    moveCooldownUntil: 0,
    completedTemplateCounts: {},
    totalQuestsCompleted: 0,
    shipProgress: createShipProgress(),
    modules: [],
    lastDamageTakenAt: 0,
    escort: null,
    onboarding: {
      tutorialStage: 1,
      tutorialCompleted: false,
      dockedPlanets: 0,
      minedUnits: 0,
      soldUnits: 0,
      sectorsVisited: [spawnSectorCode],
      hostilesDestroyed: 0,
      marketListingsCreated: 0,
      chatMessagesSent: 0,
      planetClaims: 0,
      colonyUpgrades: 0
    },
    safety: {
      newbieProtectionUntil: Date.now() + 1000 * 60 * 60
    },
    crew: 0,
    deaths: 0,
    lastDeathTime: 0,
    isRespawning: false,
    respawnUntil: 0,
    combat: createCombatState(),
    navigation: {
      z: 0, vz: 0, thrustZ: 0,
      x: spawnNode.x,
      y: spawnNode.y,
      vx: 0,
      vy: 0,
      thrustX: 0,
      thrustY: 0,
      autopilotNodeCode: null,
      docked: true,
      dockedNodeType: spawnNode.type || null,
      fuel: 100,
      fuelMax: 100,
      lastUpdatedAt: Date.now()
    },
    lastActions: []
  });

  return character;
}

function getRuntime(characterId) {
  return state.runtimeByCharacter.get(characterId) || null;
}

function ensureCombatState(runtime) {
  if (!runtime) {
    return null;
  }

  if (!runtime.combat) {
    runtime.combat = createCombatState();
  }

  if (!normalizeWeaponCode(runtime.combat.selectedWeaponCode)) {
    runtime.combat.selectedWeaponCode = DEFAULT_WEAPON_CODE;
  }

  if (!runtime.combat.weaponCooldownUntil || typeof runtime.combat.weaponCooldownUntil !== 'object') {
    runtime.combat.weaponCooldownUntil = {};
  }

  runtime.combat.shotsFired = Math.max(0, Number(runtime.combat.shotsFired || 0));
  runtime.combat.shotsHit = Math.max(0, Number(runtime.combat.shotsHit || 0));
  runtime.combat.kills = Math.max(0, Number(runtime.combat.kills || 0));

  return runtime.combat;
}

function ensureShipProgress(runtime) {
  if (!runtime) {
    return null;
  }

  if (!runtime.shipProgress) {
    runtime.shipProgress = createShipProgress();
  }

  for (const key of SHIP_SKILLS) {
    if (!Number.isInteger(runtime.shipProgress.skills?.[key])) {
      runtime.shipProgress.skills[key] = 0;
    }
  }

  runtime.shipProgress.level = Math.max(1, Number(runtime.shipProgress.level || 1));
  runtime.shipProgress.xp = Math.max(0, Number(runtime.shipProgress.xp || 0));
  runtime.shipProgress.skillPoints = Math.max(0, Number(runtime.shipProgress.skillPoints || 0));
  runtime.shipProgress.distanceTravelled = Math.max(0, Number(runtime.shipProgress.distanceTravelled || 0));
  runtime.shipProgress.totalMined = Math.max(0, Number(runtime.shipProgress.totalMined || 0));

  return runtime.shipProgress;
}

function getShipProgressMutable(characterId) {
  return ensureShipProgress(getRuntime(characterId));
}

function getShipProgress(characterId) {
  const runtime = getRuntime(characterId);
  if (!runtime) {
    return null;
  }

  return ensureShipProgress(runtime);
}

function getNextShipLevelXp(level) {
  return Math.round(80 + level * 58);
}

function getShipBonusesFromProgress(progress) {
  const skills = progress?.skills || {};

  return {
    miningMultiplier: 1 + (skills.mining || 0) * 0.08,
    engineMultiplier: 1 + (skills.engine || 0) * 0.06,
    fuelEfficiencyMultiplier: 1 + (skills.fuel || 0) * 0.08,
    fuelCapacityMultiplier: 1 + (skills.fuel || 0) * 0.12,
    fuelRegenMultiplier: 1 + (skills.fuel || 0) * 0.1,
    hullMultiplier: 1 + (skills.hull || 0) * 0.10,
    shieldMultiplier: 1 + (skills.shield || 0) * 0.12
  };
}

function getShipBonuses(characterId) {
  const progress = getShipProgress(characterId);
  return getShipBonusesFromProgress(progress);
}

function getNavigation(characterId) {
  const nav = getRuntime(characterId)?.navigation;
  if (!nav) return null;
  nav.z ??= 0;
  nav.vz ??= 0;
  nav.thrustZ ??= 0;
  return nav;
}

function getAllCharacterIds() {
  return Array.from(state.runtimeByCharacter.keys());
}

function getWeaponDefinition(weaponCode) {
  const normalized = normalizeWeaponCode(weaponCode);
  if (!normalized) {
    return null;
  }
  return weaponByCode.get(normalized) || null;
}

function getWeaponCatalog() {
  return weapons.map((weapon) => ({ ...weapon }));
}

function getCombatState(characterId) {
  const runtime = getRuntime(characterId);
  const combat = ensureCombatState(runtime);
  if (!combat) {
    return null;
  }

  const now = Date.now();
  const selectedWeapon = getWeaponDefinition(combat.selectedWeaponCode) || weapons[0] || null;
  const weaponsState = weapons.map((weapon) => {
    const readyAt = Number(combat.weaponCooldownUntil[weapon.code] || 0);
    const readyInMs = Math.max(0, readyAt - now);
    return {
      code: weapon.code,
      name: weapon.name,
      class: weapon.class,
      damage: weapon.damage,
      range: weapon.range,
      cooldownMs: weapon.cooldownMs,
      projectileSpeed: weapon.projectileSpeed,
      color: weapon.color,
      readyInMs
    };
  });

  return {
    selectedWeaponCode: selectedWeapon?.code || DEFAULT_WEAPON_CODE,
    selectedWeaponName: selectedWeapon?.name || 'Unknown',
    weapons: weaponsState,
    shotsFired: combat.shotsFired,
    shotsHit: combat.shotsHit,
    kills: combat.kills,
    accuracy: combat.shotsFired > 0 ? roundTo((combat.shotsHit / combat.shotsFired) * 100, 1) : 0
  };
}

function setSelectedWeapon(characterId, weaponCode) {
  const normalized = normalizeWeaponCode(weaponCode);
  if (!normalized) {
    throw new Error('Unknown weapon code.');
  }

  const runtime = getRuntime(characterId);
  const combat = ensureCombatState(runtime);
  if (!combat) {
    throw new Error('Character runtime not found.');
  }

  combat.selectedWeaponCode = normalized;
  return getCombatState(characterId);
}

function getWeaponCooldownRemaining(characterId, weaponCode) {
  const runtime = getRuntime(characterId);
  const combat = ensureCombatState(runtime);
  const normalized = normalizeWeaponCode(weaponCode);
  if (!combat || !normalized) {
    return 0;
  }

  const readyAt = Number(combat.weaponCooldownUntil[normalized] || 0);
  return Math.max(0, readyAt - Date.now());
}

function setWeaponCooldown(characterId, weaponCode, cooldownMs) {
  const runtime = getRuntime(characterId);
  const combat = ensureCombatState(runtime);
  const normalized = normalizeWeaponCode(weaponCode);
  if (!combat || !normalized) {
    return;
  }

  combat.weaponCooldownUntil[normalized] = Date.now() + Math.max(0, Number(cooldownMs || 0));
}

function recordWeaponShot(characterId, { hit = false, kill = false } = {}) {
  const runtime = getRuntime(characterId);
  const combat = ensureCombatState(runtime);
  if (!combat) {
    return null;
  }

  combat.shotsFired += 1;
  if (hit) {
    combat.shotsHit += 1;
  }
  if (kill) {
    combat.kills += 1;
  }

  return getCombatState(characterId);
}

function setSector(characterId, sectorCode) {
  const character = getCharacter(characterId);
  if (!character) {
    throw new Error('Character not found.');
  }

  character.sectorCode = String(sectorCode || '').trim().toUpperCase();
}

function syncNavigationFuel(characterId) {
  const nav = getNavigation(characterId);
  if (!nav) {
    return null;
  }

  const bonuses = getShipBonuses(characterId);
  const expectedMax = roundTo(100 * bonuses.fuelCapacityMultiplier, 2);
  nav.fuelMax = expectedMax;
  nav.fuel = clamp(Number(nav.fuel || 0), 0, nav.fuelMax);

  return nav;
}

function spendFuel(characterId, amount) {
  const nav = syncNavigationFuel(characterId);
  if (!nav) {
    return false;
  }

  const cost = Math.max(0, Number(amount || 0));
  if (cost <= 0) {
    return true;
  }

  if (nav.fuel < cost) {
    nav.fuel = 0;
    return false;
  }

  nav.fuel = roundTo(nav.fuel - cost, 3);
  return true;
}

function regenerateFuel(characterId, amount) {
  const nav = syncNavigationFuel(characterId);
  if (!nav) {
    return null;
  }

  const gain = Math.max(0, Number(amount || 0));
  nav.fuel = clamp(roundTo(nav.fuel + gain, 3), 0, nav.fuelMax);
  return {
    fuel: nav.fuel,
    fuelMax: nav.fuelMax
  };
}

function getFuelState(characterId) {
  const nav = syncNavigationFuel(characterId);
  if (!nav) {
    return null;
  }

  return {
    fuel: nav.fuel,
    fuelMax: nav.fuelMax
  };
}

function getShipProgressSummary(characterId) {
  const progress = getShipProgress(characterId);
  if (!progress) {
    return null;
  }

  const bonuses = getShipBonusesFromProgress(progress);

  return {
    level: progress.level,
    xp: roundTo(progress.xp, 2),
    nextLevelXp: getNextShipLevelXp(progress.level),
    skillPoints: progress.skillPoints,
    maxSkillLevel: MAX_SHIP_SKILL_LEVEL,
    skills: {
      ...progress.skills
    },
    bonuses: {
      miningMultiplier: roundTo(bonuses.miningMultiplier, 3),
      engineMultiplier: roundTo(bonuses.engineMultiplier, 3),
      fuelEfficiencyMultiplier: roundTo(bonuses.fuelEfficiencyMultiplier, 3),
      fuelCapacityMultiplier: roundTo(bonuses.fuelCapacityMultiplier, 3),
      fuelRegenMultiplier: roundTo(bonuses.fuelRegenMultiplier, 3),
      hullMultiplier: roundTo(bonuses.hullMultiplier, 3),
      shieldMultiplier: roundTo(bonuses.shieldMultiplier, 3)
    },
    distanceTravelled: roundTo(progress.distanceTravelled, 2),
    totalMined: roundTo(progress.totalMined, 2)
  };
}

function addShipXp(characterId, amount) {
  const progress = getShipProgressMutable(characterId);
  if (!progress) {
    return null;
  }

  const xpGain = Math.max(0, Number(amount || 0));
  if (xpGain <= 0) {
    return getShipProgressSummary(characterId);
  }

  progress.xp += xpGain;

  while (progress.xp >= getNextShipLevelXp(progress.level)) {
    progress.xp -= getNextShipLevelXp(progress.level);
    progress.level += 1;
    progress.skillPoints += 1;
  }

  return getShipProgressSummary(characterId);
}

function recordDistanceTravel(characterId, distance) {
  const progress = getShipProgressMutable(characterId);
  if (!progress) {
    return;
  }

  const amount = Math.max(0, Number(distance || 0));
  if (amount <= 0.0001) {
    return;
  }

  progress.distanceTravelled += amount;
  addShipXp(characterId, amount * 0.55);
}

function recordMining(characterId, amount) {
  const progress = getShipProgressMutable(characterId);
  if (!progress) {
    return;
  }

  const mined = Math.max(0, Number(amount || 0));
  if (mined <= 0) {
    return;
  }

  progress.totalMined += mined;
  addShipXp(characterId, mined * 1.9);
}

function upgradeShipSkill(characterId, skillKey) {
  const normalized = String(skillKey || '').trim().toLowerCase();
  if (!SHIP_SKILLS.includes(normalized)) {
    throw new Error('Invalid ship skill key.');
  }

  const progress = getShipProgressMutable(characterId);
  if (!progress) {
    throw new Error('Character ship progression not found.');
  }

  if (progress.skillPoints <= 0) {
    throw new Error('No unspent ship skill points.');
  }

  if (progress.skills[normalized] >= MAX_SHIP_SKILL_LEVEL) {
    throw new Error('Selected ship skill is already maxed.');
  }

  progress.skillPoints -= 1;
  progress.skills[normalized] += 1;
  syncNavigationFuel(characterId);

  // When upgrading hull or shield skills, ensure current HP does not exceed new max
  if (normalized === 'hull' || normalized === 'shield') {
    const activeShip = getActiveShipMutable(characterId);
    if (activeShip) {
      const effective = getEffectiveDefenseStats(characterId);
      if (effective) {
        // Allow current HP to stay (it may now be below the new max, which is fine)
        // Clamp to not exceed new max
        activeShip.instance.hull = Math.min(activeShip.instance.hull, effective.hullMax);
        activeShip.instance.shield = Math.min(activeShip.instance.shield, effective.shieldMax);
      }
    }
  }

  return getShipProgressSummary(characterId);
}

function setLocationNode(characterId, nodeCode) {
  const character = getCharacter(characterId);
  if (!character) {
    return;
  }

  character.locationNode = nodeCode || null;
}

function appendAction(characterId, action) {
  const runtime = getRuntime(characterId);
  if (!runtime) {
    return;
  }

  runtime.lastActions.push({ ...action, at: Date.now() });
  runtime.lastActions = runtime.lastActions.slice(-30);
}

function setPilotVector(characterId, x, y, z = 0) {
  const nav = getNavigation(characterId);
  if (!nav) {
    throw new Error('Character navigation not found.');
  }

  if (![x, y, z].every(Number.isFinite)) throw new Error('Invalid thrust vector.');
  const scale = Math.max(1, Math.hypot(x, y, z));
  nav.thrustX = x / scale;
  nav.thrustY = y / scale;
  nav.thrustZ = z / scale;

  if (Math.hypot(x, y, z) > 0.01) {
    nav.autopilotNodeCode = null;
    nav.docked = false;
    nav.dockedNodeType = null;
  }

  nav.lastUpdatedAt = Date.now();
}

function stopPilotVector(characterId) {
  const nav = getNavigation(characterId);
  if (!nav) {
    throw new Error('Character navigation not found.');
  }

  nav.thrustX = 0;
  nav.thrustY = 0;
  nav.thrustZ = 0;
  nav.lastUpdatedAt = Date.now();
}

function setAutopilotNode(characterId, nodeCode) {
  const nav = getNavigation(characterId);
  if (!nav) {
    throw new Error('Character navigation not found.');
  }

  stopPilotVector(characterId);
  nav.autopilotNodeCode = nodeCode;
  nav.docked = false;
  nav.dockedNodeType = null;
  nav.lastUpdatedAt = Date.now();
}

function moveCharacter(characterId, nodeCode) {
  const character = getCharacter(characterId);
  const runtime = getRuntime(characterId);
  if (!character || !runtime) {
    throw new Error('Character not found.');
  }

  runtime.moveCooldownUntil = Date.now() + 250;
  setAutopilotNode(characterId, nodeCode);
  appendAction(characterId, { action: 'autopilot', nodeCode });
}

function refitShip(characterId, { shipCode, paint }) {
  const character = getCharacter(characterId);
  const runtime = getRuntime(characterId);
  if (!character || !runtime) throw new Error('Pilot unavailable.');
  if (paint !== undefined && !/^#[a-f0-9]{6}$/i.test(String(paint))) throw new Error('Invalid paint.');
  if (shipCode) {
    const next = getShipDefinition(shipCode);
    const ship = getActiveShip(character).instance;
    if (!next || next.code === ship.shipCode) throw new Error('Choose another hull.');
    if (isRespawning(characterId) || !runtime.navigation.docked || runtime.navigation.dockedNodeType !== 'station') {
      throw new Error('Dock at a station to change hulls.');
    }
    if (runtime.cargoUsed > next.cargoCapacity || runtime.crew > next.crewCapacity ||
        getEquippedModules(characterId).length > next.moduleSlots) {
      throw new Error('Unload excess cargo, crew or modules before refitting.');
    }
    if (character.coin < next.price) throw new Error('Insufficient coin.');
    character.coin -= next.price;
    ship.shipCode = next.code;
    restoreActiveShip(characterId, { full: true });
  }
  if (paint !== undefined) character.paint = String(paint);
}

function getShipDefinition(shipCode) {
  return ships.find((ship) => ship.code === shipCode) || null;
}

function getActiveShip(character) {
  const instance = character.ships.find((ship) => ship.isActive) || character.ships[0] || null;
  if (!instance) {
    return null;
  }

  const definition = getShipDefinition(instance.shipCode);
  if (!definition) {
    return null;
  }

  return {
    instance,
    definition
  };
}

function getActiveShipMutable(characterId) {
  const character = getCharacter(characterId);
  if (!character) {
    return null;
  }
  const instance = character.ships.find((ship) => ship.isActive) || character.ships[0] || null;
  if (!instance) {
    return null;
  }
  const definition = getShipDefinition(instance.shipCode);
  if (!definition) {
    return null;
  }
  return { character, instance, definition };
}

function getEffectiveDefenseStats(characterId) {
  const activeShip = getActiveShipMutable(characterId);
  if (!activeShip) {
    return null;
  }

  const bonuses = getShipBonuses(characterId);
  const runtime = getRuntime(characterId);
  const equippedModules = runtime?.modules || [];

  // Module bonuses accumulate
  let moduleHullBonus = 0;
  let moduleShieldBonus = 0;
  for (const modCode of equippedModules) {
    const mod = moduleByCode.get(modCode);
    if (!mod) continue;
    if (mod.effect === 'hullBonus') moduleHullBonus += mod.effectValue;
    if (mod.effect === 'shieldBonus') moduleShieldBonus += mod.effectValue;
  }

  const baseHull = activeShip.definition.hull;
  const baseShield = activeShip.definition.shield;

  return {
    hullMax: Math.round(baseHull * bonuses.hullMultiplier * (1 + moduleHullBonus)),
    shieldMax: Math.round(baseShield * bonuses.shieldMultiplier * (1 + moduleShieldBonus)),
    baseHull,
    baseShield
  };
}

function getShipDurability(characterId) {
  const activeShip = getActiveShipMutable(characterId);
  if (!activeShip) {
    return null;
  }

  const effective = getEffectiveDefenseStats(characterId);
  if (!effective) {
    return null;
  }

  return {
    hull: Math.max(0, Math.min(Number(activeShip.instance.hull || 0), effective.hullMax)),
    hullMax: effective.hullMax,
    shield: Math.max(0, Math.min(Number(activeShip.instance.shield || 0), effective.shieldMax)),
    shieldMax: effective.shieldMax
  };
}

function applyShipDamage(characterId, rawAmount) {
  const activeShip = getActiveShipMutable(characterId);
  if (!activeShip) {
    return null;
  }

  const runtime = getRuntime(characterId);

  let amount = Math.max(0, Number(rawAmount || 0));
  if (amount <= 0) {
    return {
      destroyed: false,
      ...getShipDurability(characterId)
    };
  }

  // Record damage timestamp for out-of-combat regen tracking
  if (runtime) {
    runtime.lastDamageTakenAt = Date.now();
  }

  const ship = activeShip.instance;
  const shieldBefore = Math.max(0, Number(ship.shield || 0));
  const hullBefore = Math.max(0, Number(ship.hull || 0));

  // Shield-first damage model: shields absorb damage before hull
  if (ship.shield > 0) {
    const absorbed = Math.min(ship.shield, amount);
    ship.shield -= absorbed;
    amount -= absorbed;
  }

  // Remaining damage hits hull
  if (amount > 0) {
    ship.hull = Math.max(0, ship.hull - amount);
  }

  let destroyed = false;
  if (ship.hull <= 0) {
    destroyed = true;
    const effective = getEffectiveDefenseStats(characterId);
    const effectiveHullMax = effective ? effective.hullMax : activeShip.definition.hull;
    ship.hull = Math.max(1, Math.round(effectiveHullMax * 0.25));
    ship.shield = 0;
  }

  return {
    destroyed,
    damageApplied: Math.max(0, shieldBefore - ship.shield) + Math.max(0, hullBefore - ship.hull),
    ...getShipDurability(characterId)
  };
}

function restoreActiveShip(characterId, { full = false } = {}) {
  const activeShip = getActiveShipMutable(characterId);
  if (!activeShip) {
    return null;
  }

  const effective = getEffectiveDefenseStats(characterId);
  const hullMax = effective ? effective.hullMax : activeShip.definition.hull;
  const shieldMax = effective ? effective.shieldMax : activeShip.definition.shield;

  const ship = activeShip.instance;
  if (full) {
    ship.hull = hullMax;
    ship.shield = shieldMax;
  } else {
    ship.hull = clamp(ship.hull + Math.max(1, Math.round(hullMax * 0.08)), 0, hullMax);
    ship.shield = clamp(ship.shield + Math.max(1, Math.round(shieldMax * 0.12)), 0, shieldMax);
  }

  return getShipDurability(characterId);
}

function getCargoLimit(character) {
  const activeShip = getActiveShip(character);
  if (!activeShip) {
    return 0;
  }

  return activeShip.definition.cargoCapacity;
}

function addResource(characterId, resourceCode, amount) {
  const character = getCharacter(characterId);
  const runtime = getRuntime(characterId);
  if (!character || !runtime) {
    throw new Error('Character not found.');
  }

  if (!resourceCode || amount <= 0) {
    throw new Error('Invalid resource payload.');
  }

  const cargoLimit = getCargoLimit(character);
  if (runtime.cargoUsed + amount > cargoLimit) {
    return { accepted: 0, cargoLimit, cargoUsed: runtime.cargoUsed };
  }

  runtime.inventory[resourceCode] = (runtime.inventory[resourceCode] || 0) + amount;
  runtime.cargoUsed += amount;

  return { accepted: amount, cargoLimit, cargoUsed: runtime.cargoUsed };
}

function removeResource(characterId, resourceCode, amount) {
  const runtime = getRuntime(characterId);
  if (!runtime) {
    throw new Error('Character not found.');
  }

  const current = runtime.inventory[resourceCode] || 0;
  if (amount <= 0 || current < amount) {
    return false;
  }

  runtime.inventory[resourceCode] = current - amount;
  if (runtime.inventory[resourceCode] <= 0) {
    delete runtime.inventory[resourceCode];
  }

  runtime.cargoUsed = Math.max(0, runtime.cargoUsed - amount);
  return true;
}

function addCoin(characterId, amount) {
  const character = getCharacter(characterId);
  if (!character) {
    throw new Error('Character not found.');
  }

  character.coin += amount;
  return character.coin;
}

function addXp(characterId, amount) {
  const character = getCharacter(characterId);
  if (!character) {
    throw new Error('Character not found.');
  }

  if (character.level >= LEVEL_CAP) {
    character.level = LEVEL_CAP;
    character.xp = 0;
    return { level: character.level, xp: character.xp, nextLevelXp: null, levelCap: LEVEL_CAP };
  }

  character.xp += Math.max(0, Number(amount || 0));
  while (character.level < LEVEL_CAP) {
    const threshold = getLevelThreshold(character.level);
    if (character.xp < threshold) {
      break;
    }
    character.xp -= threshold;
    character.level += 1;
  }

  if (character.level >= LEVEL_CAP) {
    character.level = LEVEL_CAP;
    character.xp = 0;
    return { level: character.level, xp: character.xp, nextLevelXp: null, levelCap: LEVEL_CAP };
  }

  return {
    level: character.level,
    xp: character.xp,
    nextLevelXp: getLevelThreshold(character.level),
    levelCap: LEVEL_CAP
  };
}

function summarizeCharacter(characterId) {
  const character = getCharacter(characterId);
  const runtime = getRuntime(characterId);
  if (!character || !runtime) {
    return null;
  }

  const activeShip = getActiveShip(character);
  const nav = syncNavigationFuel(characterId);
  const speed = nav ? Math.hypot(nav.vx, nav.vy, nav.vz) : 0;
  const shipProgress = getShipProgressSummary(characterId);
  const combatState = getCombatState(characterId);
  const inventoryEntries = Object.entries(runtime.inventory || {})
    .map(([resourceCode, amount]) => ({ resourceCode, amount: Number(amount || 0) }))
    .filter((entry) => entry.amount > 0)
    .sort((a, b) => a.resourceCode.localeCompare(b.resourceCode));

  return {
    characterId: character.characterId,
    name: character.name,
    faction: character.faction,
    level: character.level,
    xp: character.xp,
    nextLevelXp: character.level >= LEVEL_CAP ? null : getLevelThreshold(character.level),
    levelCap: LEVEL_CAP,
    coin: character.coin,
    sectorCode: character.sectorCode || worldData.defaultSectorCode || worldData.sectors?.[0]?.code || 'SOL-1',
    locationNode: character.locationNode,
    mineCooldownUntil: runtime.mineCooldownUntil || 0,
    position: nav
      ? {
          x: roundTo(nav.x, 2),
          y: roundTo(nav.y, 2),
          z: roundTo(nav.z, 2)
        }
      : null,
    velocity: nav
      ? {
          x: roundTo(nav.vx, 3),
          y: roundTo(nav.vy, 3),
          z: roundTo(nav.vz, 3),
          speed: roundTo(speed, 3)
        }
      : null,
    navigation: nav
      ? {
          thrustX: roundTo(nav.thrustX, 3),
          thrustY: roundTo(nav.thrustY, 3),
          thrustZ: roundTo(nav.thrustZ, 3),
          warpUntil: runtime.warpUntil || 0,
          autopilotNodeCode: nav.autopilotNodeCode,
          docked: nav.docked,
          dockedNodeType: nav.dockedNodeType || null,
          fuel: roundTo(nav.fuel, 3),
          fuelMax: roundTo(nav.fuelMax, 3)
        }
      : null,
    shipProgress,
    clanId: character.clanId || null,
    paint: character.paint || null,
    onboarding: runtime.onboarding || null,
    totalQuestsCompleted: runtime.totalQuestsCompleted || 0,
    scanUntil: runtime.scanUntil || 0,
    safety: runtime.safety || null,
    crew: getCrewState(characterId),
    cargoUsed: runtime.cargoUsed,
    cargoLimit: getCargoLimit(character),
    inventory: runtime.inventory,
    inventoryEntries,
    combat: combatState,
    activeShip: activeShip
      ? (() => {
          const durability = getShipDurability(characterId);
          return {
            shipCode: activeShip.definition.code,
            displayName: activeShip.definition.displayName,
            class: activeShip.definition.class,
            miningRate: activeShip.definition.miningRate,
            cargoCapacity: activeShip.definition.cargoCapacity,
            warpSpeed: activeShip.definition.warpSpeed,
            moduleSlots: activeShip.definition.moduleSlots,
            hull: durability ? durability.hull : activeShip.instance.hull,
            hullMax: durability ? durability.hullMax : activeShip.definition.hull,
            shield: durability ? durability.shield : activeShip.instance.shield,
            shieldMax: durability ? durability.shieldMax : activeShip.definition.shield
          };
        })()
      : null,
    modules: getEquippedModules(characterId),
    escort: getEscortNpc(characterId),
    activeQuestIds: character.activeQuestIds,
    deaths: runtime.deaths || 0,
    isRespawning: isRespawning(characterId),
    respawnRemainingMs: getRespawnRemainingMs(characterId)
  };
}

function summarizeCharacterRealtime(characterId) {
  const character = getCharacter(characterId);
  if (!character) {
    return null;
  }

  const runtime = getRuntime(characterId);
  const nav = syncNavigationFuel(characterId);
  const speed = nav ? Math.hypot(nav.vx, nav.vy, nav.vz) : 0;

  // Drain pending actions so they're delivered exactly once per tick
  const recentActions = runtime ? runtime.lastActions.splice(0) : [];

  return {
    characterId: character.characterId,
    sectorCode: character.sectorCode || worldData.defaultSectorCode || worldData.sectors?.[0]?.code || 'SOL-1',
    locationNode: character.locationNode,
    // Delta comparisons need a value snapshot, not a reference to mutable counters.
    onboarding: runtime.onboarding ? {
      ...runtime.onboarding,
      sectorsVisited: [...(runtime.onboarding.sectorsVisited || [])],
      practice: runtime.onboarding.practice ? { ...runtime.onboarding.practice } : null
    } : null,
    cargoUsed: runtime.cargoUsed,
    mineCooldownUntil: runtime.mineCooldownUntil || 0,
    level: character.level,
    levelCap: LEVEL_CAP,
    position: nav
      ? {
          x: roundTo(nav.x, 2),
          y: roundTo(nav.y, 2),
          z: roundTo(nav.z, 2)
        }
      : null,
    velocity: nav
      ? {
          x: roundTo(nav.vx, 3),
          y: roundTo(nav.vy, 3),
          z: roundTo(nav.vz, 3),
          speed: roundTo(speed, 3)
        }
      : null,
    navigation: nav
      ? {
          thrustX: roundTo(nav.thrustX, 3),
          thrustY: roundTo(nav.thrustY, 3),
          thrustZ: roundTo(nav.thrustZ, 3),
          warpUntil: runtime.warpUntil || 0,
          autopilotNodeCode: nav.autopilotNodeCode,
          docked: nav.docked,
          dockedNodeType: nav.dockedNodeType || null,
          fuel: roundTo(nav.fuel, 3),
          fuelMax: roundTo(nav.fuelMax, 3)
        }
      : null,
    coin: character.coin,
    xp: character.xp,
    shipProgress: getShipProgressSummary(characterId),
    combat: getCombatState(characterId),
    shipDurability: getShipDurability(characterId),
    isRespawning: isRespawning(characterId),
    respawnRemainingMs: getRespawnRemainingMs(characterId),
    recentActions: recentActions.length ? recentActions : undefined
  };
}

function isRespawning(characterId) {
  const runtime = getRuntime(characterId);
  if (!runtime) return false;
  if (!runtime.isRespawning) return false;
  if (Date.now() >= runtime.respawnUntil) {
    runtime.isRespawning = false;
    return false;
  }
  return true;
}

function getRespawnRemainingMs(characterId) {
  const runtime = getRuntime(characterId);
  if (!runtime || !runtime.isRespawning) return 0;
  const remaining = Math.max(0, runtime.respawnUntil - Date.now());
  if (remaining <= 0) {
    runtime.isRespawning = false;
    return 0;
  }
  return remaining;
}

function clearCargoAndCrew(characterId) {
  const runtime = getRuntime(characterId);
  if (!runtime) return;
  runtime.inventory = {};
  runtime.cargoUsed = 0;
  runtime.crew = 0;
}

function applyDeathPenalty(characterId) {
  const character = getCharacter(characterId);
  const runtime = getRuntime(characterId);
  if (!character || !runtime) return null;

  const coinBefore = character.coin;
  const coinLost = Math.floor(coinBefore * 0.15);
  character.coin = Math.max(0, coinBefore - coinLost);

  const cargoLost = { ...runtime.inventory };
  const crewLost = runtime.crew || 0;
  clearCargoAndCrew(characterId);

  runtime.deaths = (runtime.deaths || 0) + 1;
  runtime.lastDeathTime = Date.now();
  runtime.isRespawning = true;
  runtime.respawnUntil = Date.now() + 10000;

  return {
    coinBefore,
    coinLost,
    coinAfter: character.coin,
    cargoLost,
    crewLost,
    deaths: runtime.deaths,
    respawnUntil: runtime.respawnUntil
  };
}

function getCrewCapacity(characterId) {
  const character = getCharacter(characterId);
  if (!character) return 0;
  const activeShip = getActiveShip(character);
  if (!activeShip) return 0;
  return activeShip.definition.crewCapacity || 0;
}

function getCrewState(characterId) {
  const runtime = getRuntime(characterId);
  if (!runtime) return null;
  return {
    current: runtime.crew || 0,
    capacity: getCrewCapacity(characterId)
  };
}

function addCrew(characterId, amount) {
  const runtime = getRuntime(characterId);
  if (!runtime) throw new Error('Character runtime not found.');
  const capacity = getCrewCapacity(characterId);
  const toAdd = Math.max(0, Math.floor(amount));
  if ((runtime.crew || 0) + toAdd > capacity) {
    throw new Error('Not enough crew capacity.');
  }
  runtime.crew = (runtime.crew || 0) + toAdd;
  return runtime.crew;
}

function removeCrew(characterId, amount) {
  const runtime = getRuntime(characterId);
  if (!runtime) throw new Error('Character runtime not found.');
  const toRemove = Math.max(0, Math.floor(amount));
  if ((runtime.crew || 0) < toRemove) {
    throw new Error('Not enough crew on board.');
  }
  runtime.crew -= toRemove;
  return runtime.crew;
}

// --- Module management ---

function getModuleCatalog() {
  return modules.map((mod) => ({ ...mod }));
}

function getModuleDefinition(moduleCode) {
  const code = String(moduleCode || '').trim().toUpperCase();
  return moduleByCode.get(code) || null;
}

function getEquippedModules(characterId) {
  const runtime = getRuntime(characterId);
  if (!runtime) return [];
  if (!Array.isArray(runtime.modules)) {
    runtime.modules = [];
  }
  return runtime.modules.map((code) => {
    const def = moduleByCode.get(code);
    return def ? { ...def } : { code, displayName: code, description: 'Unknown module' };
  });
}

function getModuleSlotCapacity(characterId) {
  const character = getCharacter(characterId);
  if (!character) return 0;
  const activeShip = getActiveShip(character);
  if (!activeShip) return 0;
  return activeShip.definition.moduleSlots || 0;
}

function buyModule(characterId, moduleCode) {
  const character = getCharacter(characterId);
  const runtime = getRuntime(characterId);
  if (!character || !runtime) {
    throw new Error('Character not found.');
  }

  const mod = getModuleDefinition(moduleCode);
  if (!mod) {
    throw new Error('Unknown module code.');
  }

  if (!Array.isArray(runtime.modules)) {
    runtime.modules = [];
  }

  const slotCapacity = getModuleSlotCapacity(characterId);
  const slotsUsed = runtime.modules.reduce((sum, code) => {
    const m = moduleByCode.get(code);
    return sum + (m ? m.slots : 1);
  }, 0);

  if (slotsUsed + mod.slots > slotCapacity) {
    throw new Error(`No available module slots. Ship has ${slotCapacity} slot(s), ${slotsUsed} in use.`);
  }

  if (character.coin < mod.price) {
    throw new Error(`Not enough credits. Module costs ${mod.price}, you have ${character.coin}.`);
  }

  character.coin -= mod.price;
  runtime.modules.push(mod.code);

  return {
    module: { ...mod },
    modules: getEquippedModules(characterId),
    slotsUsed: slotsUsed + mod.slots,
    slotCapacity,
    coin: character.coin
  };
}

function removeModule(characterId, moduleCode) {
  const runtime = getRuntime(characterId);
  if (!runtime) {
    throw new Error('Character not found.');
  }

  const code = String(moduleCode || '').trim().toUpperCase();
  if (!Array.isArray(runtime.modules)) {
    runtime.modules = [];
  }

  const index = runtime.modules.indexOf(code);
  if (index === -1) {
    throw new Error('Module not equipped.');
  }

  runtime.modules.splice(index, 1);

  const slotCapacity = getModuleSlotCapacity(characterId);
  const slotsUsed = runtime.modules.reduce((sum, c) => {
    const m = moduleByCode.get(c);
    return sum + (m ? m.slots : 1);
  }, 0);

  return {
    removedModule: code,
    modules: getEquippedModules(characterId),
    slotsUsed,
    slotCapacity
  };
}

// --- Out-of-combat passive regen from modules ---

function isOutOfCombat(characterId) {
  const runtime = getRuntime(characterId);
  if (!runtime) return false;
  const lastDamage = Number(runtime.lastDamageTakenAt || 0);
  return (Date.now() - lastDamage) >= OUT_OF_COMBAT_THRESHOLD_MS;
}

function applyModulePassiveRegen(characterId) {
  const runtime = getRuntime(characterId);
  if (!runtime) return;
  if (!isOutOfCombat(characterId)) return;

  const activeShip = getActiveShipMutable(characterId);
  if (!activeShip) return;

  const equippedModules = runtime.modules || [];
  if (equippedModules.length === 0) return;

  const effective = getEffectiveDefenseStats(characterId);
  if (!effective) return;

  const ship = activeShip.instance;
  for (const modCode of equippedModules) {
    const mod = moduleByCode.get(modCode);
    if (!mod) continue;
    if (mod.effect === 'hullRegen') {
      ship.hull = Math.min(effective.hullMax, ship.hull + mod.effectValue);
    }
    if (mod.effect === 'shieldRegen') {
      ship.shield = Math.min(effective.shieldMax, ship.shield + mod.effectValue);
    }
  }
}

// --- Escort NPC for ESCORT quests ---

function getEscortNpc(characterId) {
  const runtime = getRuntime(characterId);
  if (!runtime) return null;
  return runtime.escort || null;
}

function spawnEscortNpc(characterId, { hp = 80, destination = null } = {}) {
  const runtime = getRuntime(characterId);
  const nav = getNavigation(characterId);
  if (!runtime || !nav) {
    throw new Error('Character runtime not found.');
  }

  runtime.escort = {
    hp,
    maxHp: hp,
    x: nav.x,
    y: nav.y,
    z: nav.z,
    destination,
    alive: true
  };

  return runtime.escort;
}

function damageEscortNpc(characterId, amount) {
  const runtime = getRuntime(characterId);
  if (!runtime || !runtime.escort || !runtime.escort.alive) return null;

  runtime.escort.hp = Math.max(0, runtime.escort.hp - Math.max(0, amount));
  if (runtime.escort.hp <= 0) {
    runtime.escort.alive = false;
  }

  return runtime.escort;
}

function updateEscortPosition(characterId) {
  const runtime = getRuntime(characterId);
  const nav = getNavigation(characterId);
  if (!runtime || !runtime.escort || !runtime.escort.alive || !nav) return;

  // Escort NPC follows the player with a slight lag
  const dx = nav.x - runtime.escort.x;
  const dy = nav.y - runtime.escort.y;
  const dz = nav.z - (runtime.escort.z ??= 0);
  const dist = Math.hypot(dx, dy, dz);

  if (dist > 2) {
    const followSpeed = 0.7;
    runtime.escort.z += dz * followSpeed;
    runtime.escort.x += (dx / dist) * Math.min(dist * followSpeed, dist);
    runtime.escort.y += (dy / dist) * Math.min(dist * followSpeed, dist);
  }
}

function clearEscort(characterId) {
  const runtime = getRuntime(characterId);
  if (!runtime) return;
  runtime.escort = null;
}

module.exports = {
  allowedFactions,
  SHIP_SKILLS,
  MAX_SHIP_SKILL_LEVEL,
  LEVEL_CAP,
  getLevelThreshold,
  getCharactersForAccount,
  getCharacter,
  getCharacterForAccount,
  createCharacter,
  getRuntime,
  getNavigation,
  getAllCharacterIds,
  setSector,
  getShipProgress,
  getShipProgressSummary,
  getShipBonuses,
  syncNavigationFuel,
  spendFuel,
  regenerateFuel,
  getFuelState,
  addShipXp,
  recordDistanceTravel,
  recordMining,
  upgradeShipSkill,
  getWeaponCatalog,
  getWeaponDefinition,
  getCombatState,
  setSelectedWeapon,
  getWeaponCooldownRemaining,
  setWeaponCooldown,
  recordWeaponShot,
  setLocationNode,
  appendAction,
  setPilotVector,
  stopPilotVector,
  setAutopilotNode,
  getActiveShip,
  refitShip,
  getShipDurability,
  applyShipDamage,
  restoreActiveShip,
  getCargoLimit,
  addResource,
  removeResource,
  addCoin,
  addXp,
  moveCharacter,
  getCrewCapacity,
  getCrewState,
  addCrew,
  removeCrew,
  isRespawning,
  getRespawnRemainingMs,
  clearCargoAndCrew,
  applyDeathPenalty,
  getModuleCatalog,
  getModuleDefinition,
  getEquippedModules,
  getModuleSlotCapacity,
  buyModule,
  removeModule,
  isOutOfCombat,
  applyModulePassiveRegen,
  getEffectiveDefenseStats,
  getEscortNpc,
  spawnEscortNpc,
  damageEscortNpc,
  updateEscortPosition,
  clearEscort,
  summarizeCharacter,
  summarizeCharacterRealtime
};
