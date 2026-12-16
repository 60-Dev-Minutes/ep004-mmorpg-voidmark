const playerService = require('./playerService');

const { minedUnits: TUTORIAL_MINING_TARGET, soldUnits: TUTORIAL_SELL_TARGET } = require('../data/training.json');

const LEVEL_MILESTONES = [
  { level: 4, key: 'sectorsVisited', required: 3, label: 'Explore 3 sectors' },
  { level: 5, key: 'hostilesDestroyed', required: 5, label: 'Destroy 5 hostiles' },
  { level: 6, key: 'minedUnits', required: 250, label: 'Mine 250 total resources' },
  { level: 7, key: 'marketListingsCreated', required: 1, label: 'Create first market listing' },
  { level: 8, key: 'chatMessagesSent', required: 3, label: 'Send 3 chat messages' },
  { level: 9, key: 'planetClaims', required: 1, label: 'Claim your first planet' },
  { level: 10, key: 'colonyUpgrades', required: 1, label: 'Upgrade a colony to level 2' }
];

function ensureOnboardingState(characterId) {
  const runtime = playerService.getRuntime(characterId);
  if (!runtime) {
    return null;
  }

  if (!runtime.onboarding || typeof runtime.onboarding !== 'object') {
    runtime.onboarding = {
      tutorialStage: 1,
      tutorialCompleted: false,
      dockedPlanets: 0,
      minedUnits: 0,
      soldUnits: 0,
      sectorsVisited: [],
      hostilesDestroyed: 0,
      marketListingsCreated: 0,
      chatMessagesSent: 0,
      planetClaims: 0,
      colonyUpgrades: 0
    };
  }

  if (!Array.isArray(runtime.onboarding.sectorsVisited)) {
    runtime.onboarding.sectorsVisited = [];
  }

  runtime.onboarding.tutorialStage = Math.max(1, Number(runtime.onboarding.tutorialStage || 1));
  runtime.onboarding.tutorialCompleted = Boolean(runtime.onboarding.tutorialCompleted);

  for (const key of [
    'dockedPlanets',
    'minedUnits',
    'soldUnits',
    'hostilesDestroyed',
    'marketListingsCreated',
    'chatMessagesSent',
    'planetClaims',
    'colonyUpgrades'
  ]) {
    runtime.onboarding[key] = Math.max(0, Number(runtime.onboarding[key] || 0));
  }

  return runtime.onboarding;
}

function advanceLessons(progress) {
  if (progress.tutorialCompleted || progress.tutorialStage >= 4) {
    progress.tutorialStage = 4;
    progress.tutorialCompleted = true;
    return;
  }
  if (progress.tutorialStage === 1 && progress.dockedPlanets > 0) progress.tutorialStage = 2;
  if (progress.tutorialStage === 2 && progress.minedUnits >= TUTORIAL_MINING_TARGET) progress.tutorialStage = 3;
  if (progress.tutorialStage === 3 && progress.soldUnits >= TUTORIAL_SELL_TARGET) {
    progress.tutorialStage = 4;
    progress.tutorialCompleted = true;
  }
}

// Old saves can have completion without the corresponding level unlock.
function reconcileTutorial(characterId) {
  const onboarding = ensureOnboardingState(characterId);
  const pilot = playerService.getCharacter(characterId);
  if (!onboarding || !pilot) return;
  advanceLessons(onboarding);
  while (pilot.level < onboarding.tutorialStage) {
    playerService.addXp(characterId, playerService.getLevelThreshold(pilot.level));
  }
}

function setPractice(characterId, mode) {
  const onboarding = ensureOnboardingState(characterId);
  if (!onboarding?.tutorialCompleted) throw new Error('Finish flight school before replaying it.');
  if (mode === 'end') {
    delete onboarding.practice;
    return;
  }
  if (mode !== 'start') throw new Error('Invalid practice mode.');
  if (onboarding.practice && !onboarding.practice.tutorialCompleted) return;
  onboarding.practice = {
    tutorialStage: 1, tutorialCompleted: false, dockedPlanets: 0, minedUnits: 0, soldUnits: 0
  };
}

