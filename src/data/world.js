const GRID_WIDTH = 10;
const GRID_HEIGHT = 10;

const RESOURCE_POOLS = [
  'iron_ore',
  'copper_ore',
  'silica',
  'water_ice',
  'titanium_ore',
  'uranium_ore',
  'xenon_gas',
  'cobalt_ore'
];

function hashSeed(x, y, salt = 0) {
  const value = Math.sin((x + 1) * 12.9898 + (y + 1) * 78.233 + salt * 37.719) * 43758.5453;
  return value - Math.floor(value);
}

function pickResource(x, y, offset) {
  const idx = Math.floor(hashSeed(x, y, offset) * RESOURCE_POOLS.length);
  return RESOURCE_POOLS[idx % RESOURCE_POOLS.length];
}

function createResourceBundle(x, y, danger, salt) {
  const first = pickResource(x, y, salt);
  let second = pickResource(x, y, salt + 9);
  if (second === first) {
    second = RESOURCE_POOLS[(RESOURCE_POOLS.indexOf(second) + 1) % RESOURCE_POOLS.length];
  }

  const base = 1800 + danger * 420;
  return {
    [first]: {
      current: base + Math.round(hashSeed(x, y, salt + 1) * 1100),
      max: base + Math.round(hashSeed(x, y, salt + 1) * 1100),
      regenPerTick: 2 + Math.floor(hashSeed(x, y, salt + 2) * 4)
    },
    [second]: {
      current: base + Math.round(hashSeed(x, y, salt + 3) * 1100),
      max: base + Math.round(hashSeed(x, y, salt + 3) * 1100),
      regenPerTick: 2 + Math.floor(hashSeed(x, y, salt + 4) * 4)
    }
  };
}

function sectorCode(x, y) {
  return `S-${x}-${y}`;
}

function relayCode(x, y) {
  return `RELAY_${x}_${y}`;
}

function stationCode(x, y) {
  if (x === 0 && y === 0) {
    return 'NEW_HORIZON_STATION';
  }
  return `STATION_${x}_${y}`;
}

function planetCode(x, y) {
  return `PLANET_${x}_${y}`;
}

function moonCode(x, y) {
  return `MOON_${x}_${y}`;
}

function asteroidCode(x, y) {
  return `ASTEROID_${x}_${y}`;
}

function createEdgeLinks(x, y) {
  return {
    ...(x > 0 ? { left: sectorCode(x - 1, y) } : {}),
    ...(x < GRID_WIDTH - 1 ? { right: sectorCode(x + 1, y) } : {}),
    ...(y > 0 ? { top: sectorCode(x, y - 1) } : {}),
    ...(y < GRID_HEIGHT - 1 ? { bottom: sectorCode(x, y + 1) } : {})
  };
}

function createRelayJumpLinks(x, y, danger) {
  const links = [];
  if (x > 0) {
    links.push({
      toSectorCode: sectorCode(x - 1, y),
      toNodeCode: relayCode(x - 1, y),
      fuelCost: 8 + danger * 2
    });
  }
  if (x < GRID_WIDTH - 1) {
    links.push({
      toSectorCode: sectorCode(x + 1, y),
      toNodeCode: relayCode(x + 1, y),
      fuelCost: 8 + danger * 2
    });
  }
  if (y > 0) {
    links.push({
      toSectorCode: sectorCode(x, y - 1),
      toNodeCode: relayCode(x, y - 1),
      fuelCost: 8 + danger * 2
    });
  }
  if (y < GRID_HEIGHT - 1) {
    links.push({
      toSectorCode: sectorCode(x, y + 1),
      toNodeCode: relayCode(x, y + 1),
      fuelCost: 8 + danger * 2
    });
  }
  return links;
}

const HOSTILE_FACTIONS = ['AURORA_LEAGUE', 'IRON_SYNDICATE', 'OUTLAND_COLLECTIVE'];

const FACTION_HOSTILE_NAMES = {
  AURORA_LEAGUE: { low: 'Aurora Sentry', high: 'Aurora Vanguard' },
  IRON_SYNDICATE: { low: 'Syndicate Enforcer', high: 'Syndicate Warlord' },
  OUTLAND_COLLECTIVE: { low: 'Outland Raider', high: 'Outland Marauder' }
};

