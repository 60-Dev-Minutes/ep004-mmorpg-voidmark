const { state } = require('./store');
const playerService = require('./playerService');

const FACTIONS = ['AURORA_LEAGUE', 'IRON_SYNDICATE', 'OUTLAND_COLLECTIVE'];

const FACTION_DISPLAY_NAMES = {
  AURORA_LEAGUE: 'Aurora League',
  IRON_SYNDICATE: 'Iron Syndicate',
  OUTLAND_COLLECTIVE: 'Outland Collective'
};

const FACTION_DESCRIPTIONS = {
  AURORA_LEAGUE: 'Explorers & scientists. Bonus: +15% mining yield.',
  IRON_SYNDICATE: 'Military & industrial. Bonus: +15% combat damage.',
  OUTLAND_COLLECTIVE: 'Traders & smugglers. Bonus: +15% trade prices.'
};

// Reputation thresholds
const REP_LEVELS = [
  { name: 'HOSTILE', min: -Infinity, max: -500 },
  { name: 'UNFRIENDLY', min: -499, max: -100 },
  { name: 'NEUTRAL', min: -99, max: 99 },
  { name: 'FRIENDLY', min: 100, max: 499 },
  { name: 'ALLIED', min: 500, max: Infinity }
];

const DEFAULT_OWN_FACTION_REP = 500;
const DEFAULT_OTHER_FACTION_REP = 0;

// Reputation change amounts
const REP_KILL_HOSTILE = -20;     // rep with the killed hostile's faction
const REP_KILL_OPPOSING = 10;     // rep with factions opposing the killed hostile
const REP_QUEST_COMPLETE = 15;    // rep with quest-giver faction (own faction)
const REP_TRADE_AT_STATION = 2;   // rep with faction when trading at their station

// Faction bonus multiplier (applied when ALLIED)
const FACTION_BONUS = 0.15;

function getRepLevel(repValue) {
  const value = Number(repValue || 0);
  for (const level of REP_LEVELS) {
    if (value >= level.min && value <= level.max) {
      return level.name;
    }
  }
  return 'NEUTRAL';
}

function ensureReputation(characterId) {
  if (!state.factionReputation) {
    state.factionReputation = new Map();
  }

  if (state.factionReputation.has(characterId)) {
    return state.factionReputation.get(characterId);
  }

  const character = playerService.getCharacter(characterId);
  if (!character) {
    return null;
  }

  const rep = {};
  for (const faction of FACTIONS) {
    if (faction === character.faction) {
      rep[faction] = DEFAULT_OWN_FACTION_REP;
    } else {
      rep[faction] = DEFAULT_OTHER_FACTION_REP;
    }
  }

  state.factionReputation.set(characterId, rep);
  return rep;
}

function getReputation(characterId) {
  return ensureReputation(characterId);
}

function getReputationSummary(characterId) {
  const rep = ensureReputation(characterId);
  if (!rep) {
    return null;
  }

  const character = playerService.getCharacter(characterId);
  if (!character) {
    return null;
  }

  const factions = FACTIONS.map((faction) => {
    const value = rep[faction] || 0;
    const level = getRepLevel(value);
    return {
      faction,
      displayName: FACTION_DISPLAY_NAMES[faction],
      description: FACTION_DESCRIPTIONS[faction],
      value,
      level,
      isOwn: faction === character.faction
    };
  });

  return {
    characterFaction: character.faction,
    factions,
    bonuses: getActiveBonuses(characterId)
  };
}

function changeReputation(characterId, faction, amount) {
  const rep = ensureReputation(characterId);
  if (!rep || !FACTIONS.includes(faction)) {
    return;
  }

  rep[faction] = Math.max(-1000, Math.min(1000, (rep[faction] || 0) + amount));
}

function onHostileKilled(characterId, hostileFaction) {
  if (!hostileFaction || !FACTIONS.includes(hostileFaction)) {
    return;
  }

  // Lose rep with the killed hostile's faction
  changeReputation(characterId, hostileFaction, REP_KILL_HOSTILE);

  // Gain rep with the opposing factions
  for (const faction of FACTIONS) {
    if (faction !== hostileFaction) {
      changeReputation(characterId, faction, REP_KILL_OPPOSING);
    }
  }
}

function onQuestCompleted(characterId) {
  const character = playerService.getCharacter(characterId);
  if (!character) {
    return;
  }

  // Quest completion gives rep with your own faction
  changeReputation(characterId, character.faction, REP_QUEST_COMPLETE);
}

function onTradeAtStation(characterId, stationFaction) {
  if (!stationFaction || !FACTIONS.includes(stationFaction)) {
    // If no faction on station, give rep to own faction
    const character = playerService.getCharacter(characterId);
    if (character) {
      changeReputation(characterId, character.faction, REP_TRADE_AT_STATION);
    }
    return;
  }

  changeReputation(characterId, stationFaction, REP_TRADE_AT_STATION);
}

function getActiveBonuses(characterId) {
  const character = playerService.getCharacter(characterId);
  if (!character) {
    return { mining: 1, damage: 1, trade: 1 };
  }

  const rep = ensureReputation(characterId);
  if (!rep) {
    return { mining: 1, damage: 1, trade: 1 };
  }

  const ownFaction = character.faction;
  const ownLevel = getRepLevel(rep[ownFaction] || 0);

  const bonuses = { mining: 1, damage: 1, trade: 1 };

  if (ownLevel === 'ALLIED') {
    switch (ownFaction) {
      case 'AURORA_LEAGUE':
        bonuses.mining = 1 + FACTION_BONUS;
        break;
      case 'IRON_SYNDICATE':
        bonuses.damage = 1 + FACTION_BONUS;
        break;
      case 'OUTLAND_COLLECTIVE':
        bonuses.trade = 1 + FACTION_BONUS;
        break;
    }
  }

  return bonuses;
}

function getFactionMiningMultiplier(characterId) {
  return getActiveBonuses(characterId).mining;
}

function getFactionDamageMultiplier(characterId) {
  return getActiveBonuses(characterId).damage;
}

function getFactionTradeMultiplier(characterId) {
  return getActiveBonuses(characterId).trade;
}

module.exports = {
  FACTIONS,
  FACTION_DISPLAY_NAMES,
  FACTION_DESCRIPTIONS,
  REP_LEVELS,
  DEFAULT_OWN_FACTION_REP,
  DEFAULT_OTHER_FACTION_REP,
  REP_KILL_HOSTILE,
  REP_KILL_OPPOSING,
  REP_QUEST_COMPLETE,
  REP_TRADE_AT_STATION,
  FACTION_BONUS,
  getRepLevel,
  ensureReputation,
  getReputation,
  getReputationSummary,
  changeReputation,
  onHostileKilled,
  onQuestCompleted,
  onTradeAtStation,
  getActiveBonuses,
  getFactionMiningMultiplier,
  getFactionDamageMultiplier,
  getFactionTradeMultiplier
};
