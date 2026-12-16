const { state } = require('./store');
const playerService = require('./playerService');
const onboardingService = require('./onboardingService');
const planetService = require('./planetService');

// ── Achievement Definitions (data, not code) ──
// Each achievement defines: code, name, description, category, tier (for tiered),
// condition function name, threshold, and reward (xp + coin).

const ACHIEVEMENTS = [
  {
    code: 'FIRST_STEPS',
    name: 'First Steps',
    description: 'Complete the onboarding tutorial.',
    category: 'onboarding',
    threshold: 1,
    stat: 'tutorialCompleted',
    rewardXp: 50,
    rewardCoin: 100
  },
  {
    code: 'MINER_I',
    name: 'Miner I',
    description: 'Mine 100 total resources.',
    category: 'mining',
    threshold: 100,
    stat: 'totalResourcesMined',
    rewardXp: 80,
    rewardCoin: 150
  },
  {
    code: 'MINER_II',
    name: 'Miner II',
    description: 'Mine 500 total resources.',
    category: 'mining',
    threshold: 500,
    stat: 'totalResourcesMined',
    rewardXp: 200,
    rewardCoin: 400
  },
  {
    code: 'MINER_III',
    name: 'Miner III',
    description: 'Mine 2000 total resources.',
    category: 'mining',
    threshold: 2000,
    stat: 'totalResourcesMined',
    rewardXp: 500,
    rewardCoin: 1000
  },
  {
    code: 'TRADER_I',
    name: 'Trader I',
    description: 'Complete 5 market sales.',
    category: 'trading',
    threshold: 5,
    stat: 'totalMarketSales',
    rewardXp: 80,
    rewardCoin: 200
  },
  {
    code: 'TRADER_II',
    name: 'Trader II',
    description: 'Complete 20 market sales.',
    category: 'trading',
    threshold: 20,
    stat: 'totalMarketSales',
    rewardXp: 200,
    rewardCoin: 500
  },
  {
    code: 'TRADER_III',
    name: 'Trader III',
    description: 'Complete 50 market sales.',
    category: 'trading',
    threshold: 50,
    stat: 'totalMarketSales',
    rewardXp: 500,
    rewardCoin: 1200
  },
  {
    code: 'EXPLORER_I',
    name: 'Explorer I',
    description: 'Visit 10 unique sectors.',
    category: 'exploration',
    threshold: 10,
    stat: 'uniqueSectorsVisited',
    rewardXp: 100,
    rewardCoin: 200
  },
  {
    code: 'EXPLORER_II',
    name: 'Explorer II',
    description: 'Visit 50 unique sectors.',
    category: 'exploration',
    threshold: 50,
    stat: 'uniqueSectorsVisited',
    rewardXp: 300,
    rewardCoin: 600
  },
  {
    code: 'EXPLORER_III',
    name: 'Explorer III',
    description: 'Visit all 100 sectors.',
    category: 'exploration',
    threshold: 100,
    stat: 'uniqueSectorsVisited',
    rewardXp: 800,
    rewardCoin: 2000
  },
  {
    code: 'BOUNTY_HUNTER_I',
    name: 'Bounty Hunter I',
    description: 'Complete 5 BOUNTY quests.',
    category: 'quests',
    threshold: 5,
    stat: 'questsByType_BOUNTY',
    rewardXp: 150,
    rewardCoin: 300
  },
  {
    code: 'BOUNTY_HUNTER_II',
    name: 'Bounty Hunter II',
    description: 'Complete 20 BOUNTY quests.',
    category: 'quests',
    threshold: 20,
    stat: 'questsByType_BOUNTY',
    rewardXp: 400,
    rewardCoin: 800
  },
  {
    code: 'PLANET_LORD',
    name: 'Planet Lord',
    description: 'Claim your first planet.',
    category: 'planets',
    threshold: 1,
    stat: 'planetsClaimed',
    rewardXp: 200,
    rewardCoin: 500
  },
  {
    code: 'FLEET_COMMANDER',
    name: 'Fleet Commander',
    description: 'Own a CRUISER_MK1.',
    category: 'ships',
    threshold: 1,
    stat: 'ownsCruiser',
    rewardXp: 300,
    rewardCoin: 1000
  },
  {
    code: 'CREW_MASTER',
    name: 'Crew Master',
    description: 'Recruit 50 total crew members.',
    category: 'crew',
    threshold: 50,
    stat: 'totalCrewRecruited',
    rewardXp: 250,
    rewardCoin: 600
  },
  {
    code: 'PVP_VICTOR_I',
    name: 'PvP Victor I',
    description: 'Win 5 PvP battles.',
    category: 'pvp',
    threshold: 5,
    stat: 'pvpKills',
    rewardXp: 200,
    rewardCoin: 400
  },
  {
    code: 'PVP_VICTOR_II',
    name: 'PvP Victor II',
    description: 'Win 25 PvP battles.',
    category: 'pvp',
    threshold: 25,
    stat: 'pvpKills',
    rewardXp: 600,
    rewardCoin: 1500
  },
  {
    code: 'QUEST_MASTER',
    name: 'Quest Master',
    description: 'Complete all 5 quest types at least once.',
    category: 'quests',
    threshold: 5,
    stat: 'uniqueQuestTypesCompleted',
    rewardXp: 500,
    rewardCoin: 1500
  }
];

