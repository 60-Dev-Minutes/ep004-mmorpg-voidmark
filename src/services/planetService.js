const { state } = require('./store');
const playerService = require('./playerService');
const worldData = require('../data/world');
const eventService = require('./eventService');
const factionService = require('./factionService');

const PLANET_CLAIM_COIN = 2200;
const COLONY_UPGRADE_BASE_COIN = 1400;
const MAX_COLONY_LEVEL = 5;
const CREW_RECRUIT_COST = 50;

const RESOURCE_CATEGORIES = {
  sustenance: ['water_ice'],
  construction: ['iron_ore', 'copper_ore', 'silica', 'cobalt_ore'],
  energy: ['uranium_ore', 'xenon_gas'],
  advanced: ['titanium_ore']
};

const CATEGORY_FOR_RESOURCE = {};
for (const [category, resources] of Object.entries(RESOURCE_CATEGORIES)) {
  for (const resource of resources) {
    CATEGORY_FOR_RESOURCE[resource] = category;
  }
}

const ALL_RESOURCE_CODES = Object.keys(CATEGORY_FOR_RESOURCE);

const BASE_PRICES = {
  iron_ore: 7,
  copper_ore: 9,
  silica: 6,
  water_ice: 8,
  titanium_ore: 16,
  uranium_ore: 24,
  xenon_gas: 20,
  cobalt_ore: 18
};

// Consumption rates per hour per 10 population
const CONSUMPTION_RATES = {
  sustenance: 10,
  construction: 5,
  energy: 3,
  advanced: 1
};

// Population thresholds for auto colony-level upgrade
const POPULATION_COLONY_THRESHOLDS = [10, 30, 75, 150];

const RESOURCE_DISPLAY_NAMES = {
  water_ice: 'Water Ice',
  iron_ore: 'Iron Ore',
  copper_ore: 'Copper Ore',
  silica: 'Silica',
  cobalt_ore: 'Cobalt Ore',
  uranium_ore: 'Uranium Ore',
  xenon_gas: 'Xenon Gas',
  titanium_ore: 'Titanium Ore'
};

function normalizeNodeCode(nodeCode) {
  return String(nodeCode || '').trim().toUpperCase();
}

function normalizeSectorCode(sectorCode) {
  return String(sectorCode || '').trim().toUpperCase();
}

function ensureDiscoverySet(accountId) {
  if (!state.discoveredPlanetsByAccount.has(accountId)) {
    state.discoveredPlanetsByAccount.set(accountId, new Set());
  }
  return state.discoveredPlanetsByAccount.get(accountId);
}

function revealPlanetForAccount(accountId, sectorCode, nodeCode) {
  if (!accountId) {
    return false;
  }
  const code = `${normalizeSectorCode(sectorCode)}:${normalizeNodeCode(nodeCode)}`;
  if (!code || code.endsWith(':')) {
    return false;
  }
  const set = ensureDiscoverySet(accountId);
  set.add(code);
  return true;
}

function hasPlanetIntel(accountId, sectorCode, nodeCode) {
  if (!accountId) {
    return false;
  }
  const set = state.discoveredPlanetsByAccount.get(accountId);
  if (!set) {
    return false;
  }
  const key = `${normalizeSectorCode(sectorCode)}:${normalizeNodeCode(nodeCode)}`;
  return set.has(key);
}

function getDiscoveredPlanetCount(accountId) {
  const set = state.discoveredPlanetsByAccount.get(accountId);
  return set ? set.size : 0;
}

function getPlanetOwnership(sectorCode, nodeCode) {
  const key = `${normalizeSectorCode(sectorCode)}:${normalizeNodeCode(nodeCode)}`;
  return state.planetOwnershipByNode.get(key) || null;
}

function getPlanetOwnershipByKey(key) {
  return state.planetOwnershipByNode.get(String(key || '').toUpperCase()) || null;
}

