const { state } = require('./store');
const worldData = require('../data/world');
const weapons = require('../data/weapons');
const playerService = require('./playerService');
const planetService = require('./planetService');
const onboardingService = require('./onboardingService');
const questService = require('./questService');
const achievementService = require('./achievementService');
const eventService = require('./eventService');
const factionService = require('./factionService');

const SECTOR_MIN = 0;
const SECTOR_MAX = 100;
const INTERACTION_RADIUS = 6;
const MINING_RADIUS = 6;
const DOCK_RADIUS = 4.2;
const AUTOPILOT_ARRIVAL_RADIUS = 2.2;
const DRAG_PER_SECOND = 1.65;

const FUEL_BURN_PER_SECOND = 1.35;
const PLANET_REFUEL_PER_SECOND = 7.5;
const OUT_OF_FUEL_THRUST_SCALE = 0.08;
const OUT_OF_FUEL_MIN_ACCELERATION = 1;
const OUT_OF_FUEL_MAX_SPEED = 0.9;
const EDGE_WARP_ENTRY_OFFSET = 1.2;

const HOSTILE_MIN_SPEED = 1.4;
const HOSTILE_MAX_SPEED = 3.4;
const HOSTILE_WANDER_RATE = 0.7;
const HOSTILE_AGGRO_RANGE = 24;
const HOSTILE_ATTACK_RANGE = 9;
const HOSTILE_BASE_DPS = 14;
const SAFE_ZONE_RADIUS = 9;
const PACK_AGGRO_RANGE = 15;
const RESOURCE_REGEN_INTERVAL = 10; // regenerate inactive sectors every N ticks
let resourceRegenTickCounter = 0;

const DEFAULT_SECTOR_CODE = worldData.defaultSectorCode || worldData.sectors?.[0]?.code || 'SOL-1';

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizeSectorCode(value) {
  return String(value || '').trim().toUpperCase();
}

function cloneNodeResources(resources) {
  return Object.fromEntries(
    Object.entries(resources || {}).map(([resourceCode, value]) => [
      resourceCode,
      {
        current: Number(value.current || 0),
        max: Number(value.max || 0),
        regenPerTick: Number(value.regenPerTick || 0)
      }
    ])
  );
}

function pickHostileWeapon(aggression, dangerLevel) {
  // Higher aggression and danger level → heavier weapons
  if (dangerLevel >= 7 || aggression >= 0.75) return weapons[2]; // RAIL_DRIVER
  if (dangerLevel >= 4 || aggression >= 0.45) return weapons[1]; // PULSE_CANNON
  return weapons[0]; // MINING_LASER
}

function generatePatrolPoints(spawnX, spawnY, dangerLevel) {
  // Generate 2-3 patrol waypoints within a radius around the spawn point
  const pointCount = 2 + (dangerLevel >= 3 ? 1 : 0);
  const patrolRadius = 15 + dangerLevel * 3;
  const points = [];
  for (let i = 0; i < pointCount; i++) {
    const angle = (i / pointCount) * Math.PI * 2 + (spawnX * 0.1 + spawnY * 0.07);
    const dist = patrolRadius * (0.5 + (((spawnX * 7 + spawnY * 11 + i * 13) % 10) / 10) * 0.5);
    points.push({
      x: clamp(spawnX + Math.cos(angle) * dist, SECTOR_MIN + 5, SECTOR_MAX - 5),
      y: clamp(spawnY + Math.sin(angle) * dist, SECTOR_MIN + 5, SECTOR_MAX - 5)
    });
  }
  return points;
}

function createHostileRuntime(hostile, dangerLevel = 1) {
  const speed = HOSTILE_MIN_SPEED + Math.random() * (HOSTILE_MAX_SPEED - HOSTILE_MIN_SPEED);
  const heading = Math.random() * Math.PI * 2;
  const maxHp = Math.max(30, Number(hostile.hp || hostile.maxHp || 100));
  const aggression = clamp(Number(hostile.aggression || 0.5), 0, 1);
  const weapon = pickHostileWeapon(aggression, dangerLevel);
  // Effective attack range: scales with weapon, but capped so hostiles don't snipe from map edge
  const attackRange = clamp(Math.round(weapon.range * 0.42), 8, 18);
  const spawnX = Number(hostile.x || 50);
  const spawnY = Number(hostile.y || 50);

  // Danger scaling: stronger hostiles with better loot in higher danger sectors
  const dangerHpMultiplier = 1 + (dangerLevel - 1) * 0.15;
  const scaledMaxHp = Math.round(maxHp * dangerHpMultiplier);

  // Generate patrol waypoints for this hostile
  const patrolPoints = generatePatrolPoints(spawnX, spawnY, dangerLevel);

  return {
    code: String(hostile.code),
    name: String(hostile.name || hostile.code),
    hostileType: hostile.hostileType || 'pirate_fighter',
    faction: hostile.faction || null,
    spawnX,
    spawnY,
    x: spawnX,
    y: spawnY,
    vx: Math.cos(heading) * speed,
    vy: Math.sin(heading) * speed,
    aggression,
    maxHp: scaledMaxHp,
    hp: scaledMaxHp,
    respawnSeconds: Math.max(3, Number(hostile.respawnSeconds || 12)),
    alive: true,
    respawnAt: 0,
    attackCooldownUntil: 0,
    weapon,
    attackRange,
    // Patrol state
    patrolPoints,
    patrolIndex: 0,
    dangerLevel
  };
}

function normalizeEdgeLinks(edgeLinks) {
  if (!edgeLinks || typeof edgeLinks !== 'object') {
    return {};
  }

  const left = normalizeSectorCode(edgeLinks.left);
  const right = normalizeSectorCode(edgeLinks.right);
  const top = normalizeSectorCode(edgeLinks.top || edgeLinks.up);
  const bottom = normalizeSectorCode(edgeLinks.bottom || edgeLinks.down);

  return {
    ...(left ? { left } : {}),
    ...(right ? { right } : {}),
    ...(top ? { top } : {}),
    ...(bottom ? { bottom } : {})
  };
}

function createSectorRuntime(sector) {
  const nodes = (sector.nodes || []).map((node) => ({
    code: String(node.code),
    name: String(node.name || node.code),
    type: String(node.type || 'station'),
    x: Number(node.x || 50),
    y: Number(node.y || 50),
    z: node.z ?? 0,
    jumpLinks: Array.isArray(node.jumpLinks)
      ? node.jumpLinks.map((jump) => ({
          toSectorCode: normalizeSectorCode(jump.toSectorCode),
          toNodeCode: String(jump.toNodeCode || ''),
          fuelCost: Math.max(0, Number(jump.fuelCost || 0))
        }))
      : [],
    resources: cloneNodeResources(node.resources)
  }));

  const dangerLevel = Math.max(1, Number(sector.dangerLevel || 1));
  const hostiles = (sector.hostiles || []).map((h) => createHostileRuntime(h, dangerLevel));
  return {
    code: normalizeSectorCode(sector.code),
    name: String(sector.name || sector.code),
    description: String(sector.description || ''),
    dangerLevel,
    pvpEnabled: Boolean(sector.pvpEnabled),
    edgeLinks: normalizeEdgeLinks(sector.edgeLinks),
    nodes,
    nodeIndex: new Map(nodes.map((node) => [node.code, node])),
    hostiles,
    hostileIndex: new Map(hostiles.map((hostile) => [hostile.code, hostile])),
    pendingEvents: []
  };
}

const sectorRuntimeIndex = new Map();
for (const sector of worldData.sectors || []) {
  const runtime = createSectorRuntime(sector);
  sectorRuntimeIndex.set(runtime.code, runtime);
}

// Performance: cached mapping of sector codes to active player lists
// Rebuilt once per tick to avoid redundant iteration during hostile simulation
let sectorPlayerCache = new Map();
let sectorPlayerCacheTickId = -1;
let currentTickId = 0;

function rebuildSectorPlayerCache(ids = playerService.getAllCharacterIds()) {
  if (sectorPlayerCacheTickId === currentTickId) {
    return sectorPlayerCache;
  }
  sectorPlayerCache = new Map();
  for (const characterId of ids) {
    const character = playerService.getCharacter(characterId);
    const nav = playerService.getNavigation(characterId);
    if (!character || !nav) {
      continue;
    }
    const sc = normalizeSectorCode(character.sectorCode);
    let list = sectorPlayerCache.get(sc);
    if (!list) {
      list = [];
      sectorPlayerCache.set(sc, list);
    }
    list.push({
      characterId,
      character,
      nav,
      safe: isCharacterSafeFromHostiles(characterId)
    });
  }
  sectorPlayerCacheTickId = currentTickId;
  return sectorPlayerCache;
}