const achievementByCode = new Map(ACHIEVEMENTS.map((a) => [a.code, a]));

// ── Stats helpers ──

function ensureStats(characterId) {
  const runtime = playerService.getRuntime(characterId);
  if (!runtime) {
    return null;
  }

  if (!runtime.stats) {
    runtime.stats = {
      totalResourcesMined: 0,
      totalMarketSales: 0,
      uniqueSectorsVisited: [],
      questsByType: {},
      pvpKills: 0,
      totalCrewRecruited: 0
    };
  }

  if (!Array.isArray(runtime.stats.uniqueSectorsVisited)) {
    runtime.stats.uniqueSectorsVisited = [];
  }

  if (!runtime.stats.questsByType || typeof runtime.stats.questsByType !== 'object') {
    runtime.stats.questsByType = {};
  }

  runtime.stats.totalResourcesMined = Math.max(0, Number(runtime.stats.totalResourcesMined || 0));
  runtime.stats.totalMarketSales = Math.max(0, Number(runtime.stats.totalMarketSales || 0));
  runtime.stats.pvpKills = Math.max(0, Number(runtime.stats.pvpKills || 0));
  runtime.stats.totalCrewRecruited = Math.max(0, Number(runtime.stats.totalCrewRecruited || 0));

  if (!runtime.stats.earnedAchievements) {
    runtime.stats.earnedAchievements = {};
  }

  return runtime.stats;
}

function ensureEarnedAchievements(characterId) {
  const stats = ensureStats(characterId);
  if (!stats) {
    return null;
  }
  return stats.earnedAchievements;
}

// ── Stat recording (called from hooks in other services) ──

function recordResourceMined(characterId, amount) {
  const stats = ensureStats(characterId);
  if (!stats) {
    return;
  }
  stats.totalResourcesMined += Math.max(0, Number(amount || 0));
}

function recordMarketSale(characterId) {
  const stats = ensureStats(characterId);
  if (!stats) {
    return;
  }
  stats.totalMarketSales += 1;
}

function recordSectorVisited(characterId, sectorCode) {
  const stats = ensureStats(characterId);
  if (!stats) {
    return;
  }
  const normalized = String(sectorCode || '').trim().toUpperCase();
  if (normalized && !stats.uniqueSectorsVisited.includes(normalized)) {
    stats.uniqueSectorsVisited.push(normalized);
  }
}

function recordQuestCompleted(characterId, questType) {
  const stats = ensureStats(characterId);
  if (!stats) {
    return;
  }
  const type = String(questType || '').trim().toUpperCase();
  if (!type) {
    return;
  }
  stats.questsByType[type] = (stats.questsByType[type] || 0) + 1;
}

function recordPvpKill(characterId) {
  const stats = ensureStats(characterId);
  if (!stats) {
    return;
  }
  stats.pvpKills += 1;
}

function recordCrewRecruited(characterId, amount) {
  const stats = ensureStats(characterId);
  if (!stats) {
    return;
  }
  stats.totalCrewRecruited += Math.max(0, Math.floor(Number(amount || 0)));
}

// ── Stat value resolvers ──

function getStatValue(characterId, statKey) {
  const stats = ensureStats(characterId);
  if (!stats) {
    return 0;
  }

  if (statKey === 'tutorialCompleted') {
    return onboardingService.isTutorialComplete(characterId) ? 1 : 0;
  }

  if (statKey === 'totalResourcesMined') {
    return stats.totalResourcesMined;
  }

  if (statKey === 'totalMarketSales') {
    return stats.totalMarketSales;
  }

  if (statKey === 'uniqueSectorsVisited') {
    return stats.uniqueSectorsVisited.length;
  }

  if (statKey.startsWith('questsByType_')) {
    const type = statKey.replace('questsByType_', '');
    return stats.questsByType[type] || 0;
  }

  if (statKey === 'uniqueQuestTypesCompleted') {
    return Object.keys(stats.questsByType).filter((type) => stats.questsByType[type] > 0).length;
  }

  if (statKey === 'planetsClaimed') {
    const owned = planetService.listOwnedPlanets();
    return owned.filter((p) => p.ownerCharacterId === characterId).length;
  }

  if (statKey === 'ownsCruiser') {
    const character = playerService.getCharacter(characterId);
    if (!character) {
      return 0;
    }
    return character.ships.some((s) => s.shipCode === 'CRUISER_MK1') ? 1 : 0;
  }

  if (statKey === 'pvpKills') {
    return stats.pvpKills;
  }

  if (statKey === 'totalCrewRecruited') {
    return stats.totalCrewRecruited;
  }

  return 0;
}

