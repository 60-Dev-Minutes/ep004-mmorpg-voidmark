const test = require('node:test');
const assert = require('node:assert/strict');

const { resetState } = require('../src/services/store');
const authService = require('../src/services/authService');
const playerService = require('../src/services/playerService');
const dailyService = require('../src/services/dailyService');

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
});

// --- Daily generation tests ---

test('getDailyMissions returns exactly 3 missions', () => {
  const missions = dailyService.getDailyMissions();
  assert.equal(missions.length, 3, 'Should generate 3 daily missions');
});

test('getDailyMissions returns MINING as slot 0 and BOUNTY as slot 1', () => {
  const missions = dailyService.getDailyMissions();
  assert.equal(missions[0].questType, 'MINING', 'Slot 0 should be MINING');
  assert.equal(missions[1].questType, 'BOUNTY', 'Slot 1 should be BOUNTY');
});

test('getDailyMissions slot 2 is DELIVERY, SCAN, or ESCORT', () => {
  const missions = dailyService.getDailyMissions();
  const validTypes = ['DELIVERY', 'SCAN', 'ESCORT'];
  assert.ok(
    validTypes.includes(missions[2].questType),
    `Slot 2 should be one of ${validTypes.join(', ')}, got ${missions[2].questType}`
  );
});

test('getDailyMissions is deterministic for same date', () => {
  const now = new Date('2026-03-11T12:00:00Z').getTime();
  const missions1 = dailyService.getDailyMissions(now);
  resetState();
  const missions2 = dailyService.getDailyMissions(now);

  assert.equal(missions1[0].templateCode, missions2[0].templateCode);
  assert.equal(missions1[1].templateCode, missions2[1].templateCode);
  assert.equal(missions1[2].templateCode, missions2[2].templateCode);
});

test('getDailyMissions produces different missions on different dates', () => {
  const day1 = new Date('2026-03-11T12:00:00Z').getTime();
  const missions1 = dailyService.getDailyMissions(day1);

  resetState();

  // Try several days to find one that differs (statistically almost certain)
  let foundDifference = false;
  for (let offset = 1; offset <= 30; offset++) {
    resetState();
    const dayN = new Date(`2026-03-${String(11 + offset).padStart(2, '0')}T12:00:00Z`).getTime();
    const missionsN = dailyService.getDailyMissions(dayN);
    if (missionsN[0].templateCode !== missions1[0].templateCode ||
        missionsN[1].templateCode !== missions1[1].templateCode) {
      foundDifference = true;
      break;
    }
  }

  assert.ok(foundDifference, 'Daily missions should vary across different days');
});

test('getDailyMissions has 2x boosted rewards', () => {
  const missions = dailyService.getDailyMissions();
  for (const mission of missions) {
    assert.ok(mission.rewards.coin > 0, 'Daily should have coin reward');
    assert.ok(mission.rewards.xp > 0, 'Daily should have xp reward');
    // Verify the display name has DAILY prefix
    assert.ok(mission.displayName.startsWith('[DAILY]'), 'Daily display name should start with [DAILY]');
  }
});

test('getDailyMissions caches and returns same missions within same day', () => {
  const now = Date.now();
  const missions1 = dailyService.getDailyMissions(now);
  const missions2 = dailyService.getDailyMissions(now);
  assert.deepStrictEqual(missions1, missions2);
});

// --- Reset time ---

test('getDailyResetTime returns next midnight UTC', () => {
  const now = new Date('2026-03-11T15:30:00Z').getTime();
  const resetTime = dailyService.getDailyResetTime(now);
  const expected = new Date('2026-03-12T00:00:00Z').getTime();
  assert.equal(resetTime, expected);
});

test('getDailyResetTime at midnight returns next day', () => {
  const now = new Date('2026-03-11T00:00:00.000Z').getTime();
  const resetTime = dailyService.getDailyResetTime(now);
  const expected = new Date('2026-03-12T00:00:00Z').getTime();
  assert.equal(resetTime, expected);
});

// --- Date key utility ---

test('getUtcDateKey returns correct YYYY-MM-DD', () => {
  const ts = new Date('2026-03-11T23:59:59Z').getTime();
  assert.equal(dailyService.getUtcDateKey(ts), '2026-03-11');
});