function invalidateSectorPlayerCache() {
  sectorPlayerCacheTickId = -1;
}

function getActiveSectorsWithPlayers() {
  const cache = rebuildSectorPlayerCache();
  return cache;
}

function getSectorRuntime(sectorCode) {
  const normalized = normalizeSectorCode(sectorCode);
  if (sectorRuntimeIndex.has(normalized)) {
    return sectorRuntimeIndex.get(normalized);
  }
  return sectorRuntimeIndex.get(DEFAULT_SECTOR_CODE) || sectorRuntimeIndex.values().next().value || null;
}

function getSectorCodeForCharacter(characterId) {
  const character = playerService.getCharacter(characterId);
  return normalizeSectorCode(character?.sectorCode || DEFAULT_SECTOR_CODE);
}

function getSectorForCharacter(characterId) {
  return getSectorRuntime(getSectorCodeForCharacter(characterId));
}

function listSectors() {
  return Array.from(sectorRuntimeIndex.values()).map((sector) => ({
    code: sector.code,
    name: sector.name,
    description: sector.description,
    dangerLevel: sector.dangerLevel,
    pvpEnabled: sector.pvpEnabled,
    nodeCount: sector.nodes.length,
    edgeLinks: sector.edgeLinks
  }));
}

function listNodes(sectorCode = DEFAULT_SECTOR_CODE, { accountId = null } = {}) {
  const sector = getSectorRuntime(sectorCode);
  if (!sector) {
    return [];
  }

  return sector.nodes.map((node) => ({
    ...(function serializeNode() {
      const discovered = node.type !== 'planet' || planetService.hasPlanetIntel(accountId, sector.code, node.code);
      const ownership = node.type === 'planet' ? planetService.getPlanetOwnership(sector.code, node.code) : null;
      const resources = discovered
        ? Object.fromEntries(
            Object.entries(node.resources || {}).map(([resourceCode, value]) => [
              resourceCode,
              {
                current: Math.floor(value.current),
                max: value.max
              }
            ])
          )
        : {};

      const economy = node.type === 'planet' ? planetService.getPlanetEconomy(sector.code, node.code) : null;

      return {
        code: node.code,
        name: node.name,
        type: node.type,
        x: node.x,
        y: node.y,
        z: node.z,
        jumpLinks: node.jumpLinks,
        resources,
        intelLocked: node.type === 'planet' ? !discovered : false,
        ownership: discovered && ownership
          ? {
              ownerCharacterId: ownership.ownerCharacterId,
              colonyLevel: ownership.colonyLevel,
              taxRate: ownership.taxRate
            }
          : null,
        economy: discovered && economy
          ? {
              demand: { ...economy.demand },
              population: economy.population,
              priceList: planetService.getColonyPriceList(sector.code, node.code)
            }
          : null
      };
    })()
  }));
}

function getNode(nodeCode, sectorCode = DEFAULT_SECTOR_CODE) {
  const sector = getSectorRuntime(sectorCode);
  if (!sector) {
    return null;
  }
  return sector.nodeIndex.get(String(nodeCode || '')) || null;
}

function getCharacterNode(characterId, nodeCode) {
  return getNode(nodeCode, getSectorCodeForCharacter(characterId));
}

function getNearestNode(x, y, maxDistance = Number.POSITIVE_INFINITY, sectorCode = DEFAULT_SECTOR_CODE, z = 0) {
  const sector = getSectorRuntime(sectorCode);
  if (!sector) {
    return null;
  }

  let nearestNode = null;
  let nearestDistance = Number.POSITIVE_INFINITY;

  for (const node of sector.nodes) {
    const distance = Math.hypot(node.x - x, node.y - y, (node.z || 0) - z);
    if (distance <= maxDistance && distance < nearestDistance) {
      nearestDistance = distance;
      nearestNode = node;
    }
  }

  if (!nearestNode) {
    return null;
  }

  return {
    node: nearestNode,
    distance: nearestDistance
  };
}

function getNearestHostile(x, y, maxDistance = Number.POSITIVE_INFINITY, sectorCode = DEFAULT_SECTOR_CODE, z = 0) {
  const sector = getSectorRuntime(sectorCode);
  if (!sector) {
    return null;
  }

  let nearestHostile = null;
  let nearestDistance = Number.POSITIVE_INFINITY;

  for (const hostile of sector.hostiles) {
    if (!hostile.alive) {
      continue;
    }
    const distance = Math.hypot(hostile.x - x, hostile.y - y, (hostile.z || 0) - z);
    if (distance <= maxDistance && distance < nearestDistance) {
      nearestDistance = distance;
      nearestHostile = hostile;
    }
  }

  if (!nearestHostile) {
    return null;
  }

  return {
    hostile: nearestHostile,
    distance: nearestDistance
  };
}

function getNearestStationDistance(x, y, sectorCode, z) {
  const sector = getSectorRuntime(sectorCode);
  if (!sector) {
    return Number.POSITIVE_INFINITY;
  }

  let distance = Number.POSITIVE_INFINITY;
  for (const node of sector.nodes) {
    if (node.type !== 'station') {
      continue;
    }
    const d = Math.hypot(node.x - x, node.y - y, (node.z || 0) - z);
    if (d < distance) {
      distance = d;
    }
  }

  return distance;
}

function isCharacterSafeFromHostiles(characterId) {
  const runtime = playerService.getRuntime(characterId);
  const nav = playerService.getNavigation(characterId);
  if (!runtime || !nav) {
    return false;
  }

  const newbieUntil = Number(runtime.safety?.newbieProtectionUntil || 0);
  if (newbieUntil > Date.now()) {
    return true;
  }

  // Safe when docked on a planet you own
  if (nav.docked && nav.dockedNodeType === 'planet') {
    const character = playerService.getCharacter(characterId);
    const sectorCode = getSectorCodeForCharacter(characterId);
    if (character?.locationNode) {
      const ownership = planetService.getPlanetOwnership(sectorCode, character.locationNode);
      if (ownership && ownership.ownerCharacterId === characterId) {
        return true;
      }
    }
  }

  const sectorCode = getSectorCodeForCharacter(characterId);
  const stationDistance = getNearestStationDistance(nav.x, nav.y, sectorCode, nav.z);
  return stationDistance <= SAFE_ZONE_RADIUS;
}

function canCharacterMove(characterId) {
  const runtime = playerService.getRuntime(characterId);
  return runtime && runtime.moveCooldownUntil <= Date.now();
}

function getShipKinematics(characterId) {
  const character = playerService.getCharacter(characterId);
  const activeShip = character ? playerService.getActiveShip(character) : null;
  const warpSpeed = activeShip?.definition?.warpSpeed || 5;
  const bonuses = playerService.getShipBonuses(characterId);

  return {
    acceleration: Math.max(3.8, warpSpeed * 1.35) * bonuses.engineMultiplier,
    maxSpeed: Math.max(1, warpSpeed / 6) * bonuses.engineMultiplier,
    miningMultiplier: bonuses.miningMultiplier,
    fuelEfficiencyMultiplier: bonuses.fuelEfficiencyMultiplier,
    fuelRegenMultiplier: bonuses.fuelRegenMultiplier
  };
}

function updateCharacterNodeAffinity(characterId) {
  const character = playerService.getCharacter(characterId);
  const nav = playerService.getNavigation(characterId);
  if (!character || !nav) {
    return;
  }

  const sectorCode = getSectorCodeForCharacter(characterId);
  const nearest = getNearestNode(nav.x, nav.y, INTERACTION_RADIUS, sectorCode, nav.z);
  const speed = Math.hypot(nav.vx, nav.vy, nav.vz);
  const thrustMagnitude = Math.hypot(nav.thrustX, nav.thrustY, nav.thrustZ);

  if (!nearest) {
    nav.docked = false;
    nav.dockedNodeType = null;
    playerService.setLocationNode(characterId, null);
    return;
  }

  playerService.setLocationNode(characterId, nearest.node.code);

  const canDock = !nav.autopilotNodeCode && nearest.distance <= DOCK_RADIUS && speed < 0.45 && thrustMagnitude < 0.2;
  const becameDocked = canDock && !nav.docked;
  nav.docked = canDock;
  nav.dockedNodeType = canDock ? nearest.node.type : null;

  if (becameDocked) {
    if (nearest.node.type === 'planet') {
      planetService.revealPlanetForAccount(character.accountId, sectorCode, nearest.node.code);
      onboardingService.onDock(characterId, 'planet');
    } else {
      onboardingService.onDock(characterId, nearest.node.type);
    }
    questService.applyScanProgress(characterId, sectorCode, nearest.node.code);
  }
}

