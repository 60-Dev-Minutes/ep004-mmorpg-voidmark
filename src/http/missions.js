const express = require('express');
const security = require('../middleware/security');
const questService = require('../services/questService');
const achievementService = require('../services/achievementService');
const dailyService = require('../services/dailyService');
const factionService = require('../services/factionService');
const dbPersistenceService = require('../services/dbPersistenceService');
const { fireAndForget } = require('../services/persist');
const { requireAccount, parseCharacterId } = require('./access');

const router = express.Router();

router.get('/quests/available', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.query.characterId);
    const available = questService.getAvailableTemplatesForCharacter(character);
    res.json({
      characterId: character.characterId,
      available,
      implementedTypes: Array.from(questService.implementedTypes.values()),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get('/quests/active', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.query.characterId);
    const active = questService.getActiveQuests(character.characterId);
    res.json({ characterId: character.characterId, active });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/quests/accept', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const templateCode = security.validateStringLength(req.body?.templateCode, 60, 'Template code');
    const accepted = questService.acceptQuest(req.account, character, templateCode);
    fireAndForget(dbPersistenceService.saveQuestInstance(accepted.questInstanceId));
    res.status(201).json({ quest: accepted });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/quests/complete', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const questInstanceId = security.validatePositiveInt(req.body?.questInstanceId, 'Quest instance ID');

    const result = questService.completeQuest(character.characterId, questInstanceId);
    const newAchievements = achievementService.checkAchievements(character.characterId);
    if (newAchievements.length) {
      result.newAchievements = newAchievements;
    }
    fireAndForget(dbPersistenceService.saveQuestInstance(questInstanceId));
    fireAndForget(dbPersistenceService.saveCharacter(character.characterId));
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// --- Faction Reputation ---

router.get('/faction/reputation', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.query.characterId);
    const summary = factionService.getReputationSummary(character.characterId);
    if (!summary) {
      return res.status(404).json({ error: 'Reputation data not found.' });
    }
    res.json(summary);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// --- Daily Missions ---

router.get('/dailies', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.query.characterId);
    const summary = dailyService.getDailySummary(character.characterId);
    res.json({ characterId: character.characterId, ...summary });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/dailies/accept', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const dailyIndex = Number(req.body?.dailyIndex);
    if (!Number.isInteger(dailyIndex) || dailyIndex < 0 || dailyIndex > 10) {
      throw new Error('Daily index must be a non-negative integer.');
    }
    const accepted = dailyService.acceptDaily(req.account, character.characterId, dailyIndex);
    fireAndForget(dbPersistenceService.saveQuestInstance(accepted.questInstanceId));
    res.status(201).json({ quest: accepted });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/dailies/complete', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const questInstanceId = security.validatePositiveInt(req.body?.questInstanceId, 'Quest instance ID');
    const result = dailyService.completeDaily(character.characterId, questInstanceId);
    fireAndForget(dbPersistenceService.saveQuestInstance(questInstanceId));
    fireAndForget(dbPersistenceService.saveCharacter(character.characterId));
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/dailies/login-reward', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const result = dailyService.claimLoginReward(character.characterId);
    fireAndForget(dbPersistenceService.saveCharacter(character.characterId));
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get('/achievements', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.query.characterId);
    const newAchievements = achievementService.checkAchievements(character.characterId);
    const achievements = achievementService.getAchievements(character.characterId);
    res.json({
      characterId: character.characterId,
      ...achievements,
      newAchievements: newAchievements.length ? newAchievements : undefined,
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get('/leaderboard', requireAccount, (req, res) => {
  try {
    const category = String(req.query.category || 'XP')
      .trim()
      .toUpperCase();
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 10)));
    const leaderboard = achievementService.getLeaderboard(category, limit);
    res.json(leaderboard);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