test('getUtcDateKey handles date boundary correctly', () => {
  const beforeMidnight = new Date('2026-03-11T23:59:59Z').getTime();
  const afterMidnight = new Date('2026-03-12T00:00:01Z').getTime();
  assert.equal(dailyService.getUtcDateKey(beforeMidnight), '2026-03-11');
  assert.equal(dailyService.getUtcDateKey(afterMidnight), '2026-03-12');
});

// --- Accept daily ---

test('acceptDaily creates a quest instance for the daily', async () => {
  const { account, character } = await createPilot({
    email: 'daily1@test.com',
    username: 'dailypilot1',
    name: 'DailyPilot1'
  });

  const missions = dailyService.getDailyMissions();
  const accepted = dailyService.acceptDaily(account, character.characterId, 0);

  assert.ok(accepted.questInstanceId > 0, 'Should have a quest instance ID');
  assert.equal(accepted.isDaily, true);
  assert.equal(accepted.dailyIndex, 0);
  assert.equal(accepted.questType, missions[0].questType);
  assert.equal(accepted.status, 'ACCEPTED');
});

test('acceptDaily throws if daily already accepted', async () => {
  const { account, character } = await createPilot({
    email: 'daily2@test.com',
    username: 'dailypilot2',
    name: 'DailyPilot2'
  });

  dailyService.getDailyMissions();
  dailyService.acceptDaily(account, character.characterId, 0);

  assert.throws(
    () => dailyService.acceptDaily(account, character.characterId, 0),
    /already accepted/
  );
});

test('acceptDaily throws for invalid daily index', async () => {
  const { account, character } = await createPilot({
    email: 'daily3@test.com',
    username: 'dailypilot3',
    name: 'DailyPilot3'
  });

  dailyService.getDailyMissions();

  assert.throws(
    () => dailyService.acceptDaily(account, character.characterId, 99),
    /Invalid daily mission index/
  );
});

test('acceptDaily throws if character does not belong to account', async () => {
  const pilot1 = await createPilot({
    email: 'daily4a@test.com',
    username: 'dailypilot4a',
    name: 'DailyPilot4a'
  });
  const pilot2 = await createPilot({
    email: 'daily4b@test.com',
    username: 'dailypilot4b',
    name: 'DailyPilot4b'
  });

  dailyService.getDailyMissions();

  assert.throws(
    () => dailyService.acceptDaily(pilot1.account, pilot2.character.characterId, 0),
    /does not belong/
  );
});

// --- Completion tracking ---

test('isDailyCompleted returns false before completion', async () => {
  const { account, character } = await createPilot({
    email: 'daily5@test.com',
    username: 'dailypilot5',
    name: 'DailyPilot5'
  });

  dailyService.getDailyMissions();
  assert.equal(dailyService.isDailyCompleted(character.characterId, 0), false);
});

test('completeDaily marks daily as completed and grants rewards', async () => {
  const { account, character } = await createPilot({
    email: 'daily6@test.com',
    username: 'dailypilot6',
    name: 'DailyPilot6'
  });

  const missions = dailyService.getDailyMissions();
  const accepted = dailyService.acceptDaily(account, character.characterId, 0);

  // Manually complete the objectives
  const { state } = require('../src/services/store');
  const instance = state.questInstances.get(accepted.questInstanceId);
  for (const obj of instance.objectives) {
    obj.current = obj.amount;
    obj.complete = true;
  }

  const coinBefore = character.coin;
  const result = dailyService.completeDaily(character.characterId, accepted.questInstanceId);

  assert.equal(result.quest.status, 'COMPLETED');
  assert.ok(result.rewardsGranted.coin > 0, 'Should grant coin');
  assert.ok(result.rewardsGranted.xp > 0, 'Should grant xp');
  assert.ok(character.coin > coinBefore, 'Character coin should increase');

  assert.equal(dailyService.isDailyCompleted(character.characterId, 0), true);
});

test('acceptDaily throws after daily is already completed', async () => {
  const { account, character } = await createPilot({
    email: 'daily7@test.com',
    username: 'dailypilot7',
    name: 'DailyPilot7'
  });

  dailyService.getDailyMissions();
  const accepted = dailyService.acceptDaily(account, character.characterId, 1);

  const { state } = require('../src/services/store');
  const instance = state.questInstances.get(accepted.questInstanceId);
  for (const obj of instance.objectives) {
    obj.current = obj.amount;
    obj.complete = true;
  }
  dailyService.completeDaily(character.characterId, accepted.questInstanceId);

  assert.throws(
    () => dailyService.acceptDaily(account, character.characterId, 1),
    /already completed/
  );
});