function setPilotInput(characterId, x, y, z = 0) {
  if (playerService.isRespawning(characterId)) {
    throw new Error('Ship destroyed. Respawning...');
  }

  const normalizedX = Number(x) || 0;
  const normalizedY = Number(y) || 0;

  playerService.setPilotVector(characterId, normalizedX, normalizedY, z);
  playerService.appendAction(characterId, {
    action: 'pilot_input',
    x: normalizedX,
    y: normalizedY
  });
}

function stopPilotInput(characterId) {
  playerService.stopPilotVector(characterId);
  playerService.getNavigation(characterId).autopilotNodeCode = null;
  playerService.appendAction(characterId, {
    action: 'pilot_stop'
  });
}

function moveCharacterToNode(characterId, nodeCode) {
  if (playerService.isRespawning(characterId)) {
    throw new Error('Ship destroyed. Respawning...');
  }

  const sectorCode = getSectorCodeForCharacter(characterId);
  const node = getNode(nodeCode, sectorCode);
  if (!node) {
    throw new Error('Node not found in current sector.');
  }

  if (!canCharacterMove(characterId)) {
    throw new Error('Autopilot recalibrating.');
  }

  playerService.moveCharacter(characterId, nodeCode);

  const nav = playerService.getNavigation(characterId);
  const kinematics = getShipKinematics(characterId);
  const fuelState = playerService.getFuelState(characterId);
  const cruiseSpeed =
    fuelState && fuelState.fuel <= 0.05
      ? Math.min(kinematics.maxSpeed, OUT_OF_FUEL_MAX_SPEED)
      : kinematics.maxSpeed;
  const etaSeconds = nav
    ? Math.max(0.6, Math.hypot(node.x - nav.x, node.y - nav.y, node.z - nav.z) / Math.max(0.35, cruiseSpeed))
    : 0;

  return {
    node,
    sectorCode,
    etaSeconds: Math.round(etaSeconds * 10) / 10
  };
}

function warpToNode(characterId, nodeCode) {
  const runtime = playerService.getRuntime(characterId);
  const node = getCharacterNode(characterId, nodeCode);
  if (!node || !runtime || playerService.isRespawning(characterId)) throw new Error('Warp unavailable.');
  if (runtime.warpUntil > Date.now()) throw new Error('Warp drive recharging.');
  const nav = playerService.getNavigation(characterId);
  if (Math.hypot(node.x - nav.x, node.y - nav.y, node.z - nav.z) < 6) {
    throw new Error('Already in docking range.');
  }
  if (nav.fuel < 20) throw new Error('Warp requires 20 fuel.');
  playerService.spendFuel(characterId, 20);
  runtime.warpUntil = Date.now() + 12000;
  Object.assign(nav, { x: node.x, y: node.y, z: node.z, vx: 0, vy: 0, vz: 0 });
  dockAtNearestNode(characterId);
}

function jumpSector(characterId, targetSectorCode) {
  if (playerService.isRespawning(characterId)) {
    throw new Error('Ship destroyed. Respawning...');
  }

  const character = playerService.getCharacter(characterId);
  const nav = playerService.getNavigation(characterId);
  if (!character || !nav) {
    throw new Error('Character state unavailable.');
  }

  const sourceSector = getSectorForCharacter(characterId);
  const targetSector = sectorRuntimeIndex.get(normalizeSectorCode(targetSectorCode));
  if (!sourceSector || !targetSector) {
    throw new Error('Target sector not found.');
  }

  if (sourceSector.code === targetSector.code) {
    throw new Error('Already in selected sector.');
  }

  if (!nav.docked) {
    throw new Error('Sector jump requires docking at a relay.');
  }

  const atNode = getNode(character.locationNode, sourceSector.code);
  if (!atNode || atNode.type !== 'relay') {
    throw new Error('You must dock at a relay node to jump sectors.');
  }

  const jumpLink = (atNode.jumpLinks || []).find(
    (jump) => normalizeSectorCode(jump.toSectorCode) === targetSector.code
  );
  if (!jumpLink) {
    throw new Error('This relay has no jump route to that sector.');
  }

  const jumpFuelCost = Math.max(0, Number(jumpLink.fuelCost || 0));
  const fuelState = playerService.getFuelState(characterId);
  if (fuelState && fuelState.fuel < jumpFuelCost) {
    throw new Error('Insufficient fuel for sector jump. Dock on a planet to refuel.');
  }
  const hasFuel = playerService.spendFuel(characterId, jumpFuelCost);
  if (!hasFuel) {
    throw new Error('Insufficient fuel for sector jump. Dock on a planet to refuel.');
  }

  const destinationNode =
    getNode(jumpLink.toNodeCode, targetSector.code) ||
    targetSector.nodes.find((node) => node.type === 'station') ||
    targetSector.nodes.find((node) => node.type === 'relay') ||
    targetSector.nodes[0];

  if (!destinationNode) {
    throw new Error('Target sector has no valid destination node.');
  }

  playerService.setSector(characterId, targetSector.code);
  onboardingService.onSectorEntered(characterId, targetSector.code);
  achievementService.recordSectorVisited(characterId, targetSector.code);
  nav.x = destinationNode.x;
  nav.y = destinationNode.y;
  nav.z = destinationNode.z ?? 0;
  nav.vz = nav.thrustZ = 0;
  nav.vx = 0;
  nav.vy = 0;
  nav.thrustX = 0;
  nav.thrustY = 0;
  nav.autopilotNodeCode = null;
  nav.docked = true;
  nav.dockedNodeType = destinationNode.type;
  nav.lastUpdatedAt = Date.now();
  playerService.setLocationNode(characterId, destinationNode.code);
  playerService.appendAction(characterId, {
    action: 'sector_jump',
    fromSectorCode: sourceSector.code,
    toSectorCode: targetSector.code,
    nodeCode: destinationNode.code,
    fuelCost: jumpFuelCost
  });

  questService.applyEscortProgress(characterId, 1);

  return {
    fromSectorCode: sourceSector.code,
    toSectorCode: targetSector.code,
    node: destinationNode,
    fuelCost: jumpFuelCost
  };
}

function dockAtNearestNode(characterId) {
  if (playerService.isRespawning(characterId)) {
    throw new Error('Ship destroyed. Respawning...');
  }

  const character = playerService.getCharacter(characterId);
  const nav = playerService.getNavigation(characterId);
  if (!character || !nav) {
    throw new Error('Character navigation not available.');
  }

  const sectorCode = getSectorCodeForCharacter(characterId);
  const nearest = getNearestNode(nav.x, nav.y, DOCK_RADIUS + 1.8, sectorCode, nav.z);
  if (!nearest) {
    throw new Error('No docking node in range.');
  }

  nav.x = nearest.node.x;
  nav.y = nearest.node.y;
  nav.z = nearest.node.z ?? 0;
  nav.vz = nav.thrustZ = 0;
  nav.vx = 0;
  nav.vy = 0;
  nav.thrustX = 0;
  nav.thrustY = 0;
  nav.autopilotNodeCode = null;
  nav.docked = true;
  nav.dockedNodeType = nearest.node.type;

  playerService.setLocationNode(characterId, nearest.node.code);
  playerService.appendAction(characterId, {
    action: 'dock',
    nodeCode: nearest.node.code
  });

  onboardingService.onDock(characterId, nearest.node.type);

  if (nearest.node.type === 'planet') {
    planetService.revealPlanetForAccount(character.accountId, sectorCode, nearest.node.code);
  }

  if (nearest.node.type === 'station') {
    playerService.restoreActiveShip(characterId, { full: false });
  }

  questService.applyScanProgress(characterId, sectorCode, nearest.node.code);

  return nearest.node;
}

function isCharacterDockedAtNode(characterId, nodeCode) {
  const character = playerService.getCharacter(characterId);
  const nav = playerService.getNavigation(characterId);
  if (!character || !nav) {
    return false;
  }

  const node = getCharacterNode(characterId, nodeCode);
  if (!node) {
    return false;
  }

  return character.locationNode === nodeCode && nav.docked;
}

