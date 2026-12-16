const fs = require('fs');
const path = require('path');
const { state, createQuestInstanceId } = require('./store');
const membershipService = require('./membershipService');
const playerService = require('./playerService');
const onboardingService = require('./onboardingService');
const achievementService = require('./achievementService');
const factionService = require('./factionService');

const templateFile = path.join(__dirname, '../../db/quest_templates.json');
const templatePayload = JSON.parse(fs.readFileSync(templateFile, 'utf8'));
const templates = templatePayload.templates || [];

const templateByCode = new Map();
for (const template of templates) {
  templateByCode.set(template.templateCode, template);
}

const implementedTypes = new Set(['MINING', 'DELIVERY', 'BOUNTY', 'SCAN', 'ESCORT']);

function serializeQuestInstance(instance) {
  return {
    questInstanceId: instance.questInstanceId,
    isDaily: Boolean(instance.isDaily),
    templateCode: instance.templateCode,
    questType: instance.questType,
    displayName: instance.displayName,
    description: instance.description,
    status: instance.status,
    tier: instance.tier,
    objectives: instance.objectives,
    rewards: instance.rewards,
    acceptedAt: instance.acceptedAt,
    completedAt: instance.completedAt || null
  };
}

function getActiveQuests(characterId) {
  const ids = state.questsByCharacter.get(characterId);
  if (!ids) {
    return [];
  }

  const list = [];
  for (const questId of ids.values()) {
    const instance = state.questInstances.get(questId);
    if (instance && instance.status === 'ACCEPTED') {
      list.push(serializeQuestInstance(instance));
    }
  }

  return list;
}

function getAvailableTemplatesForCharacter(character) {
  return templates
    .filter((template) => implementedTypes.has(template.questType))
    .filter((template) => character.level >= template.minLevel && character.level <= template.maxLevel)
    .map((template) => ({
      templateCode: template.templateCode,
      questType: template.questType,
      displayName: template.displayName,
      description: template.description,
      tier: template.tier,
      objectives: template.objectives,
      rewards: template.rewards,
      minLevel: template.minLevel,
      maxLevel: template.maxLevel,
      cooldownSeconds: template.cooldownSeconds
    }));
}

function acceptQuest(account, character, templateCode) {
  if (!onboardingService.isTutorialComplete(character.characterId)) {
    throw new Error('Complete onboarding tutorial (levels 1-3) before accepting open contracts.');
  }

  const template = templateByCode.get(templateCode);
  if (!template) {
    throw new Error('Quest template not found.');
  }

  if (!implementedTypes.has(template.questType)) {
    throw new Error('Quest type is not yet implemented in this build.');
  }

  if (character.level < template.minLevel || character.level > template.maxLevel) {
    throw new Error('Character level is outside quest requirements.');
  }

  const activeQuests = getActiveQuests(character.characterId).filter(q => !q.isDaily);
  const entitlement = membershipService.getEntitlements(account);
  if (activeQuests.length >= entitlement.activeQuestLimit) {
    throw new Error(`Active quest limit reached for ${membershipService.getTier(account)} tier.`);
  }

  const duplicate = activeQuests.some((quest) => quest.templateCode === templateCode);
  if (duplicate) {
    throw new Error('Quest already active.');
  }

  // For ESCORT quests, check if player already has an escort NPC
  if (template.questType === 'ESCORT') {
    const existingEscort = playerService.getEscortNpc(character.characterId);
    if (existingEscort && existingEscort.alive) {
      throw new Error('You already have an active escort mission. Complete or abandon it first.');
    }
  }

  const objectives = template.objectives.map((objective) => ({
    ...objective,
    current: 0,
    complete: false
  }));

  const instance = {
    questInstanceId: createQuestInstanceId(),
    characterId: character.characterId,
    templateCode: template.templateCode,
    questType: template.questType,
    displayName: template.displayName,
    description: template.description,
    tier: template.tier,
    objectives,
    rewards: template.rewards,
    status: 'ACCEPTED',
    acceptedAt: Date.now(),
    completedAt: null
  };

  state.questInstances.set(instance.questInstanceId, instance);

  let set = state.questsByCharacter.get(character.characterId);
  if (!set) {
    set = new Set();
    state.questsByCharacter.set(character.characterId, set);
  }
  set.add(instance.questInstanceId);

  character.activeQuestIds.push(instance.questInstanceId);

  // Spawn escort NPC for ESCORT quests
  if (template.questType === 'ESCORT') {
    const escortHp = 60 + template.tier * 20;
    playerService.spawnEscortNpc(character.characterId, { hp: escortHp, destination: null });
  }

  return serializeQuestInstance(instance);
}