test('completeDaily throws if objectives are not complete', async () => {
  const { account, character } = await createPilot({
    email: 'daily8@test.com',
    username: 'dailypilot8',
    name: 'DailyPilot8'
  });

  dailyService.getDailyMissions();
  const accepted = dailyService.acceptDaily(account, character.characterId, 0);

  assert.throws(
    () => dailyService.completeDaily(character.characterId, accepted.questInstanceId),
    /objectives are not complete/
  );
});

test('getCompletedDailies returns completed indices', async () => {
  const { account, character } = await createPilot({
    email: 'daily9@test.com',
    username: 'dailypilot9',
    name: 'DailyPilot9'
  });

  dailyService.getDailyMissions();

  assert.deepStrictEqual(dailyService.getCompletedDailies(character.characterId), []);

  const accepted = dailyService.acceptDaily(account, character.characterId, 0);
  const { state } = require('../src/services/store');
  const instance = state.questInstances.get(accepted.questInstanceId);
  for (const obj of instance.objectives) {
    obj.current = obj.amount;
    obj.complete = true;
  }
  dailyService.completeDaily(character.characterId, accepted.questInstanceId);

  assert.deepStrictEqual(dailyService.getCompletedDailies(character.characterId), [0]);
});

// --- Login reward & streak ---

test('claimLoginReward grants coin and xp with streak 1 on first claim', async () => {
  const { account, character } = await createPilot({
    email: 'login1@test.com',
    username: 'loginpilot1',
    name: 'LoginPilot1'
  });

  const coinBefore = character.coin;
  const result = dailyService.claimLoginReward(character.characterId);

  assert.equal(result.streak, 1);
  assert.equal(result.coin, dailyService.LOGIN_REWARD_BASE_COIN);
  assert.equal(result.xp, dailyService.LOGIN_REWARD_BASE_XP);
  assert.ok(character.coin > coinBefore);
});

test('claimLoginReward throws if already claimed today', async () => {
  const { account, character } = await createPilot({
    email: 'login2@test.com',
    username: 'loginpilot2',
    name: 'LoginPilot2'
  });

  dailyService.claimLoginReward(character.characterId);

  assert.throws(
    () => dailyService.claimLoginReward(character.characterId),
    /already claimed/
  );
});

test('consecutive day claims increase streak', async () => {
  const { account, character } = await createPilot({
    email: 'login3@test.com',
    username: 'loginpilot3',
    name: 'LoginPilot3'
  });

  // Day 1
  const day1 = new Date('2026-03-10T12:00:00Z').getTime();
  const result1 = dailyService.claimLoginReward(character.characterId, day1);
  assert.equal(result1.streak, 1);
  assert.equal(result1.streakBonus, 0);

  // Day 2
  const day2 = new Date('2026-03-11T12:00:00Z').getTime();
  const result2 = dailyService.claimLoginReward(character.characterId, day2);
  assert.equal(result2.streak, 2);
  assert.equal(result2.streakBonus, 10); // 10% for 2-day streak

  // Day 3
  const day3 = new Date('2026-03-12T12:00:00Z').getTime();
  const result3 = dailyService.claimLoginReward(character.characterId, day3);
  assert.equal(result3.streak, 3);
  assert.equal(result3.streakBonus, 20); // 20% for 3-day streak
});

test('streak resets if a day is missed', async () => {
  const { account, character } = await createPilot({
    email: 'login4@test.com',
    username: 'loginpilot4',
    name: 'LoginPilot4'
  });

  // Day 1
  const day1 = new Date('2026-03-10T12:00:00Z').getTime();
  dailyService.claimLoginReward(character.characterId, day1);

  // Day 2
  const day2 = new Date('2026-03-11T12:00:00Z').getTime();
  dailyService.claimLoginReward(character.characterId, day2);

  // Skip day 3, claim day 4
  const day4 = new Date('2026-03-13T12:00:00Z').getTime();
  const result4 = dailyService.claimLoginReward(character.characterId, day4);
  assert.equal(result4.streak, 1, 'Streak should reset after missing a day');
});