function sectorFaction(x, y) {
  return HOSTILE_FACTIONS[(x + y * 3) % 3];
}

function createHostiles(x, y, danger) {
  const count = 2 + Math.floor(danger / 2);
  const faction = sectorFaction(x, y);
  const names = FACTION_HOSTILE_NAMES[faction];
  const hostiles = [];
  for (let i = 0; i < count; i += 1) {
    const spread = 18 + i * 7;
    hostiles.push({
      code: `HOSTILE_${x}_${y}_${i + 1}`,
      name: danger >= 4 ? `${names.high} ${i + 1}` : `${names.low} ${i + 1}`,
      faction,
      hostileType: danger >= 4 ? 'warlord_wing' : 'pirate_fighter',
      x: 24 + ((x * 11 + y * 7 + i * 13) % 52),
      y: 20 + ((x * 5 + y * 17 + i * 11) % 58),
      hp: 80 + danger * 28 + spread,
      respawnSeconds: 12 + danger * 3 + i,
      aggression: Math.min(0.95, 0.38 + danger * 0.09 + i * 0.04)
    });
  }
  return hostiles;
}

function createSector(x, y) {
  const danger = Math.min(5, 1 + Math.floor((x + y) / 4));
  const code = sectorCode(x, y);

  const relayX = x === GRID_WIDTH - 1 ? 8 : 92;
  const relayY = 14 + ((x * 7 + y * 5) % 72);

  return {
    code,
    name: `Quadrant ${x}-${y}`,
    description: `Exploration sector ${x}-${y} in the frontier grid.`,
    dangerLevel: danger,
    edgeLinks: createEdgeLinks(x, y),
    nodes: [
      {
        code: stationCode(x, y),
        name: x === 0 && y === 0 ? 'New Horizon Station' : `Hub ${x}-${y}`,
        type: 'station',
        x: 50,
        y: 50,
        resources: {}
      },
      {
        code: planetCode(x, y),
        name: `Astra ${x}-${y}`,
        type: 'planet',
        x: 18 + ((x * 13 + y * 3) % 28),
        y: 18 + ((x * 5 + y * 11) % 24),
        resources: createResourceBundle(x, y, danger, 11)
      },
      {
        code: moonCode(x, y),
        name: `Lumen ${x}-${y}`,
        type: 'moon',
        x: 66 + ((x * 7 + y * 9) % 24),
        y: 16 + ((x * 3 + y * 13) % 24),
        resources: createResourceBundle(x, y, danger, 29)
      },
      {
        code: asteroidCode(x, y),
        name: `Shard Belt ${x}-${y}`,
        type: 'asteroid',
        x: 70 + ((x * 11 + y * 7) % 22),
        y: 64 + ((x * 5 + y * 17) % 20),
        resources: createResourceBundle(x, y, danger, 47)
      },
      {
        code: 'SHARD_' + x + '_' + y,
        name: 'Shard Delta ' + x + '-' + y,
        type: 'asteroid',
        x: 55 + (x % 5),
        y: 78 + (y % 8),
        z: 10,
        resources: createResourceBundle(x, y, danger, 52)
      },
      {
        code: 'VEIN_' + x + '_' + y,
        name: 'Deep Vein ' + x + '-' + y,
        type: 'asteroid',
        x: 31 + (y % 9),
        y: 71 + (x % 7),
        z: -12,
        resources: createResourceBundle(x, y, danger, 63)
      },
      {
        code: relayCode(x, y),
        name: `Relay ${x}-${y}`,
        type: 'relay',
        x: relayX,
        y: relayY,
        jumpLinks: createRelayJumpLinks(x, y, danger),
        resources: {}
      }
    ],
    hostiles: createHostiles(x, y, danger),
    pvpEnabled: danger >= 4
  };
}

const sectors = [];
for (let y = 0; y < GRID_HEIGHT; y += 1) {
  for (let x = 0; x < GRID_WIDTH; x += 1) {
    sectors.push(createSector(x, y));
  }
}

module.exports = {
  grid: {
    width: GRID_WIDTH,
    height: GRID_HEIGHT
  },
  defaultSectorCode: sectorCode(0, 0),
  sectors
};