function applyMiningProgress(characterId, resourceCode, amount) {
  const ids = state.questsByCharacter.get(characterId);
  if (!ids) {
    return [];
  }

  const updates = [];
  for (const questId of ids.values()) {
    const instance = state.questInstances.get(questId);
    if (!instance || instance.status !== 'ACCEPTED' || instance.questType !== 'MINING') {
      continue;
    }

    let changed = false;
    for (const objective of instance.objectives) {
      if (objective.kind !== 'mine') {
        continue;
      }
      if (objective.resource !== resourceCode) {
        continue;
      }
      const next = Math.min(objective.amount, objective.current + amount);
      if (next !== objective.current) {
        objective.current = next;
        objective.complete = objective.current >= objective.amount;
        changed = true;
      }
    }

    if (changed) {
      updates.push(serializeQuestInstance(instance));
    }
  }

  return updates;
}

function applyBountyProgress(characterId, hostileType, count = 1) {
  const ids = state.questsByCharacter.get(characterId);
  if (!ids) {
    return [];
  }

  const updates = [];
  for (const questId of ids.values()) {
    const instance = state.questInstances.get(questId);
    if (!instance || instance.status !== 'ACCEPTED' || instance.questType !== 'BOUNTY') {
      continue;
    }

    let changed = false;
    for (const objective of instance.objectives) {
      if (objective.kind !== 'defeat') {
        continue;
      }
      if (objective.target !== hostileType) {
        continue;
      }
      const next = Math.min(objective.amount, objective.current + count);
      if (next !== objective.current) {
        objective.current = next;
        objective.complete = objective.current >= objective.amount;
        changed = true;
      }
    }

    if (changed) {
      updates.push(serializeQuestInstance(instance));
    }
  }

  return updates;
}

function applyScanProgress(characterId, sectorCode, nodeCode) {
  const ids = state.questsByCharacter.get(characterId);
  if (!ids) {
    return [];
  }

  const locationKey = `${sectorCode}:${nodeCode}`;
  const updates = [];
  for (const questId of ids.values()) {
    const instance = state.questInstances.get(questId);
    if (!instance || instance.status !== 'ACCEPTED' || instance.questType !== 'SCAN') {
      continue;
    }

    let changed = false;
    for (const objective of instance.objectives) {
      if (objective.kind !== 'scan') {
        continue;
      }
      if (objective.complete) {
        continue;
      }
      if (!objective.scannedKeys) {
        objective.scannedKeys = [];
      }
      if (objective.scannedKeys.includes(locationKey)) {
        continue;
      }
      objective.scannedKeys.push(locationKey);
      const next = Math.min(objective.amount, objective.current + 1);
      if (next !== objective.current) {
        objective.current = next;
        objective.complete = objective.current >= objective.amount;
        changed = true;
      }
    }

    if (changed) {
      updates.push(serializeQuestInstance(instance));
    }
  }

  return updates;
}

function applyEscortProgress(characterId, count = 1) {
  const ids = state.questsByCharacter.get(characterId);
  if (!ids) {
    return [];
  }

  const updates = [];
  for (const questId of ids.values()) {
    const instance = state.questInstances.get(questId);
    if (!instance || instance.status !== 'ACCEPTED' || instance.questType !== 'ESCORT') {
      continue;
    }

    let changed = false;
    for (const objective of instance.objectives) {
      if (objective.kind !== 'escort') {
        continue;
      }
      const next = Math.min(objective.amount, objective.current + count);
      if (next !== objective.current) {
        objective.current = next;
        objective.complete = objective.current >= objective.amount;
        changed = true;
      }
    }

    if (changed) {
      updates.push(serializeQuestInstance(instance));
    }
  }

  return updates;
}

function normalizeDeliveryObjective(characterId, objective) {
  const character = playerService.getCharacter(characterId);
  if (!character) {
    return false;
  }

  if (objective.kind !== 'deliver') {
    return false;
  }

  const atDestination =
    String(character.locationNode || '').toLowerCase().includes('station') ||
    String(character.locationNode || '').replaceAll('_', ' ').toLowerCase() === String(objective.destination || '').toLowerCase();

  if (!atDestination) {
    return false;
  }

  const available = playerService.getRuntime(characterId).inventory[objective.resource] || 0;
  if (available < objective.amount) {
    return false;
  }

  const removed = playerService.removeResource(characterId, objective.resource, objective.amount);
  if (!removed) {
    return false;
  }

  objective.current = objective.amount;
  objective.complete = true;
  return true;
}

function isQuestComplete(instance) {
  return instance.objectives.every((objective) => objective.complete);
}

