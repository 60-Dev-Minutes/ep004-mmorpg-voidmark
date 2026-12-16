const fs = require('fs');
const path = require('path');
const { state, createQuestInstanceId } = require('./store');
const playerService = require('./playerService');
const questService = require('./questService');
const achievementService = require('./achievementService');

const templateFile = path.join(__dirname, '../../db/quest_templates.json');
const templatePayload = JSON.parse(fs.readFileSync(templateFile, 'utf8'));
const templates = templatePayload.templates || [];

// --- Constants ---

const DAILY_MISSION_COUNT = 3;
const DAILY_REWARD_MULTIPLIER = 2;
const LOGIN_REWARD_BASE_COIN = 50;
const LOGIN_REWARD_BASE_XP = 30;
const STREAK_BONUS_PER_DAY = 0.10;
const STREAK_BONUS_MAX = 0.50;
const MAX_STREAK_DAYS = 5;

// --- Date utilities ---

/**
 * Returns the UTC date string (YYYY-MM-DD) for a given timestamp.
 * All daily resets happen at midnight UTC.
 */
function getUtcDateKey(timestamp) {
  const d = new Date(timestamp);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns the next midnight UTC timestamp after the given time.
 */
function getNextResetTimestamp(now) {
  const d = new Date(now);
  const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0));
  return next.getTime();
}

/**
 * Simple deterministic hash from a string seed.
 * Returns a positive integer suitable for array indexing.
 */