function tryEdgeSectorTransition(characterId, nav) {
  let side = null;
  if (nav.x < SECTOR_MIN) {
    side = 'left';
  } else if (nav.x > SECTOR_MAX) {
    side = 'right';
  } else if (nav.y < SECTOR_MIN) {
    side = 'top';
  } else if (nav.y > SECTOR_MAX) {
    side = 'bottom';
  }

  if (!side) {
    return false;
  }

  const sourceSector = getSectorForCharacter(characterId);
  const targetSectorCode = normalizeSectorCode(sourceSector?.edgeLinks?.[side]);
  if (!targetSectorCode) {
    return false;
  }

  const targetSector = getSectorRuntime(targetSectorCode);
  if (!targetSector || targetSector.code === sourceSector?.code) {
    return false;
  }

  const fromSectorCode = sourceSector?.code || getSectorCodeForCharacter(characterId);
  playerService.setSector(characterId, targetSector.code);
  onboardingService.onSectorEntered(characterId, targetSector.code);
  achievementService.recordSectorVisited(characterId, targetSector.code);

  if (side === 'left') {
    nav.x = SECTOR_MAX - EDGE_WARP_ENTRY_OFFSET;
    nav.y = clamp(nav.y, SECTOR_MIN, SECTOR_MAX);
  } else if (side === 'right') {
    nav.x = SECTOR_MIN + EDGE_WARP_ENTRY_OFFSET;
    nav.y = clamp(nav.y, SECTOR_MIN, SECTOR_MAX);
  } else if (side === 'top') {
    nav.y = SECTOR_MAX - EDGE_WARP_ENTRY_OFFSET;
    nav.x = clamp(nav.x, SECTOR_MIN, SECTOR_MAX);
  } else {
    nav.y = SECTOR_MIN + EDGE_WARP_ENTRY_OFFSET;
    nav.x = clamp(nav.x, SECTOR_MIN, SECTOR_MAX);
  }

  nav.vx *= 0.98;
  nav.vy *= 0.98;
  nav.docked = false;
  nav.dockedNodeType = null;
  nav.autopilotNodeCode = null;

  playerService.appendAction(characterId, {
    action: 'edge_warp',
    fromSectorCode,
    toSectorCode: targetSector.code,
    side
  });

  questService.applyEscortProgress(characterId, 1);

  return true;
}

function simulateCharacterNavigation(characterId, deltaSeconds) {
  const character = playerService.getCharacter(characterId);
  const runtime = playerService.getRuntime(characterId);
  const nav = playerService.syncNavigationFuel(characterId);

  if (!character || !runtime || !nav) {
    return;
  }

  const kinematics = getShipKinematics(characterId);

  let thrustX = nav.thrustX;
  let thrustY = nav.thrustY;
  let thrustZ = nav.thrustZ;
  const manualMagnitude = Math.hypot(thrustX, thrustY, thrustZ);

  if (manualMagnitude < 0.07 && nav.autopilotNodeCode) {
    const target = getCharacterNode(characterId, nav.autopilotNodeCode);
    if (!target) {
      nav.autopilotNodeCode = null;
    } else {
      const dx = target.x - nav.x;
      const dy = target.y - nav.y;
      const dz = target.z - nav.z;
      const distance = Math.hypot(dx, dy, dz);
      if (distance <= AUTOPILOT_ARRIVAL_RADIUS) {
        nav.autopilotNodeCode = null;
        nav.vx *= 0.25;
        nav.vy *= 0.25;
        nav.vz *= 0.25;
      } else {
        thrustX = dx / distance;
        thrustY = dy / distance;
        thrustZ = dz / distance;
      }
    }
  }

  const thrustMagnitude = Math.hypot(thrustX, thrustY, thrustZ);
  const fuelState = playerService.getFuelState(characterId);
  let lowPowerMode = fuelState ? fuelState.fuel <= 0.05 : false;

  if (thrustMagnitude > 0.01 && !lowPowerMode) {
    const fuelCost = (FUEL_BURN_PER_SECOND * thrustMagnitude * deltaSeconds) / kinematics.fuelEfficiencyMultiplier;
    const hasFuel = playerService.spendFuel(characterId, fuelCost);
    if (!hasFuel) {
      lowPowerMode = true;
    }
  }

  const appliedAcceleration = lowPowerMode
    ? Math.max(OUT_OF_FUEL_MIN_ACCELERATION, kinematics.acceleration * OUT_OF_FUEL_THRUST_SCALE)
    : kinematics.acceleration;

  nav.vx += thrustX * appliedAcceleration * deltaSeconds;
  nav.vy += thrustY * appliedAcceleration * deltaSeconds;
  nav.vz += thrustZ * appliedAcceleration * deltaSeconds;

  const dragFactor = Math.max(0, 1 - DRAG_PER_SECOND * deltaSeconds);
  nav.vx *= dragFactor;
  nav.vy *= dragFactor;
  nav.vz *= dragFactor;

  const speed = Math.hypot(nav.vx, nav.vy, nav.vz);
  const speedLimit = lowPowerMode ? Math.min(kinematics.maxSpeed, OUT_OF_FUEL_MAX_SPEED) : kinematics.maxSpeed;
  if (speed > speedLimit) {
    const scale = speedLimit / speed;
    nav.vx *= scale;
    nav.vy *= scale;
    nav.vz *= scale;
  }

  const beforeX = nav.x;
  const beforeY = nav.y;
  const beforeZ = nav.z;

  nav.x += nav.vx * deltaSeconds;
  nav.y += nav.vy * deltaSeconds;
  nav.z = clamp(nav.z + nav.vz * deltaSeconds, -35, 35);
  if (Math.abs(nav.z) === 35) nav.vz = 0;

  const transitionedByEdge = tryEdgeSectorTransition(characterId, nav);
  if (!transitionedByEdge) {
    if (nav.x < SECTOR_MIN || nav.x > SECTOR_MAX) {
      nav.x = clamp(nav.x, SECTOR_MIN, SECTOR_MAX);
      nav.vx *= 0.3;
    }
    if (nav.y < SECTOR_MIN || nav.y > SECTOR_MAX) {
      nav.y = clamp(nav.y, SECTOR_MIN, SECTOR_MAX);
      nav.vy *= 0.3;
    }
  }

  // Do not award XP for the coordinate wrap when changing sectors.
  const distanceTravelled = transitionedByEdge
    ? Math.hypot(nav.vx, nav.vy, nav.vz) * deltaSeconds
    : Math.hypot(nav.x - beforeX, nav.y - beforeY, nav.z - beforeZ);
  if (distanceTravelled > 0.001) {
    playerService.recordDistanceTravel(characterId, distanceTravelled);
  }

  nav.lastUpdatedAt = Date.now();
  updateCharacterNodeAffinity(characterId);

  if (nav.docked && nav.dockedNodeType === 'planet') {
    playerService.regenerateFuel(characterId, PLANET_REFUEL_PER_SECOND * kinematics.fuelRegenMultiplier * deltaSeconds);
  }
}

function getActiveCharactersInSector(sectorCode) {
  const normalized = normalizeSectorCode(sectorCode);
  const list = [];
  for (const characterId of state.activeConnections.keys()) {
    const character = playerService.getCharacter(characterId);
    if (character?.sectorCode !== normalized) continue;
    list.push({ characterId, character, nav: playerService.getNavigation(characterId) });
  }
  return list;
}

function handleShipDestruction(characterId, sector) {
  const nav = playerService.getNavigation(characterId);
  if (!nav || !sector) {
    return null;
  }

  // Apply death penalties: 15% coin loss, cargo loss, crew loss, respawn timer
  const penalty = playerService.applyDeathPenalty(characterId);

  // Find nearest station to respawn at (fallback to first node, then default sector)
  const fallbackStation = sector.nodes.find((node) => node.type === 'station') || sector.nodes[0];
  if (!fallbackStation) {
    return penalty;
  }

  // Move to station
  nav.x = fallbackStation.x;
  nav.y = fallbackStation.y;
  nav.z = fallbackStation.z ?? 0;
  nav.vz = nav.thrustZ = 0;
  nav.vx = 0;
  nav.vy = 0;
  nav.thrustX = 0;
  nav.thrustY = 0;
  nav.autopilotNodeCode = null;
  nav.docked = true;
  nav.dockedNodeType = fallbackStation.type;
  playerService.setLocationNode(characterId, fallbackStation.code);

  // Hull set to 25% max (done in applyShipDamage already), shield to 0
  // Refuel to full on respawn
  const fuelState = playerService.getFuelState(characterId);
  if (fuelState) {
    nav.fuel = fuelState.fuelMax;
  }

  console.log(`[death] character ${characterId} destroyed — deaths: ${penalty?.deaths}, coin lost: ${penalty?.coinLost}, respawn at ${fallbackStation.code}`);
  return penalty;
}