function applyReward(characterId, questInstance) {
  const runtime = playerService.getRuntime(characterId);
  const templateCode = questInstance.templateCode;
  const previousCount = runtime.completedTemplateCounts[templateCode] || 0;
  const repeatPenalty = previousCount >= 3 ? 0.8 : 1;

  const coin = Math.floor((questInstance.rewards.coin || 0) * repeatPenalty);
  const xp = questInstance.rewards.xp || 0;
  const shipXp = Math.max(10, Math.floor(xp * 0.65));

  playerService.addCoin(characterId, coin);
  playerService.addXp(characterId, xp);
  playerService.addShipXp(characterId, shipXp);

  runtime.completedTemplateCounts[templateCode] = previousCount + 1;
  runtime.totalQuestsCompleted += 1;

  return { coin, xp, shipXp, repeatPenalty };
}

function checkEscortQuestFailure(characterId) {
  const escort = playerService.getEscortNpc(characterId);
  if (!escort || escort.alive) return [];

  // Escort died -- fail all active ESCORT quests
  const ids = state.questsByCharacter.get(characterId);
  if (!ids) return [];

  const character = playerService.getCharacter(characterId);
  if (!character) return [];

  const failed = [];
  for (const questId of ids.values()) {
    const instance = state.questInstances.get(questId);
    if (!instance || instance.status !== 'ACCEPTED' || instance.questType !== 'ESCORT') continue;

    instance.status = 'FAILED';
    instance.completedAt = Date.now();
    character.activeQuestIds = character.activeQuestIds.filter((id) => id !== questId);
    failed.push(serializeQuestInstance(instance));
  }

  // Clear the dead escort
  playerService.clearEscort(characterId);
  return failed;
}

function abandonQuest(characterId, questInstanceId) {
  const character = playerService.getCharacter(characterId);
  if (!character) {
    throw new Error('Character not found.');
  }

  const instance = state.questInstances.get(questInstanceId);
  if (!instance || instance.characterId !== characterId) {
    throw new Error('Quest not found.');
  }

  if (instance.status !== 'ACCEPTED') {
    throw new Error('Quest is not active.');
  }

  instance.status = 'ABANDONED';
  instance.completedAt = Date.now();
  character.activeQuestIds = character.activeQuestIds.filter((id) => id !== questInstanceId);

  // Clean up escort NPC if abandoning an ESCORT quest
  if (instance.questType === 'ESCORT') {
    playerService.clearEscort(characterId);
  }

  return { quest: serializeQuestInstance(instance) };
}

function completeQuest(characterId, questInstanceId) {
  const character = playerService.getCharacter(characterId);
  if (!character) {
    throw new Error('Character not found.');
  }

  const instance = state.questInstances.get(questInstanceId);
  if (!instance || instance.characterId !== characterId) {
    throw new Error('Quest not found.');
  }

  if (instance.status !== 'ACCEPTED') {
    throw new Error('Quest is not active.');
  }

  if (instance.isDaily) throw new Error("Complete daily missions via the daily board.");
  // For ESCORT quests, check that the escort NPC is still alive
  if (instance.questType === 'ESCORT') {
    const escort = playerService.getEscortNpc(characterId);
    if (!escort || !escort.alive) {
      throw new Error('Escort NPC was destroyed. Quest failed.');
    }
  }

  for (const objective of instance.objectives) {
    if (objective.kind === 'deliver' && !objective.complete) {
      normalizeDeliveryObjective(characterId, objective);
    }
  }

  if (!isQuestComplete(instance)) {
    throw new Error('Quest objectives are not complete.');
  }

  const rewardsGranted = applyReward(characterId, instance);
  instance.status = 'COMPLETED';
  instance.completedAt = Date.now();
  achievementService.recordQuestCompleted(characterId, instance.questType);
  factionService.onQuestCompleted(characterId);

  character.activeQuestIds = character.activeQuestIds.filter((id) => id !== questInstanceId);

  // Clean up escort NPC on quest completion
  if (instance.questType === 'ESCORT') {
    playerService.clearEscort(characterId);
  }

  return {
    quest: serializeQuestInstance(instance),
    rewardsGranted,
    character: playerService.summarizeCharacter(characterId)
  };
}

module.exports = {
  implementedTypes,
  getAvailableTemplatesForCharacter,
  getActiveQuests,
  normalizeDeliveryObjective,
  acceptQuest,
  abandonQuest,
  applyMiningProgress,
  applyBountyProgress,
  applyScanProgress,
  applyEscortProgress,
  checkEscortQuestFailure,
  completeQuest
};
