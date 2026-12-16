const state = {
  accounts: new Map(),
  accountsByEmail: new Map(),
  accountsByUsername: new Map(),
  sessions: new Map(),
  characters: new Map(),
  charactersByAccount: new Map(),
  questInstances: new Map(),
  questsByCharacter: new Map(),
  runtimeByCharacter: new Map(),
  activeConnections: new Map(),
  marketListings: new Map(),
  chatMessages: [],
  planetOwnershipByNode: new Map(),
  planetEconomy: new Map(),
  discoveredPlanetsByAccount: new Map(),
  chatChannelsByCharacter: new Map(),
  clans: new Map(),
  clanInvites: new Map(),
  factionReputation: new Map(),
  worldEvents: [],
  dailyMissions: null,
  dailyCompletions: new Map(),
  loginStreaks: new Map(),
  nextAccountId: 1,
  nextCharacterId: 1,
  nextQuestInstanceId: 1,
  nextMarketListingId: 1,
  nextChatMessageId: 1,
  nextClanId: 1,
  nextClanInviteId: 1
};

function createAccountId() {
  const id = state.nextAccountId;
  state.nextAccountId += 1;
  return id;
}

function createCharacterId() {
  const id = state.nextCharacterId;
  state.nextCharacterId += 1;
  return id;
}

function createQuestInstanceId() {
  const id = state.nextQuestInstanceId;
  state.nextQuestInstanceId += 1;
  return id;
}

function createMarketListingId() {
  const id = state.nextMarketListingId;
  state.nextMarketListingId += 1;
  return id;
}

function createChatMessageId() {
  const id = state.nextChatMessageId;
  state.nextChatMessageId += 1;
  return id;
}

function createClanId() {
  const id = state.nextClanId;
  state.nextClanId += 1;
  return id;
}

function createClanInviteId() {
  const id = state.nextClanInviteId;
  state.nextClanInviteId += 1;
  return id;
}

function resetState() {
  state.accounts = new Map();
  state.accountsByEmail = new Map();
  state.accountsByUsername = new Map();
  state.sessions = new Map();
  state.characters = new Map();
  state.charactersByAccount = new Map();
  state.questInstances = new Map();
  state.questsByCharacter = new Map();
  state.runtimeByCharacter = new Map();
  state.activeConnections = new Map();
  state.marketListings = new Map();
  state.chatMessages = [];
  state.planetOwnershipByNode = new Map();
  state.planetEconomy = new Map();
  state.discoveredPlanetsByAccount = new Map();
  state.chatChannelsByCharacter = new Map();
  state.clans = new Map();
  state.clanInvites = new Map();
  state.factionReputation = new Map();
  state.worldEvents = [];
  state.dailyMissions = null;
  state.dailyCompletions = new Map();
  state.loginStreaks = new Map();
  state.nextAccountId = 1;
  state.nextCharacterId = 1;
  state.nextQuestInstanceId = 1;
  state.nextMarketListingId = 1;
  state.nextChatMessageId = 1;
  state.nextClanId = 1;
  state.nextClanInviteId = 1;
}

module.exports = {
  state,
  createAccountId,
  createCharacterId,
  createQuestInstanceId,
  createMarketListingId,
  createChatMessageId,
  createClanId,
  createClanInviteId,
  resetState
};