function simulateHostiles(deltaSeconds) {
  const now = Date.now();
  const activeSectors = getActiveSectorsWithPlayers();

  for (const sector of sectorRuntimeIndex.values()) {
    sector.pendingEvents = []; // clear previous tick's events
    const sectorPlayers = activeSectors.get(sector.code);
    const hasPlayers = sectorPlayers && sectorPlayers.length > 0;

    // Performance: only process full AI for sectors with active players
    // For empty sectors, only handle respawn timers (cheap check)
    if (!hasPlayers) {
      for (const hostile of sector.hostiles) {
        if (!hostile.alive && hostile.respawnAt > 0 && now >= hostile.respawnAt) {
          hostile.z = 0;
          hostile.x = hostile.spawnX;
          hostile.y = hostile.spawnY;
          hostile.hp = hostile.maxHp;
          hostile.alive = true;
          hostile.respawnAt = 0;
          const speed = HOSTILE_MIN_SPEED + Math.random() * (HOSTILE_MAX_SPEED - HOSTILE_MIN_SPEED);
          const heading = Math.random() * Math.PI * 2;
          hostile.vx = Math.cos(heading) * speed;
          hostile.vy = Math.sin(heading) * speed;
          hostile.attackCooldownUntil = 0;
          hostile.patrolIndex = 0;
        }
      }
      continue;
    }

    // Track which hostiles are aggro'd this tick for pack behavior
    const aggroTargets = new Map(); // hostileCode -> { target, distance }

    // First pass: determine aggro targets for each hostile
    for (const hostile of sector.hostiles) {
      if (!hostile.alive) {
        if (hostile.respawnAt > 0 && now >= hostile.respawnAt) {
          hostile.z = 0;
          hostile.x = hostile.spawnX;
          hostile.y = hostile.spawnY;
          hostile.hp = hostile.maxHp;
          hostile.alive = true;
          hostile.respawnAt = 0;
          const speed = HOSTILE_MIN_SPEED + Math.random() * (HOSTILE_MAX_SPEED - HOSTILE_MIN_SPEED);
          const heading = Math.random() * Math.PI * 2;
          hostile.vx = Math.cos(heading) * speed;
          hostile.vy = Math.sin(heading) * speed;
          hostile.attackCooldownUntil = 0;
          hostile.patrolIndex = 0;
        }
        continue;
      }

      let nearestTarget = null;
      let nearestDistance = Number.POSITIVE_INFINITY;
      for (const candidate of sectorPlayers) {
        if (candidate.safe) {
          continue;
        }
        // Same-faction hostiles ignore the player (friendly patrols)
        if (hostile.faction && candidate.character?.faction === hostile.faction) {
          continue;
        }
        const distance = Math.hypot(candidate.nav.x - hostile.x, candidate.nav.y - hostile.y, candidate.nav.z - (hostile.z || 0));
        if (distance < nearestDistance && distance <= HOSTILE_AGGRO_RANGE) {
          nearestTarget = candidate;
          nearestDistance = distance;
        }
      }

      if (nearestTarget) {
        aggroTargets.set(hostile.code, { target: nearestTarget, distance: nearestDistance });
      }
    }

    // Pack aggro: when one hostile aggros, nearby hostiles within PACK_AGGRO_RANGE also aggro
    for (const hostile of sector.hostiles) {
      if (!hostile.alive || aggroTargets.has(hostile.code)) {
        continue;
      }

      // Check if any aggro'd hostile is within pack range
      for (const otherHostile of sector.hostiles) {
        if (!otherHostile.alive || otherHostile.code === hostile.code) {
          continue;
        }
        const aggroInfo = aggroTargets.get(otherHostile.code);
        if (!aggroInfo) {
          continue;
        }
        const packDist = Math.hypot(hostile.x - otherHostile.x, hostile.y - otherHostile.y, (hostile.z || 0) - (otherHostile.z || 0));
        if (packDist <= PACK_AGGRO_RANGE) {
          // Same-faction check: don't aggro on friendly players
          if (hostile.faction && aggroInfo.target.character?.faction === hostile.faction) {
            continue;
          }
          const distToTarget = Math.hypot(aggroInfo.target.nav.x - hostile.x, aggroInfo.target.nav.y - hostile.y, aggroInfo.target.nav.z - (hostile.z || 0));
          aggroTargets.set(hostile.code, { target: aggroInfo.target, distance: distToTarget });
          break; // one pack trigger is enough
        }
      }
    }

    // Second pass: execute AI behaviors
    for (const hostile of sector.hostiles) {
      if (!hostile.alive) {
        continue;
      }

      const aggroInfo = aggroTargets.get(hostile.code);

      if (aggroInfo) {
        const nearestTarget = aggroInfo.target;
        const dx = nearestTarget.nav.x - hostile.x;
        const dy = nearestTarget.nav.y - hostile.y;
        const dz = nearestTarget.nav.z - (hostile.z || 0);
        const dist = Math.max(0.001, Math.hypot(dx, dy, dz));
        const nx = dx / dist;
        const ny = dy / dist;
        const desiredSpeed = clamp(HOSTILE_MIN_SPEED + sector.dangerLevel * 0.55, HOSTILE_MIN_SPEED, HOSTILE_MAX_SPEED + 0.8);
        hostile.z = (hostile.z || 0) + dz / dist * desiredSpeed * deltaSeconds;
        hostile.vx += (nx * desiredSpeed - hostile.vx) * clamp(0.8 * deltaSeconds * 2.4, 0, 1);
        hostile.vy += (ny * desiredSpeed - hostile.vy) * clamp(0.8 * deltaSeconds * 2.4, 0, 1);

        if (dist <= hostile.attackRange && now >= Number(hostile.attackCooldownUntil || 0)) {
          const weapon = hostile.weapon;
          hostile.attackCooldownUntil = now + weapon.cooldownMs;

          // Hit chance degrades with distance
          const hitChance = clamp(0.88 - (dist / hostile.attackRange) * 0.38, 0.42, 0.9);
          const hit = Math.random() <= hitChance;
          const damage = hit
            ? (HOSTILE_BASE_DPS + sector.dangerLevel * 3.6) * (weapon.cooldownMs / 1000) * (0.82 + Math.random() * 0.36)
            : 0;

          // Emit a projectile event so clients can render the shot
          sector.pendingEvents.push({
            type: 'npcShot',
            targetCharacterId: nearestTarget.characterId,
            fromZ: hostile.z || 0,
            toZ: nearestTarget.nav.z,
            fromX: hostile.x,
            fromY: hostile.y,
            toX: nearestTarget.nav.x,
            toY: nearestTarget.nav.y,
            color: weapon.color,
            hit
          });

          if (hit) {
            const outcome = playerService.applyShipDamage(nearestTarget.characterId, damage);
            if (outcome?.destroyed) {
              const penalty = handleShipDestruction(nearestTarget.characterId, sector);
              playerService.appendAction(nearestTarget.characterId, {
                action: 'hostile_downed_ship',
                hostileCode: hostile.code,
                sectorCode: sector.code,
                penalty: penalty || null
              });
            }

            // Hostile also damages escort NPC if the player has one
            const escort = playerService.getEscortNpc(nearestTarget.characterId);
            if (escort && escort.alive) {
              const escortDamage = Math.round(damage * 0.3);
              playerService.damageEscortNpc(nearestTarget.characterId, escortDamage);
              const updatedEscort = playerService.getEscortNpc(nearestTarget.characterId);
              if (updatedEscort && !updatedEscort.alive) {
                playerService.appendAction(nearestTarget.characterId, {
                  action: 'escort_destroyed',
                  hostileCode: hostile.code,
                  sectorCode: sector.code
                });
              }
            }
          }
        }
      } else {
        hostile.z = (hostile.z || 0) * Math.exp(-deltaSeconds);
        // Patrol behavior: move toward next patrol waypoint instead of random wander
        const patrolPoints = hostile.patrolPoints;
        if (patrolPoints && patrolPoints.length > 0) {
          const target = patrolPoints[hostile.patrolIndex % patrolPoints.length];
          const dx = target.x - hostile.x;
          const dy = target.y - hostile.y;
          const dist = Math.hypot(dx, dy);

          if (dist < 3) {
            // Arrived at patrol point, move to next
            hostile.patrolIndex = (hostile.patrolIndex + 1) % patrolPoints.length;
          } else {
            const nx = dx / dist;
            const ny = dy / dist;
            const patrolSpeed = clamp(HOSTILE_MIN_SPEED + sector.dangerLevel * 0.2, HOSTILE_MIN_SPEED, HOSTILE_MAX_SPEED * 0.7);
            hostile.vx += (nx * patrolSpeed - hostile.vx) * clamp(0.5 * deltaSeconds * 2.4, 0, 1);
            hostile.vy += (ny * patrolSpeed - hostile.vy) * clamp(0.5 * deltaSeconds * 2.4, 0, 1);
          }
        } else if (Math.random() < HOSTILE_WANDER_RATE * deltaSeconds) {
          // Fallback: random wander if no patrol points
          const heading = Math.atan2(hostile.vy, hostile.vx) + (Math.random() - 0.5) * 0.9;
          const speed = clamp(Math.hypot(hostile.vx, hostile.vy), HOSTILE_MIN_SPEED, HOSTILE_MAX_SPEED);
          hostile.vx = Math.cos(heading) * speed;
          hostile.vy = Math.sin(heading) * speed;
        }
      }

      hostile.x += hostile.vx * deltaSeconds;
      hostile.y += hostile.vy * deltaSeconds;

      if (hostile.x < SECTOR_MIN || hostile.x > SECTOR_MAX) {
        hostile.x = clamp(hostile.x, SECTOR_MIN, SECTOR_MAX);
        hostile.vx *= -1;
      }
      if (hostile.y < SECTOR_MIN || hostile.y > SECTOR_MAX) {
        hostile.y = clamp(hostile.y, SECTOR_MIN, SECTOR_MAX);
        hostile.vy *= -1;
      }
    }
  }
}