function seedHash(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

// --- Daily mission generation ---

/**
 * Picks daily missions deterministically from the date seed.
 * All players see the same 3 dailies on a given day.
 *
 * Slot 0: MINING template
 * Slot 1: BOUNTY template
 * Slot 2: Random type from remaining types (DELIVERY, SCAN, ESCORT)
 */
function generateDailyMissions(dateKey) {
  const miningTemplates = templates.filter((t) => t.questType === 'MINING');
  const bountyTemplates = templates.filter((t) => t.questType === 'BOUNTY');
  const otherTypes = ['DELIVERY', 'SCAN', 'ESCORT'];
  const otherTemplates = templates.filter((t) => otherTypes.includes(t.questType));

  const seed = seedHash(dateKey + '_daily_voidmark');

  const pickFrom = (arr, offset) => {
    if (arr.length === 0) return null;
    return arr[(seed + offset) % arr.length];
  };

  const slot0 = pickFrom(miningTemplates, 0);
  const slot1 = pickFrom(bountyTemplates, 7);
  const slot2 = pickFrom(otherTemplates, 13);

  const picks = [slot0, slot1, slot2].filter(Boolean);

  return picks.map((template, index) => ({
    dailyIndex: index,
    templateCode: template.templateCode,
    questType: template.questType,
    displayName: `[DAILY] ${template.displayName}`,
    description: template.description,
    tier: template.tier,
    objectives: template.objectives.map((o) => ({ ...o })),
    rewards: {
      coin: Math.floor((template.rewards.coin || 0) * DAILY_REWARD_MULTIPLIER),
      xp: Math.floor((template.rewards.xp || 0) * DAILY_REWARD_MULTIPLIER),
      materials: (template.rewards.materials || []).map((m) => ({
        resource: m.resource,
        amount: Math.floor((m.amount || 0) * DAILY_REWARD_MULTIPLIER)
      }))
    },
    minLevel: template.minLevel,
    maxLevel: template.maxLevel,
    dateKey
  }));
}

/**
 * Returns the current day's daily missions, regenerating if the day has changed.
 */
function getDailyMissions(now) {
  const timestamp = now || Date.now();
  const dateKey = getUtcDateKey(timestamp);

  if (state.dailyMissions && state.dailyMissions.dateKey === dateKey) {
    return state.dailyMissions.missions;
  }

  const missions = generateDailyMissions(dateKey);
  state.dailyMissions = { dateKey, missions };

  // Clear previous day completions for all characters
  state.dailyCompletions.clear();

  return missions;
}

/**
 * Returns the next daily reset timestamp (midnight UTC).
 */
function getDailyResetTime(now) {
  return getNextResetTimestamp(now || Date.now());
}

// --- Completion tracking ---

function getCompletionSet(characterId) {
  const dateKey = getUtcDateKey(Date.now());

  let entry = state.dailyCompletions.get(characterId);
  if (!entry || entry.dateKey !== dateKey) {
    entry = { dateKey, completed: new Set() };
    state.dailyCompletions.set(characterId, entry);
  }

  return entry;
}

function isDailyCompleted(characterId, dailyIndex) {
  const entry = getCompletionSet(characterId);
  return entry.completed.has(dailyIndex);
}

function getCompletedDailies(characterId) {
  const entry = getCompletionSet(characterId);
  return Array.from(entry.completed);
}

function markDailyCompleted(characterId, dailyIndex) {
  const entry = getCompletionSet(characterId);
  entry.completed.add(dailyIndex);
}

// --- Accept / complete daily ---

/**
 * Accept a daily mission. Creates a quest instance linked to the daily system.
 * Dailies do not count against the regular quest limit.
 */
function acceptDaily(account, characterId, dailyIndex) {
  const character = playerService.getCharacter(characterId);
  if (!character) {
    throw new Error('Character not found.');
  }

  if (character.accountId !== account.accountId) {
    throw new Error('Character does not belong to this account.');
  }

  const missions = getDailyMissions();
  const mission = missions.find((m) => m.dailyIndex === dailyIndex);
  if (!mission) {
    throw new Error('Invalid daily mission index.');
  }

  if (isDailyCompleted(characterId, dailyIndex)) {
    throw new Error('Daily mission already completed today.');
  }

  // Check if already accepted (active daily quest for this index)
  const existingId = getActiveDailyQuestId(characterId, dailyIndex);
  if (existingId) {
    throw new Error('Daily mission already accepted.');
  }

  if (mission.questType === 'ESCORT') {
    if (playerService.getEscortNpc(characterId)?.alive) throw new Error('Escort already active.');
    playerService.spawnEscortNpc(characterId);
  }
  const objectives = mission.objectives.map((o) => ({
    ...o,
    current: 0,
    complete: false
  }));

  const instance = {
    questInstanceId: createQuestInstanceId(),
    characterId,
    templateCode: mission.templateCode,
    questType: mission.questType,
    displayName: mission.displayName,
    description: mission.description,
    tier: mission.tier,
    objectives,
    rewards: mission.rewards,
    status: 'ACCEPTED',
    acceptedAt: Date.now(),
    completedAt: null,
    isDaily: true,
    dailyIndex: dailyIndex,
    dailyDateKey: mission.dateKey
  };

  state.questInstances.set(instance.questInstanceId, instance);

  let set = state.questsByCharacter.get(characterId);
  if (!set) {
    set = new Set();
    state.questsByCharacter.set(characterId, set);
  }
  set.add(instance.questInstanceId);
  character.activeQuestIds.push(instance.questInstanceId);

  return serializeDailyQuestInstance(instance);
}

function getActiveDailyQuestId(characterId, dailyIndex) {
  const ids = state.questsByCharacter.get(characterId);
  if (!ids) return null;

  for (const qid of ids.values()) {
    const inst = state.questInstances.get(qid);
    if (inst && inst.isDaily && inst.dailyIndex === dailyIndex && inst.status === 'ACCEPTED') {
      return qid;
    }
  }

  return null;
}

function serializeDailyQuestInstance(instance) {
  return {
    questInstanceId: instance.questInstanceId,
    templateCode: instance.templateCode,
    questType: instance.questType,
    displayName: instance.displayName,
    description: instance.description,
    status: instance.status,
    tier: instance.tier,
    objectives: instance.objectives,
    rewards: instance.rewards,
    acceptedAt: instance.acceptedAt,
    completedAt: instance.completedAt || null,
    isDaily: true,
    dailyIndex: instance.dailyIndex
  };
}

/**
 * Complete a daily quest. Applies boosted rewards and marks the daily as done.
 */
function completeDaily(characterId, questInstanceId) {
  const character = playerService.getCharacter(characterId);
  if (!character) {
    throw new Error('Character not found.');
  }

  const instance = state.questInstances.get(questInstanceId);
  if (!instance || instance.characterId !== characterId) {
    throw new Error('Quest not found.');
  }

  if (!instance.isDaily) {
    throw new Error('This is not a daily quest.');
  }

  if (instance.status !== 'ACCEPTED') {
    throw new Error('Quest is not active.');
  }

  for (const objective of instance.objectives) {
    if (objective.kind === 'deliver' && !objective.complete) questService.normalizeDeliveryObjective(characterId, objective);
  }
  if (instance.questType === 'ESCORT' && !playerService.getEscortNpc(characterId)?.alive) throw new Error('Escort lost.');
  const allComplete = instance.objectives.every((o) => o.complete);
  if (!allComplete) {
    throw new Error('Daily quest objectives are not complete.');
  }

  // Apply rewards (already boosted at generation time)
  const coin = instance.rewards.coin || 0;
  const xp = instance.rewards.xp || 0;
  const shipXp = Math.max(10, Math.floor(xp * 0.65));

  playerService.addCoin(characterId, coin);
  playerService.addXp(characterId, xp);
  playerService.addShipXp(characterId, shipXp);

  instance.status = 'COMPLETED';
  instance.completedAt = Date.now();

  if (instance.questType === 'ESCORT') playerService.clearEscort(characterId);
  markDailyCompleted(characterId, instance.dailyIndex);

  character.activeQuestIds = character.activeQuestIds.filter((id) => id !== questInstanceId);

  if (typeof achievementService.recordQuestCompleted === 'function') {
    achievementService.recordQuestCompleted(characterId, instance.questType);
  }

  return {
    quest: serializeDailyQuestInstance(instance),
    rewardsGranted: { coin, xp, shipXp },
    character: playerService.summarizeCharacter(characterId)
  };
}

// --- Login reward & streak ---

function getLoginStreak(characterId) {
  let entry = state.loginStreaks.get(characterId);
  if (!entry) {
    entry = {
      lastClaimDate: null,
      streak: 0
    };
    state.loginStreaks.set(characterId, entry);
  }
  return entry;
}

/**
 * Claim the daily login reward. Once per day per character.
 * Consecutive day streaks grant bonus rewards up to MAX_STREAK_DAYS.
 */
function claimLoginReward(characterId, now) {
  const character = playerService.getCharacter(characterId);
  if (!character) {
    throw new Error('Character not found.');
  }

  const timestamp = now || Date.now();
  const todayKey = getUtcDateKey(timestamp);
  const entry = getLoginStreak(characterId);

  if (entry.lastClaimDate === todayKey) {
    throw new Error('Login reward already claimed today.');
  }

  // Calculate streak
  const yesterdayKey = getUtcDateKey(timestamp - 86400000);
  if (entry.lastClaimDate === yesterdayKey) {
    entry.streak = Math.min(MAX_STREAK_DAYS, entry.streak + 1);
  } else {
    entry.streak = 1;
  }

  entry.lastClaimDate = todayKey;

  // Calculate reward with streak bonus
  const streakBonus = Math.min(STREAK_BONUS_MAX, (entry.streak - 1) * STREAK_BONUS_PER_DAY);
  const coin = Math.floor(LOGIN_REWARD_BASE_COIN * (1 + streakBonus));
  const xp = Math.floor(LOGIN_REWARD_BASE_XP * (1 + streakBonus));

  playerService.addCoin(characterId, coin);
  playerService.addXp(characterId, xp);

  return {
    coin,
    xp,
    streak: entry.streak,
    streakBonus: Math.round(streakBonus * 100),
    nextResetAt: getDailyResetTime(timestamp),
    character: playerService.summarizeCharacter(characterId)
  };
}

function getLoginStreakInfo(characterId, now) {
  const timestamp = now || Date.now();
  const todayKey = getUtcDateKey(timestamp);
  const entry = getLoginStreak(characterId);

  const claimedToday = entry.lastClaimDate === todayKey;
  const streakBonus = Math.min(STREAK_BONUS_MAX, Math.max(0, (entry.streak - 1)) * STREAK_BONUS_PER_DAY);

  return {
    streak: entry.streak,
    claimedToday,
    streakBonusPercent: Math.round(streakBonus * 100),
    nextResetAt: getDailyResetTime(timestamp)
  };
}

// --- Public summary for the /api/dailies endpoint ---

function getDailySummary(characterId, now) {
  const missions = getDailyMissions(now);
  const completedIndices = getCompletedDailies(characterId);
  const loginInfo = getLoginStreakInfo(characterId, now);

  const missionList = missions.map((mission) => {
    const completed = completedIndices.includes(mission.dailyIndex);
    const activeQuestId = getActiveDailyQuestId(characterId, mission.dailyIndex);
    let activeQuest = null;
    if (activeQuestId) {
      const inst = state.questInstances.get(activeQuestId);
      if (inst) {
        activeQuest = serializeDailyQuestInstance(inst);
      }
    }

    return {
      dailyIndex: mission.dailyIndex,
      templateCode: mission.templateCode,
      questType: mission.questType,
      displayName: mission.displayName,
      description: mission.description,
      tier: mission.tier,
      objectives: mission.objectives,
      rewards: mission.rewards,
      completed,
      accepted: !!activeQuestId,
      activeQuest
    };
  });

  return {
    missions: missionList,
    completedCount: completedIndices.length,
    totalCount: missions.length,
    nextResetAt: getDailyResetTime(now),
    loginReward: loginInfo
  };
}

module.exports = {
  // Constants (exposed for tests)
  DAILY_MISSION_COUNT,
  DAILY_REWARD_MULTIPLIER,
  LOGIN_REWARD_BASE_COIN,
  LOGIN_REWARD_BASE_XP,
  STREAK_BONUS_PER_DAY,
  STREAK_BONUS_MAX,
  MAX_STREAK_DAYS,

  // Date utilities
  getUtcDateKey,
  getNextResetTimestamp,

  // Core functions
  getDailyMissions,
  getDailyResetTime,
  acceptDaily,
  completeDaily,
  isDailyCompleted,
  getCompletedDailies,
  claimLoginReward,
  getLoginStreakInfo,
  getDailySummary,

  // Internal (exposed for tests)
  generateDailyMissions,
  seedHash
};