function claimPlanet(characterId, sectorCode, nodeCode) {
  const character = playerService.getCharacter(characterId);
  if (!character) {
    throw new Error('Character not found.');
  }

  const key = `${normalizeSectorCode(sectorCode)}:${normalizeNodeCode(nodeCode)}`;
  if (!key || key.endsWith(':')) {
    throw new Error('Invalid planet target.');
  }

  if (state.planetOwnershipByNode.has(key)) {
    throw new Error('Planet already claimed.');
  }

  if (character.level < 9) {
    throw new Error('Planet claim unlocks at pilot level 9.');
  }

  if (character.coin < PLANET_CLAIM_COIN) {
    throw new Error(`Planet claim requires ${PLANET_CLAIM_COIN} coin.`);
  }

  character.coin -= PLANET_CLAIM_COIN;
  const ownership = {
    key,
    sectorCode: normalizeSectorCode(sectorCode),
    nodeCode: normalizeNodeCode(nodeCode),
    ownerAccountId: character.accountId,
    ownerCharacterId: character.characterId,
    colonyLevel: 1,
    taxRate: 0.08,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  state.planetOwnershipByNode.set(key, ownership);
  return { ...ownership };
}

function upgradeColony(characterId, sectorCode, nodeCode) {
  const character = playerService.getCharacter(characterId);
  if (!character) {
    throw new Error('Character not found.');
  }

  const key = `${normalizeSectorCode(sectorCode)}:${normalizeNodeCode(nodeCode)}`;
  const ownership = state.planetOwnershipByNode.get(key);
  if (!ownership) {
    throw new Error('Planet is not claimed.');
  }
  if (ownership.ownerCharacterId !== characterId) {
    throw new Error('Only owner can upgrade this colony.');
  }
  if (ownership.colonyLevel >= MAX_COLONY_LEVEL) {
    throw new Error('Colony already at max level.');
  }

  const upgradeCost = COLONY_UPGRADE_BASE_COIN * ownership.colonyLevel;
  if (character.coin < upgradeCost) {
    throw new Error(`Colony upgrade requires ${upgradeCost} coin.`);
  }

  character.coin -= upgradeCost;
  ownership.colonyLevel += 1;
  ownership.taxRate = Math.min(0.25, ownership.taxRate + 0.02);
  ownership.updatedAt = Date.now();

  return {
    ...ownership,
    upgradeCost
  };
}

function applyMiningTax(sectorCode, nodeCode, minerCharacterId, minedAmount) {
  const miner = playerService.getCharacter(minerCharacterId);
  if (!miner) {
    return null;
  }

  const ownership = getPlanetOwnership(sectorCode, nodeCode);
  if (!ownership) {
    return null;
  }

  if (ownership.ownerCharacterId === minerCharacterId) {
    return null;
  }

  const owner = playerService.getCharacter(ownership.ownerCharacterId);
  if (!owner) {
    return null;
  }

  // A Scout's two-unit burst is usually worth less than a whole credit.
  const accrued = (ownership.taxRemainder || 0) +
    Math.max(0, Number(minedAmount || 0)) * (ownership.taxRate * 0.85 + ownership.colonyLevel * 0.015);
  const coin = Math.floor(accrued);
  ownership.taxRemainder = accrued - coin;
  if (coin <= 0) {
    return null;
  }

  owner.coin += coin;
  return {
    ownerCharacterId: owner.characterId,
    ownerAccountId: owner.accountId,
    coin
  };
}

function listOwnedPlanets() {
  return Array.from(state.planetOwnershipByNode.values()).map((item) => ({ ...item }));
}

// ---- Planet economy system ----

function makeEconomyKey(sectorCode, nodeCode) {
  return `${normalizeSectorCode(sectorCode)}:${normalizeNodeCode(nodeCode)}`;
}

function seedDemandProfile(sectorCode, nodeCode) {
  // Generate a deterministic hash from sector+node to create unique demand profiles
  let hash = 0;
  const key = `${sectorCode}:${nodeCode}`;
  for (let i = 0; i < key.length; i++) {
    hash = ((hash << 5) - hash + key.charCodeAt(i)) | 0;
  }
  const h = Math.abs(hash);

  // Each planet has 1-2 high-demand categories and 1-2 low-demand categories
  const categories = ['sustenance', 'construction', 'energy', 'advanced'];
  const demand = {};
  for (let i = 0; i < categories.length; i++) {
    // Use different bits of the hash for each category
    const bits = (h >> (i * 7)) & 0x7f;
    const normalized = bits / 127; // 0..1
    // Map to demand range: 0.2 (well-supplied) to 1.0 (desperate need)
    demand[categories[i]] = Math.round((0.2 + normalized * 0.8) * 100) / 100;
  }

  return demand;
}

function createPlanetEconomy(sectorCode, nodeCode) {
  return {
    sectorCode: normalizeSectorCode(sectorCode),
    nodeCode: normalizeNodeCode(nodeCode),
    stockpile: Object.fromEntries(ALL_RESOURCE_CODES.map((r) => [r, 0])),
    demand: seedDemandProfile(normalizeSectorCode(sectorCode), normalizeNodeCode(nodeCode)),
    population: 0,
    lastTickAt: Date.now()
  };
}

function initializePlanetEconomies() {
  for (const sector of worldData.sectors) {
    for (const node of sector.nodes || []) {
      if (node.type === 'planet') {
        const key = makeEconomyKey(sector.code, node.code);
        if (!state.planetEconomy.has(key)) {
          state.planetEconomy.set(key, createPlanetEconomy(sector.code, node.code));
        }
      }
    }
  }
}

function getPlanetEconomy(sectorCode, nodeCode) {
  const key = makeEconomyKey(sectorCode, nodeCode);
  return state.planetEconomy.get(key) || null;
}

function ensurePlanetEconomy(sectorCode, nodeCode) {
  const key = makeEconomyKey(sectorCode, nodeCode);
  if (!state.planetEconomy.has(key)) {
    state.planetEconomy.set(key, createPlanetEconomy(sectorCode, nodeCode));
  }
  return state.planetEconomy.get(key);
}

function getDemandMultiplier(demandValue) {
  return 0.5 + demandValue * 2.0;
}

function getColonyPriceList(sectorCode, nodeCode) {
  const economy = getPlanetEconomy(sectorCode, nodeCode);
  if (!economy) return [];

  return ALL_RESOURCE_CODES.map((resourceCode) => {
    const category = CATEGORY_FOR_RESOURCE[resourceCode];
    const demandValue = economy.demand[category] || 0;
    const demandMult = getDemandMultiplier(demandValue);
    const tradeBoomMult = eventService.getSellPriceMultiplier(resourceCode);
    const basePrice = BASE_PRICES[resourceCode] || 5;
    const unitPrice = Math.round(basePrice * demandMult * tradeBoomMult);

    return {
      resourceCode,
      displayName: RESOURCE_DISPLAY_NAMES[resourceCode] || resourceCode,
      category,
      demand: Math.round(demandValue * 100),
      basePrice,
      unitPrice,
      tradeBoom: tradeBoomMult > 1,
      stockpile: economy.stockpile[resourceCode] || 0
    };
  });
}

function sellToColony(characterId, sectorCode, nodeCode, resourceCode, amount) {
  const character = playerService.getCharacter(characterId);
  if (!character) {
    throw new Error('Character not found.');
  }

  const nav = playerService.getNavigation(characterId);
  if (!nav || !nav.docked || nav.dockedNodeType !== 'planet') {
    throw new Error('You must be docked at a planet to sell resources.');
  }

  const category = CATEGORY_FOR_RESOURCE[resourceCode];
  if (!category) {
    throw new Error('Unknown resource type.');
  }

  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error('Invalid amount.');
  }

  const runtime = playerService.getRuntime(characterId);
  if (!runtime) {
    throw new Error('Character runtime not found.');
  }

  const available = runtime.inventory[resourceCode] || 0;
  if (available < amount) {
    throw new Error('Not enough resources in cargo.');
  }

  const economy = ensurePlanetEconomy(sectorCode, nodeCode);
  const basePrice = BASE_PRICES[resourceCode] || 5;
  const demandMultiplier = getDemandMultiplier(economy.demand[category]);
  const tradeBoomMultiplier = eventService.getSellPriceMultiplier(resourceCode);
  const factionTradeMultiplier = factionService.getFactionTradeMultiplier(characterId);
  const unitPrice = Math.round(basePrice * demandMultiplier * tradeBoomMultiplier * factionTradeMultiplier);
  const totalCoin = unitPrice * amount;

  playerService.removeResource(characterId, resourceCode, amount);
  playerService.addCoin(characterId, totalCoin);

  // Reputation gain for trading at a colony
  factionService.onTradeAtStation(characterId, null);

  economy.stockpile[resourceCode] = (economy.stockpile[resourceCode] || 0) + amount;

  // Reduce demand: scale by a reference daily need (higher pop = harder to satisfy)
  const popFactor = Math.max(10, economy.population);
  const dailyNeed = popFactor * 2;
  economy.demand[category] = Math.max(0, economy.demand[category] - amount / dailyNeed);

  // Tax for planet owner
  let taxCoin = 0;
  const ownership = getPlanetOwnership(sectorCode, nodeCode);
  if (ownership && ownership.ownerCharacterId !== characterId) {
    const owner = playerService.getCharacter(ownership.ownerCharacterId);
    if (owner) {
      taxCoin = Math.floor(totalCoin * ownership.taxRate);
      if (taxCoin > 0) {
        owner.coin += taxCoin;
      }
    }
  }

  return {
    resourceCode,
    amount,
    unitPrice,
    totalCoin,
    taxCoin,
    demandAfter: Math.round(economy.demand[category] * 1000) / 1000
  };
}