function simulateWorldStep(elapsedMs, activeIds = playerService.getAllCharacterIds()) {
  const deltaSeconds = clamp(elapsedMs / 1000, 0.05, 0.45);
  currentTickId++; // invalidate sector-player cache each tick

  for (const characterId of activeIds) {
    simulateCharacterNavigation(characterId, deltaSeconds);
    // Module passive regen (hull/shield out of combat)
    playerService.applyModulePassiveRegen(characterId);
    // Update escort NPC position to follow player
    playerService.updateEscortPosition(characterId);
  }

  rebuildSectorPlayerCache(activeIds);
  simulateHostiles(deltaSeconds);
}

function getMiningNode(characterId, requestedResource) {
  const nav = playerService.getNavigation(characterId);
  if (!nav) {
    return null;
  }

  const sectorCode = getSectorCodeForCharacter(characterId);
  const nearest = getNearestNode(nav.x, nav.y, MINING_RADIUS, sectorCode, nav.z);
  if (!nearest) {
    return null;
  }

  const resources = nearest.node.resources || {};
  const keys = Object.keys(resources);
  if (!keys.length) {
    return null;
  }

  const resourceCode = requestedResource && resources[requestedResource] ? requestedResource : keys[0];
  return {
    node: nearest.node,
    resourceCode,
    distance: nearest.distance
  };
}

function getDockedNode(characterId) {
  const character = playerService.getCharacter(characterId);
  const nav = playerService.getNavigation(characterId);
  if (!character || !nav || !nav.docked || !character.locationNode) {
    return null;
  }
  return getNode(character.locationNode, getSectorCodeForCharacter(characterId));
}

function scanNode(characterId) {
  const character = playerService.getCharacter(characterId);
  const nav = playerService.getNavigation(characterId);
  if (!character || !nav) {
    throw new Error('Character state unavailable.');
  }

  if (!nav.docked) {
    throw new Error('You must be docked at a node to scan it.');
  }

  if (!character.locationNode) {
    throw new Error('No node to scan at current location.');
  }

  const sectorCode = getSectorCodeForCharacter(characterId);
  const node = getNode(character.locationNode, sectorCode);
  if (!node) {
    throw new Error('Current node not found.');
  }

  const runtime = playerService.getRuntime(characterId);
  if (runtime.scanUntil > Date.now()) throw new Error('Scanner recharging.');
  runtime.scanUntil = Date.now() + 10000;
  // Apply scan progress for any active SCAN quests
  const questUpdates = questService.applyScanProgress(characterId, sectorCode, node.code);

  // Grant a small XP reward for scanning
  const scanXp = 15 + Math.floor(Math.random() * 10);
  playerService.addXp(characterId, scanXp);
  playerService.addShipXp(characterId, Math.floor(scanXp * 0.5));

  playerService.appendAction(characterId, {
    action: 'scan_node',
    nodeCode: node.code,
    sectorCode,
    xpGained: scanXp
  });

  return {
    sectorCode,
    nodeCode: node.code,
    nodeName: node.name,
    nodeType: node.type,
    xpGained: scanXp,
    questUpdates
  };
}

function mineAtCurrentLocation(characterId, requestedResource) {
  if (playerService.isRespawning(characterId)) {
    throw new Error('Ship destroyed. Respawning...');
  }

  const character = playerService.getCharacter(characterId);
  const runtime = playerService.getRuntime(characterId);
  const nav = playerService.getNavigation(characterId);
  const activeShip = character ? playerService.getActiveShip(character) : null;

  if (!character || !runtime || !activeShip || !nav) {
    throw new Error('Character state unavailable.');
  }

  if (runtime.mineCooldownUntil > Date.now()) {
    throw new Error('Mining laser cooling down.');
  }

  const speed = Math.hypot(nav.vx, nav.vy, nav.vz);
  if (speed > 1.7) {
    throw new Error('Ship speed too high. Slow down to mine.');
  }

  const miningTarget = getMiningNode(characterId, requestedResource);
  if (!miningTarget) {
    throw new Error('No minable resources in range.');
  }

  if (miningTarget.node.type === 'planet' && !planetService.hasPlanetIntel(character.accountId, character.sectorCode, miningTarget.node.code)) {
    throw new Error('Land on this planet before mining.');
  }

  const resource = miningTarget.node.resources[miningTarget.resourceCode];
  if (!resource || Math.floor(resource.current) <= 0) {
    throw new Error('Resource vein depleted.');
  }

  const kinematics = getShipKinematics(characterId);
  const eventMiningMultiplier = eventService.getMiningMultiplier(getSectorCodeForCharacter(characterId));
  const factionMiningMultiplier = factionService.getFactionMiningMultiplier(characterId);
  const extraction = Math.max(1, Math.floor(activeShip.definition.miningRate * kinematics.miningMultiplier * eventMiningMultiplier * factionMiningMultiplier));
  const available = Math.min(extraction, Math.floor(resource.current), playerService.getCargoLimit(character) - runtime.cargoUsed);
  if (available < 1) throw new Error("Cargo hold full.");
  const added = playerService.addResource(characterId, miningTarget.resourceCode, available);
  if (added.accepted <= 0) {
    throw new Error('Cargo hold full.');
  }

  resource.current = Math.max(0, resource.current - added.accepted);
  runtime.mineCooldownUntil = Date.now() + 1400;
  playerService.recordMining(characterId, added.accepted);
  const wasTraining = !onboardingService.isTutorialComplete(characterId);
  const lessons = onboardingService.onMine(characterId, added.accepted);
  if (wasTraining && lessons?.tutorialCompleted) achievementService.checkAchievements(characterId);
  achievementService.recordResourceMined(characterId, added.accepted);

  let colonyTax = null;
  if (miningTarget.node.type === 'planet') {
    colonyTax = planetService.applyMiningTax(
      getSectorCodeForCharacter(characterId),
      miningTarget.node.code,
      characterId,
      added.accepted
    );
  }

  playerService.appendAction(characterId, {
    action: 'mine',
    nodeCode: miningTarget.node.code,
    resourceCode: miningTarget.resourceCode,
    amount: added.accepted
  });

  return {
    sectorCode: getSectorCodeForCharacter(characterId),
    nodeCode: miningTarget.node.code,
    resourceCode: miningTarget.resourceCode,
    amount: added.accepted,
    distance: Math.round(miningTarget.distance * 100) / 100,
    remainingAtNode: Math.floor(resource.current),
    colonyTax,
    cargoUsed: added.cargoUsed,
    cargoLimit: added.cargoLimit
  };
}