// ── Core API ──

function grantAchievement(characterId, achievementCode) {
  const earned = ensureEarnedAchievements(characterId);
  if (!earned) {
    return null;
  }

  if (earned[achievementCode]) {
    return null;
  }

  const definition = achievementByCode.get(achievementCode);
  if (!definition) {
    return null;
  }

  earned[achievementCode] = {
    code: achievementCode,
    earnedAt: Date.now()
  };

  playerService.addXp(characterId, definition.rewardXp);
  playerService.addCoin(characterId, definition.rewardCoin);

  return {
    code: achievementCode,
    name: definition.name,
    description: definition.description,
    rewardXp: definition.rewardXp,
    rewardCoin: definition.rewardCoin
  };
}

function checkAchievements(characterId) {
  const earned = ensureEarnedAchievements(characterId);
  if (!earned) {
    return [];
  }

  const newlyEarned = [];

  for (const definition of ACHIEVEMENTS) {
    if (earned[definition.code]) {
      continue;
    }

    const value = getStatValue(characterId, definition.stat);
    if (value >= definition.threshold) {
      const result = grantAchievement(characterId, definition.code);
      if (result) {
        newlyEarned.push(result);
      }
    }
  }

  return newlyEarned;
}

function getAchievements(characterId) {
  const earned = ensureEarnedAchievements(characterId);
  if (!earned) {
    return { earned: [], progress: [] };
  }

  const earnedList = [];
  const progressList = [];

  for (const definition of ACHIEVEMENTS) {
    const value = getStatValue(characterId, definition.stat);
    const isEarned = Boolean(earned[definition.code]);

    if (isEarned) {
      earnedList.push({
        code: definition.code,
        name: definition.name,
        description: definition.description,
        category: definition.category,
        earnedAt: earned[definition.code].earnedAt,
        rewardXp: definition.rewardXp,
        rewardCoin: definition.rewardCoin
      });
    } else {
      progressList.push({
        code: definition.code,
        name: definition.name,
        description: definition.description,
        category: definition.category,
        current: value,
        threshold: definition.threshold,
        percent: Math.min(100, Math.round((value / definition.threshold) * 100)),
        rewardXp: definition.rewardXp,
        rewardCoin: definition.rewardCoin
      });
    }
  }

  return { earned: earnedList, progress: progressList };
}

// ── Leaderboard ──

function getLeaderboard(category, limit = 10) {
  const validCategories = new Set(['XP', 'COIN', 'QUESTS_COMPLETED', 'PVP_KILLS', 'PLANETS_OWNED']);
  const normalizedCategory = String(category || 'XP').trim().toUpperCase();

  if (!validCategories.has(normalizedCategory)) {
    throw new Error(`Invalid leaderboard category. Valid: ${Array.from(validCategories).join(', ')}`);
  }

  const entries = [];

  for (const [characterId, character] of state.characters.entries()) {
    const runtime = playerService.getRuntime(characterId);
    if (!runtime) {
      continue;
    }

    let value = 0;

    if (normalizedCategory === 'XP') {
      value = character.xp + (character.level - 1) * 200;
    } else if (normalizedCategory === 'COIN') {
      value = character.coin;
    } else if (normalizedCategory === 'QUESTS_COMPLETED') {
      value = runtime.totalQuestsCompleted || 0;
    } else if (normalizedCategory === 'PVP_KILLS') {
      const stats = ensureStats(characterId);
      value = stats ? stats.pvpKills : 0;
    } else if (normalizedCategory === 'PLANETS_OWNED') {
      const owned = planetService.listOwnedPlanets();
      value = owned.filter((p) => p.ownerCharacterId === characterId).length;
    }

    entries.push({
      characterId: character.characterId,
      name: character.name,
      faction: character.faction,
      level: character.level,
      value
    });
  }

  entries.sort((a, b) => b.value - a.value);
  return {
    category: normalizedCategory,
    entries: entries.slice(0, Math.max(1, Math.min(100, limit)))
  };
}

module.exports = {
  ACHIEVEMENTS,
  ensureStats,
  recordResourceMined,
  recordMarketSale,
  recordSectorVisited,
  recordQuestCompleted,
  recordPvpKill,
  recordCrewRecruited,
  checkAchievements,
  getAchievements,
  grantAchievement,
  getLeaderboard
};