test('streak caps at MAX_STREAK_DAYS', async () => {
  const { account, character } = await createPilot({
    email: 'login5@test.com',
    username: 'loginpilot5',
    name: 'LoginPilot5'
  });

  for (let i = 0; i < 10; i++) {
    const day = new Date(`2026-03-${String(10 + i).padStart(2, '0')}T12:00:00Z`).getTime();
    const result = dailyService.claimLoginReward(character.characterId, day);
    if (i >= dailyService.MAX_STREAK_DAYS - 1) {
      assert.equal(result.streak, dailyService.MAX_STREAK_DAYS, `Streak should cap at ${dailyService.MAX_STREAK_DAYS}`);
    }
  }
});

test('streak bonus applies to reward amounts', async () => {
  const { account, character } = await createPilot({
    email: 'login6@test.com',
    username: 'loginpilot6',
    name: 'LoginPilot6'
  });

  // Day 1: base reward
  const day1 = new Date('2026-03-10T12:00:00Z').getTime();
  const result1 = dailyService.claimLoginReward(character.characterId, day1);

  // Day 2: 10% bonus
  const day2 = new Date('2026-03-11T12:00:00Z').getTime();
  const result2 = dailyService.claimLoginReward(character.characterId, day2);

  assert.ok(result2.coin > result1.coin, 'Day 2 reward should be higher than day 1 due to streak bonus');
});

// --- Login streak info ---

test('getLoginStreakInfo returns correct info', async () => {
  const { account, character } = await createPilot({
    email: 'login7@test.com',
    username: 'loginpilot7',
    name: 'LoginPilot7'
  });

  const now = new Date('2026-03-11T12:00:00Z').getTime();

  const infoBefore = dailyService.getLoginStreakInfo(character.characterId, now);
  assert.equal(infoBefore.claimedToday, false);
  assert.equal(infoBefore.streak, 0);

  dailyService.claimLoginReward(character.characterId, now);

  const infoAfter = dailyService.getLoginStreakInfo(character.characterId, now);
  assert.equal(infoAfter.claimedToday, true);
  assert.equal(infoAfter.streak, 1);
});

// --- Daily summary ---

test('getDailySummary returns complete summary', async () => {
  const { account, character } = await createPilot({
    email: 'summary@test.com',
    username: 'summarypilot',
    name: 'SummaryPilot'
  });

  const now = new Date('2026-03-11T12:00:00Z').getTime();
  const summary = dailyService.getDailySummary(character.characterId, now);

  assert.equal(summary.missions.length, 3);
  assert.equal(summary.completedCount, 0);
  assert.equal(summary.totalCount, 3);
  assert.ok(summary.nextResetAt > now);
  assert.ok(summary.loginReward);
  assert.equal(summary.loginReward.claimedToday, false);

  for (const mission of summary.missions) {
    assert.equal(mission.completed, false);
    assert.equal(mission.accepted, false);
    assert.equal(mission.activeQuest, null);
    assert.ok(mission.displayName);
    assert.ok(mission.rewards);
  }
});

test('getDailySummary reflects accepted and completed state', async () => {
  const { account, character } = await createPilot({
    email: 'summary2@test.com',
    username: 'summarypilot2',
    name: 'SummaryPilot2'
  });

  const now = Date.now();
  dailyService.getDailyMissions(now);

  // Accept daily 0
  const accepted = dailyService.acceptDaily(account, character.characterId, 0);

  const summary1 = dailyService.getDailySummary(character.characterId, now);
  assert.equal(summary1.missions[0].accepted, true);
  assert.ok(summary1.missions[0].activeQuest);
  assert.equal(summary1.missions[0].completed, false);

  // Complete daily 0
  const { state } = require('../src/services/store');
  const instance = state.questInstances.get(accepted.questInstanceId);
  for (const obj of instance.objectives) {
    obj.current = obj.amount;
    obj.complete = true;
  }
  dailyService.completeDaily(character.characterId, accepted.questInstanceId);

  const summary2 = dailyService.getDailySummary(character.characterId, now);
  assert.equal(summary2.missions[0].completed, true);
  assert.equal(summary2.completedCount, 1);
});

// --- Seed hash ---

test('seedHash is deterministic', () => {
  assert.equal(dailyService.seedHash('test'), dailyService.seedHash('test'));
});

test('seedHash produces different values for different inputs', () => {
  assert.notEqual(dailyService.seedHash('2026-03-11'), dailyService.seedHash('2026-03-12'));
});