function fireWeapon(characterId, { weaponCode = null, targetCode = null } = {}) {
  if (playerService.isRespawning(characterId)) {
    throw new Error('Ship destroyed. Respawning...');
  }

  const character = playerService.getCharacter(characterId);
  const nav = playerService.getNavigation(characterId);
  if (!character || !nav) {
    throw new Error('Character state unavailable.');
  }

  const combatState = playerService.getCombatState(characterId);
  const chosenWeaponCode = weaponCode || combatState?.selectedWeaponCode;
  const weapon = playerService.getWeaponDefinition(chosenWeaponCode);
  if (!weapon) {
    throw new Error('Weapon not available.');
  }

  playerService.setSelectedWeapon(characterId, weapon.code);
  const cooldownLeft = playerService.getWeaponCooldownRemaining(characterId, weapon.code);
  if (cooldownLeft > 0) {
    throw new Error(`Weapon cooling down (${Math.ceil(cooldownLeft / 100) / 10}s).`);
  }

  const sectorCode = getSectorCodeForCharacter(characterId);
  const sector = getSectorRuntime(sectorCode);
  let hostile = null;
  let playerTarget = null;
  let distance = Number.POSITIVE_INFINITY;

  if (targetCode) {
    const normalizedTargetCode = String(targetCode).trim();

    // Check for player target in PvP zones
    if (normalizedTargetCode.startsWith('PLAYER_') && sector?.pvpEnabled) {
      const targetCharId = Number(normalizedTargetCode.replace('PLAYER_', ''));
      const targetChar = playerService.getCharacter(targetCharId);
      const targetNav = playerService.getNavigation(targetCharId);
      if (!targetChar || !targetNav || targetChar.sectorCode !== character.sectorCode) {
        throw new Error('Player target not available.');
      }
      if (targetCharId === characterId) {
        throw new Error('Cannot target yourself.');
      }
      if (!state.activeConnections.has(targetCharId) || playerService.isRespawning(targetCharId)) {
        throw new Error('Player target not available.');
      }
      if (isCharacterSafeFromHostiles(targetCharId) || isCharacterSafeFromHostiles(characterId)) {
        throw new Error('Protected pilots cannot engage in PvP.');
      }
      playerTarget = { characterId: targetCharId, character: targetChar, nav: targetNav };
      distance = Math.hypot(targetNav.x - nav.x, targetNav.y - nav.y, targetNav.z - nav.z);
    } else {
      const candidate = sector?.hostileIndex.get(normalizedTargetCode) || null;
      if (!candidate || !candidate.alive) {
        throw new Error('Target hostile not available.');
      }
      hostile = candidate;
      distance = Math.hypot(hostile.x - nav.x, hostile.y - nav.y, (hostile.z || 0) - nav.z);
    }
  } else {
    const nearest = getNearestHostile(nav.x, nav.y, weapon.range, sectorCode, nav.z);
    if (nearest) {
      hostile = nearest.hostile;
      distance = nearest.distance;
    }
  }

  if (!hostile && !playerTarget) {
    throw new Error('No target in weapon range.');
  }

  if (distance > weapon.range) {
    throw new Error('Target out of weapon range.');
  }

  const hitChance = clamp(0.93 - (distance / weapon.range) * 0.36, 0.45, 0.96);
  const hit = Math.random() <= hitChance;
  const factionDamageMultiplier = factionService.getFactionDamageMultiplier(characterId);
  const damage = hit ? Math.max(1, Math.round(weapon.damage * (0.82 + Math.random() * 0.36) * factionDamageMultiplier)) : 0;
  let destroyed = false;
  let rewards = null;

  if (playerTarget) {
    // PvP damage
    if (hit) {
      const outcome = playerService.applyShipDamage(playerTarget.characterId, damage);
      if (outcome?.destroyed) {
        destroyed = true;
        const penalty = handleShipDestruction(playerTarget.characterId, sector);
        playerService.appendAction(playerTarget.characterId, {
          action: 'pvp_downed_by',
          attackerCharacterId: characterId,
          sectorCode: sector.code,
          penalty: penalty || null
        });

        const rewardCoin = Math.round(50 + sector.dangerLevel * 20);
        const rewardXp = Math.round(20 + sector.dangerLevel * 10);
        playerService.addCoin(characterId, rewardCoin);
        playerService.addXp(characterId, rewardXp);
        achievementService.recordPvpKill(characterId);
        rewards = { coin: rewardCoin, xp: rewardXp, pvpKill: true };
      }
    }

    const targetDurability = playerService.getShipDurability(playerTarget.characterId);
    playerService.setWeaponCooldown(characterId, weapon.code, weapon.cooldownMs);
    playerService.recordWeaponShot(characterId, { hit, kill: destroyed });
    playerService.appendAction(characterId, {
      action: 'fire_weapon',
      weaponCode: weapon.code,
      targetCode: `PLAYER_${playerTarget.characterId}`,
      hit,
      damage,
      destroyed,
      pvp: true
    });

    return {
      sectorCode,
      weapon: {
        code: weapon.code,
        name: weapon.name,
        class: weapon.class,
        color: weapon.color
      },
      origin: {
        z: nav.z || 0,
        x: Math.round(nav.x * 1000) / 1000,
        y: Math.round(nav.y * 1000) / 1000
      },
      target: {
        code: `PLAYER_${playerTarget.characterId}`,
        name: playerTarget.character.name,
        z: playerTarget.nav.z || 0,
        x: Math.round(playerTarget.nav.x * 1000) / 1000,
        y: Math.round(playerTarget.nav.y * 1000) / 1000,
        hp: targetDurability?.hull || 0,
        maxHp: targetDurability?.hullMax || 0,
        alive: !destroyed,
        isPlayer: true
      },
      distance: Math.round(distance * 100) / 100,
      hitChance: Math.round(hitChance * 1000) / 1000,
      hit,
      damage,
      destroyed,
      rewards
    };
  }

  // Contributions belong to this NPC life only, never to its later respawns.
  if (hit) {
    hostile.contributors ??= new Map();
    hostile.contributors.set(characterId, Date.now());
    hostile.hp = Math.max(0, hostile.hp - damage);
    if (hostile.hp <= 0) {
      hostile.alive = false;
      hostile.respawnAt = Date.now() + hostile.respawnSeconds * 1000;
      destroyed = true;

      // Danger scaling: higher danger sectors yield better loot from hostiles
      const dangerLootMultiplier = 1 + (sector.dangerLevel - 1) * 0.2;
      const rewardCoin = Math.round((30 + hostile.maxHp * 0.5 + sector.dangerLevel * 14) * dangerLootMultiplier);
      const rewardXp = Math.round((10 + hostile.maxHp * 0.12 + sector.dangerLevel * 8) * dangerLootMultiplier);
      const rewardShipXp = Math.round((14 + hostile.maxHp * 0.22 + sector.dangerLevel * 9) * dangerLootMultiplier);
      playerService.addCoin(characterId, rewardCoin);
      playerService.addXp(characterId, rewardXp);
      playerService.addShipXp(characterId, rewardShipXp);
      onboardingService.onHostileDestroyed(characterId);
      factionService.onHostileKilled(characterId, hostile.faction);

      const questUpdates = questService.applyBountyProgress(characterId, hostile.hostileType, 1);
      for (const [id, at] of hostile.contributors) {
        if (id === characterId || Date.now() - at > 15000 || !state.activeConnections.has(id)) continue;
        if (playerService.getCharacter(id)?.sectorCode !== sectorCode || playerService.isRespawning(id)) continue;
        const xp = Math.floor(rewardXp / 2);
        playerService.addXp(id, xp);
        playerService.addShipXp(id, Math.floor(rewardShipXp / 2));
        questService.applyBountyProgress(id, hostile.hostileType, 1);
        playerService.appendAction(id, {action: 'assist', xp, target: hostile.name});
      }
      hostile.contributors.clear();

      rewards = {
        coin: rewardCoin,
        xp: rewardXp,
        shipXp: rewardShipXp,
        questUpdates: questUpdates.length > 0 ? questUpdates : undefined
      };
    }
  }

  playerService.setWeaponCooldown(characterId, weapon.code, weapon.cooldownMs);
  playerService.recordWeaponShot(characterId, { hit, kill: destroyed });
  playerService.appendAction(characterId, {
    action: 'fire_weapon',
    weaponCode: weapon.code,
    targetCode: hostile.code,
    hit,
    damage,
    destroyed
  });

  return {
    sectorCode,
    weapon: {
      code: weapon.code,
      name: weapon.name,
      class: weapon.class,
      color: weapon.color
    },
    origin: {
      z: nav.z || 0,
      x: Math.round(nav.x * 1000) / 1000,
      y: Math.round(nav.y * 1000) / 1000
    },
    target: {
      code: hostile.code,
      name: hostile.name,
      z: hostile.z || 0,
      x: Math.round(hostile.x * 1000) / 1000,
      y: Math.round(hostile.y * 1000) / 1000,
      hp: hostile.hp,
      maxHp: hostile.maxHp,
      alive: hostile.alive
    },
    distance: Math.round(distance * 100) / 100,
    hitChance: Math.round(hitChance * 1000) / 1000,
    hit,
    damage,
    destroyed,
    rewards
  };
}