function recordLesson(characterId, key, amount) {
  const onboarding = ensureOnboardingState(characterId);
  if (!onboarding) return null;
  const units = Math.max(0, Number(amount || 0));
  onboarding[key] += units;
  if (!onboarding.tutorialCompleted) reconcileTutorial(characterId);
  const practice = onboarding.practice;
  if (practice && !practice.tutorialCompleted) {
    practice[key] += units;
    advanceLessons(practice);
  }
  return onboarding;
}

function onDock(characterId, nodeType) {
  return recordLesson(characterId, 'dockedPlanets', String(nodeType).toLowerCase() === 'planet' ? 1 : 0);
}

function onMine(characterId, amount) {
  return recordLesson(characterId, 'minedUnits', amount);
}

function onSell(characterId, amount) {
  return recordLesson(characterId, 'soldUnits', amount);
}

function onSectorEntered(characterId, sectorCode) {
  const onboarding = ensureOnboardingState(characterId);
  if (!onboarding) {
    return null;
  }
  const normalized = String(sectorCode || '').trim().toUpperCase();
  if (normalized && !onboarding.sectorsVisited.includes(normalized)) {
    onboarding.sectorsVisited.push(normalized);
  }
  return onboarding;
}

function onHostileDestroyed(characterId) {
  const onboarding = ensureOnboardingState(characterId);
  if (!onboarding) {
    return null;
  }
  onboarding.hostilesDestroyed += 1;
  return onboarding;
}

function onMarketListingCreated(characterId) {
  const onboarding = ensureOnboardingState(characterId);
  if (!onboarding) {
    return null;
  }
  onboarding.marketListingsCreated += 1;
  return onboarding;
}

function onChatMessage(characterId) {
  const onboarding = ensureOnboardingState(characterId);
  if (!onboarding) {
    return null;
  }
  onboarding.chatMessagesSent += 1;
  return onboarding;
}

function onPlanetClaim(characterId) {
  const onboarding = ensureOnboardingState(characterId);
  if (!onboarding) {
    return null;
  }
  onboarding.planetClaims += 1;
  return onboarding;
}

function onColonyUpgrade(characterId) {
  const onboarding = ensureOnboardingState(characterId);
  if (!onboarding) {
    return null;
  }
  onboarding.colonyUpgrades += 1;
  return onboarding;
}

function isTutorialComplete(characterId) {
  const onboarding = ensureOnboardingState(characterId);
  return Boolean(onboarding?.tutorialCompleted);
}

function toLevelMilestones(onboarding) {
  return LEVEL_MILESTONES.map((milestone) => {
    const value =
      milestone.key === 'sectorsVisited'
        ? onboarding.sectorsVisited.length
        : Number(onboarding[milestone.key] || 0);

    return {
      level: milestone.level,
      objective: milestone.label,
      current: value,
      required: milestone.required,
      complete: value >= milestone.required
    };
  });
}

function getOnboardingState(characterId) {
  const onboarding = ensureOnboardingState(characterId);
  if (!onboarding) {
    return null;
  }

  const stageObjective =
    onboarding.tutorialStage === 1
      ? `Dock on any planet (${onboarding.dockedPlanets}/1)`
      : onboarding.tutorialStage === 2
        ? `Mine resources (${onboarding.minedUnits}/${TUTORIAL_MINING_TARGET})`
        : onboarding.tutorialStage === 3
          ? `Sell to a colony or station (${onboarding.soldUnits}/${TUTORIAL_SELL_TARGET})`
          : 'Tutorial complete';

  return {
    tutorialStage: onboarding.tutorialStage,
    tutorialCompleted: onboarding.tutorialCompleted,
    practice: onboarding.practice || null,
    objective: stageObjective,
    milestones: toLevelMilestones(onboarding)
  };
}

module.exports = {
  ensureOnboardingState,
  reconcileTutorial,
  setPractice,
  onDock,
  onMine,
  onSell,
  onSectorEntered,
  onHostileDestroyed,
  onMarketListingCreated,
  onChatMessage,
  onPlanetClaim,
  onColonyUpgrade,
  isTutorialComplete,
  getOnboardingState
};
