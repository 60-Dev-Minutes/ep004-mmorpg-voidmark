const express = require('express');
const ships = require('../data/ships');
const security = require('../middleware/security');
const playerService = require('../services/playerService');
const questService = require('../services/questService');
const worldService = require('../services/worldService');
const onboardingService = require('../services/onboardingService');
const achievementService = require('../services/achievementService');
const dbPersistenceService = require('../services/dbPersistenceService');
const { fireAndForget } = require('../services/persist');
const { broadcastShot } = require('../realtime/delivery');
const { requireAccount, parseCharacterId, parseOptionalCharacter } = require('./access');

const router = express.Router();

router.get('/ships/catalog', (_req, res) => {
  res.json({ ships });
});

router.post('/ships/buy', requireAccount, (req, res) => {
  try {
    const { characterId } = parseCharacterId(req, req.body?.characterId);
    playerService.refitShip(characterId, req.body);
    fireAndForget(dbPersistenceService.saveCharacter(characterId));
    res.json({ character: playerService.summarizeCharacter(characterId) });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});
router.get('/weapons/catalog', requireAccount, (_req, res) => {
  res.json({ weapons: playerService.getWeaponCatalog() });
});

router.get('/onboarding', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.query.characterId);
    const onboarding = onboardingService.getOnboardingState(character.characterId);
    res.json({ characterId: character.characterId, onboarding });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/onboarding/practice', requireAccount, (req, res) => {
  try {
    const { characterId } = parseCharacterId(req, req.body?.characterId);
    onboardingService.setPractice(characterId, req.body?.mode);
    res.json({ character: playerService.summarizeCharacter(characterId) });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/ships/upgrade-skill', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const skillKey = security.validateStringLength(req.body?.skillKey, 30, 'Skill key');
    const shipProgress = playerService.upgradeShipSkill(character.characterId, skillKey);
    fireAndForget(dbPersistenceService.saveCharacter(character.characterId));

    res.json({
      skillKey: skillKey.toLowerCase(),
      shipProgress,
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get('/modules/catalog', requireAccount, (_req, res) => {
  res.json({ modules: playerService.getModuleCatalog() });
});

router.post('/modules/buy', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const nav = playerService.getNavigation(character.characterId);
    if (!nav || !nav.docked || nav.dockedNodeType !== 'station') {
      throw new Error('You must dock at a station to buy modules.');
    }
    const moduleCode = security.validateStringLength(req.body?.moduleCode, 60, 'Module code');
    const result = playerService.buyModule(character.characterId, moduleCode);
    fireAndForget(dbPersistenceService.saveCharacter(character.characterId));
    res.json({
      ...result,
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/modules/remove', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const moduleCode = security.validateStringLength(req.body?.moduleCode, 60, 'Module code');
    const result = playerService.removeModule(character.characterId, moduleCode);
    fireAndForget(dbPersistenceService.saveCharacter(character.characterId));
    res.json({
      ...result,
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/actions/scan', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const result = worldService.scanNode(character.characterId);
    const newAchievements = achievementService.checkAchievements(character.characterId);
    fireAndForget(dbPersistenceService.saveCharacter(character.characterId));
    for (const update of result.questUpdates || []) {
      fireAndForget(dbPersistenceService.saveQuestInstance(update.questInstanceId));
    }
    res.json({
      scan: result,
      newAchievements: newAchievements.length ? newAchievements : undefined,
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/quests/abandon', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const questInstanceId = security.validatePositiveInt(req.body?.questInstanceId, 'Quest instance ID');
    const result = questService.abandonQuest(character.characterId, questInstanceId);
    fireAndForget(dbPersistenceService.saveQuestInstance(questInstanceId));
    res.json({
      ...result,
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});
router.get('/world', requireAccount, (req, res) => {
  try {
    const character = parseOptionalCharacter(req, req.query.characterId);
    const fallbackCharacter =
      character || playerService.getCharactersForAccount(req.account.accountId)[0] || null;
    const snapshot = worldService.getWorldSnapshot(fallbackCharacter?.characterId || null);
    res.json(snapshot);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/actions/move', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const nodeCode = security.validateStringLength(req.body?.nodeCode, 60, 'Node code');
    const travel = worldService.moveCharacterToNode(character.characterId, nodeCode);
    res.json({
      autopilotTo: travel.node.code,
      sectorCode: travel.sectorCode,
      etaSeconds: travel.etaSeconds,
      world: worldService.getWorldSnapshot(character.characterId),
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/actions/dock', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const node = worldService.dockAtNearestNode(character.characterId);
    res.json({
      dockedAt: node.code,
      world: worldService.getWorldSnapshot(character.characterId),
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/actions/mine', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const resourceCode = security.validateStringLength(req.body?.resourceCode, 60, 'Resource code');
    const result = worldService.mineAtCurrentLocation(character.characterId, resourceCode);
    const questUpdates = questService.applyMiningProgress(
      character.characterId,
      result.resourceCode,
      result.amount,
    );
    const newAchievements = achievementService.checkAchievements(character.characterId);
    fireAndForget(dbPersistenceService.saveInventory(character.characterId));
    for (const update of questUpdates) {
      fireAndForget(dbPersistenceService.saveQuestInstance(update.questInstanceId));
    }

    res.json({
      mining: result,
      questUpdates,
      newAchievements: newAchievements.length ? newAchievements : undefined,
      world: worldService.getWorldSnapshot(character.characterId),
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/actions/jump-sector', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const targetSectorCode = security.validateStringLength(req.body?.sectorCode, 30, 'Sector code');
    const jump = worldService.jumpSector(character.characterId, targetSectorCode);
    const newAchievements = achievementService.checkAchievements(character.characterId);
    res.json({
      jump,
      newAchievements: newAchievements.length ? newAchievements : undefined,
      world: worldService.getWorldSnapshot(character.characterId),
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/actions/fire', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const weaponCode = security.validateStringLength(req.body?.weaponCode, 60, 'Weapon code');
    const targetCode = security.validateStringLength(req.body?.targetCode, 60, 'Target code');
    const fire = worldService.fireWeapon(character.characterId, {
      weaponCode,
      targetCode,
    });
    broadcastShot(character.characterId, fire);
    const newAchievements = achievementService.checkAchievements(character.characterId);
    res.json({
      fire,
      newAchievements: newAchievements.length ? newAchievements : undefined,
      world: worldService.getWorldSnapshot(character.characterId),
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