function regenerateResources(deltaSeconds = 1) {
  resourceRegenTickCounter++;
  const activeSectors = getActiveSectorsWithPlayers();
  const fullRegenCycle = resourceRegenTickCounter >= RESOURCE_REGEN_INTERVAL;
  if (fullRegenCycle) {
    resourceRegenTickCounter = 0;
  }

  for (const sector of sectorRuntimeIndex.values()) {
    const hasPlayers = activeSectors.has(sector.code);
    // Active sectors regenerate every tick; inactive sectors regenerate every N ticks (batched)
    if (!hasPlayers && !fullRegenCycle) {
      continue;
    }
    // For inactive sectors on batch cycle, multiply deltaSeconds to catch up
    const effectiveDelta = hasPlayers ? deltaSeconds : deltaSeconds * RESOURCE_REGEN_INTERVAL;
    for (const node of sector.nodes) {
      for (const resource of Object.values(node.resources || {})) {
        resource.current = Math.min(resource.max, resource.current + resource.regenPerTick * effectiveDelta);
      }
    }
  }
}

function listHostilesForSector(sectorCode) {
  const sector = getSectorRuntime(sectorCode);
  if (!sector) {
    return [];
  }

  return sector.hostiles
    .filter((hostile) => hostile.alive)
    .map((hostile) => ({
      code: hostile.code,
      name: hostile.name,
      faction: hostile.faction,
      z: Math.round((hostile.z || 0) * 100) / 100,
      x: Math.round(hostile.x * 100) / 100,
      y: Math.round(hostile.y * 100) / 100,
      hp: hostile.hp,
      maxHp: hostile.maxHp,
      aggression: hostile.aggression
    }));
}

function listPlayersInSector(sectorCode, excludeCharacterId = null) {
  const sector = getSectorRuntime(sectorCode);
  if (!sector) {
    return [];
  }

  const players = getActiveCharactersInSector(sectorCode);
  // Limit per-tick traffic at crowded stations to the closest visible pilots.
  const eye = playerService.getNavigation(excludeCharacterId);
  if (eye && players.length > 25) {
    for (const p of players) p.distance = (p.nav.x-eye.x)**2 + (p.nav.y-eye.y)**2 + (p.nav.z-eye.z)**2;
    players.sort((a,b) => a.distance - b.distance);
  }
  return players
    .filter((p) => p.characterId !== excludeCharacterId)
    .slice(0, 24)
    .map((p) => {
      const durability = playerService.getShipDurability(p.characterId);
      return {
        code: `PLAYER_${p.characterId}`,
        characterId: p.characterId,
        name: p.character.name,
        faction: p.character.faction,
        shipCode: p.character.ships[0].shipCode,
        paint: p.character.paint,
        z: Math.round(p.nav.z * 100) / 100,
        x: Math.round(p.nav.x * 100) / 100,
        y: Math.round(p.nav.y * 100) / 100,
        hp: durability?.hull || 0,
        maxHp: durability?.hullMax || 0,
        isPlayer: true
      };
    });
}

function getJumpOptionsForCharacter(characterId, sectorCode) {
  const character = characterId ? playerService.getCharacter(characterId) : null;
  const nav = characterId ? playerService.getNavigation(characterId) : null;
  const activeNode = character ? getNode(character.locationNode, sectorCode) : null;

  if (!(nav && nav.docked && activeNode && Array.isArray(activeNode.jumpLinks))) {
    return [];
  }

  return activeNode.jumpLinks
    .map((jump) => {
      const destinationSector = getSectorRuntime(jump.toSectorCode);
      return {
        fromNodeCode: activeNode.code,
        toSectorCode: jump.toSectorCode,
        toSectorName: destinationSector?.name || jump.toSectorCode,
        toNodeCode: jump.toNodeCode,
        fuelCost: jump.fuelCost
      };
    })
    .filter((option) => option.toSectorCode);
}

function getRealtimeWorldDelta(characterId) {
  const character = characterId ? playerService.getCharacter(characterId) : null;
  const sectorCode = character ? getSectorCodeForCharacter(characterId) : DEFAULT_SECTOR_CODE;
  const sector = getSectorRuntime(sectorCode);
  return {
    sectorCode: sector?.code || DEFAULT_SECTOR_CODE,
    sectorName: sector?.name || 'Unknown Sector',
    dangerLevel: sector?.dangerLevel || 1,
    pvpEnabled: sector?.pvpEnabled || false,
    hostiles: listHostilesForSector(sectorCode),
    players: listPlayersInSector(sectorCode, characterId),
    jumpOptions: getJumpOptionsForCharacter(characterId, sectorCode),
    events: sector?.pendingEvents?.length ? sector.pendingEvents.slice() : undefined,
    activeEvents: eventService.getActiveEventsForSector(sectorCode).map((e) => ({
      eventId: e.eventId,
      type: e.type,
      sectorCode: e.sectorCode || null,
      description: e.description,
      expiresAt: e.expiresAt,
      signalX: e.signalX,
      signalY: e.signalY,
      claimedByCharacterId: e.claimedByCharacterId || null,
      resourceCode: e.resourceCode || null,
      raidComplete: e.raidComplete || false
    }))
  };
}

function getWorldSnapshot(characterId = null) {
  const character = characterId ? playerService.getCharacter(characterId) : null;
  const sectorCode = character ? getSectorCodeForCharacter(characterId) : DEFAULT_SECTOR_CODE;
  const sector = getSectorRuntime(sectorCode);
  const accountId = character ? character.accountId : null;

  return {
    sectorCode: sector?.code || DEFAULT_SECTOR_CODE,
    sectorName: sector?.name || 'Unknown Sector',
    sectorDescription: sector?.description || '',
    dangerLevel: sector?.dangerLevel || 1,
    pvpEnabled: sector?.pvpEnabled || false,
    grid: worldData.grid || { width: 1, height: 1 },
    discoveredPlanetCount: accountId ? planetService.getDiscoveredPlanetCount(accountId) : 0,
    sectors: listSectors(),
    nodes: listNodes(sectorCode, { accountId }),
    hostiles: listHostilesForSector(sectorCode),
    players: listPlayersInSector(sectorCode, characterId),
    jumpOptions: getJumpOptionsForCharacter(characterId, sectorCode),
    activeEvents: eventService.getActiveEventsForSector(sectorCode).map((e) => ({
      eventId: e.eventId,
      type: e.type,
      sectorCode: e.sectorCode || null,
      description: e.description,
      expiresAt: e.expiresAt,
      signalX: e.signalX,
      signalY: e.signalY,
      claimedByCharacterId: e.claimedByCharacterId || null,
      resourceCode: e.resourceCode || null,
      raidComplete: e.raidComplete || false
    })),
    movement: {
      bounds: {
        min: SECTOR_MIN,
        max: SECTOR_MAX
      },
      interactionRadius: INTERACTION_RADIUS,
      miningRadius: MINING_RADIUS,
      dockRadius: DOCK_RADIUS,
      fuel: {
        requiredForFlight: true,
        regenCondition: 'Docked on a planet only',
        noFuelBehavior: 'Emergency low-speed thrust available'
      }
    }
  };
}

module.exports = {
  DEFAULT_SECTOR_CODE,
  PACK_AGGRO_RANGE,
  listSectors,
  getSectorRuntime,
  getNode,
  listNodes,
  setPilotInput,
  stopPilotInput,
  moveCharacterToNode,
  warpToNode,
  jumpSector,
  dockAtNearestNode,
  isCharacterDockedAtNode,
  getDockedNode,
  mineAtCurrentLocation,
  fireWeapon,
  handleShipDestruction,
  scanNode,
  listPlayersInSector,
  getActiveSectorsWithPlayers,
  getRealtimeWorldDelta,
  simulateWorldStep,
  regenerateResources,
  getWorldSnapshot
};