function addPopulation(sectorCode, nodeCode, amount) {
  const economy = ensurePlanetEconomy(sectorCode, nodeCode);
  economy.population += Math.max(0, Math.floor(amount));

  // Auto-upgrade colony level at population thresholds if planet is claimed
  const ownership = getPlanetOwnership(sectorCode, nodeCode);
  if (ownership) {
    for (const threshold of POPULATION_COLONY_THRESHOLDS) {
      if (economy.population >= threshold && ownership.colonyLevel < POPULATION_COLONY_THRESHOLDS.indexOf(threshold) + 2) {
        ownership.colonyLevel = Math.min(MAX_COLONY_LEVEL, POPULATION_COLONY_THRESHOLDS.indexOf(threshold) + 2);
        ownership.updatedAt = Date.now();
      }
    }
  }

  return economy.population;
}

function simulateColonyTick(elapsedMs) {
  const hours = elapsedMs / (1000 * 60 * 60);

  for (const economy of state.planetEconomy.values()) {
    if (economy.population > 0) {
      // Consume from stockpile per category
      const popScale = economy.population / 10;
      let shortages = 0;

      for (const [category, rate] of Object.entries(CONSUMPTION_RATES)) {
        const needed = rate * popScale * hours;
        const resourceCodes = RESOURCE_CATEGORIES[category];
        let consumed = 0;

        for (const resourceCode of resourceCodes) {
          const available = economy.stockpile[resourceCode] || 0;
          const take = Math.min(available, needed - consumed);
          if (take > 0) {
            economy.stockpile[resourceCode] -= take;
            consumed += take;
          }
          if (consumed >= needed) break;
        }

        if (consumed < needed * 0.5) {
          // Undersupplied: demand rises, population slowly declines
          economy.demand[category] = Math.min(1.0, economy.demand[category] + 0.02 * hours);
          shortages += 1;
        } else {
          // Supplied: demand stays low, population can grow
          economy.demand[category] = Math.min(1.0, economy.demand[category] + 0.005 * hours);
        }
      }

      // Fully supplied bonus: small population growth
      const allSupplied = Object.values(economy.demand).every((d) => d < 0.7);
      // Keep sub-person changes across simulation ticks, rounding only whole arrivals/departures.
      const rate = shortages ? -0.5 * shortages : allSupplied ? 0.2 : 0;
      const delta = (economy.populationRemainder || 0) + rate * hours;
      economy.population = Math.max(0, economy.population + Math.trunc(delta));
      economy.populationRemainder = economy.population ? delta - Math.trunc(delta) : 0;
    } else {
      // No population: demand drifts toward 0.8
      for (const category of Object.keys(CONSUMPTION_RATES)) {
        if (economy.demand[category] < 0.8) {
          economy.demand[category] = Math.min(0.8, economy.demand[category] + 0.01 * hours);
        } else if (economy.demand[category] > 0.8) {
          economy.demand[category] = Math.max(0.8, economy.demand[category] - 0.01 * hours);
        }
      }
    }

    economy.lastTickAt = Date.now();
  }
}

module.exports = {
  PLANET_CLAIM_COIN,
  COLONY_UPGRADE_BASE_COIN,
  MAX_COLONY_LEVEL,
  CREW_RECRUIT_COST,
  RESOURCE_CATEGORIES,
  CATEGORY_FOR_RESOURCE,
  BASE_PRICES,
  revealPlanetForAccount,
  hasPlanetIntel,
  getDiscoveredPlanetCount,
  getPlanetOwnership,
  getPlanetOwnershipByKey,
  claimPlanet,
  upgradeColony,
  applyMiningTax,
  listOwnedPlanets,
  initializePlanetEconomies,
  getPlanetEconomy,
  ensurePlanetEconomy,
  getDemandMultiplier,
  getColonyPriceList,
  sellToColony,
  addPopulation,
  simulateColonyTick
};
