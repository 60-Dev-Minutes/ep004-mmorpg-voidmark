const dbService = require('./dbService');
const { state, resetState } = require('./store');

const SNAPSHOT_KEY = 'main';

function mapToEntries(map) {
  return Array.from(map.entries());
}

function mapToEntriesWithSetValues(map) {
  return Array.from(map.entries()).map(([key, setValue]) => [key, Array.from(setValue || [])]);
}

function entriesToMap(entries, { numericKey = false } = {}) {
  const next = new Map();
  for (const [key, value] of entries || []) {
    const normalizedKey = numericKey ? Number(key) : key;
    next.set(normalizedKey, value);
  }
  return next;
}

function entriesToMapWithSetValues(entries, { numericKey = false, numericSetValues = false } = {}) {
  const next = new Map();
  for (const [key, values] of entries || []) {
    const normalizedKey = numericKey ? Number(key) : key;
    const setValues = Array.isArray(values) ? values : [];
    next.set(
      normalizedKey,
      new Set(
        numericSetValues
          ? setValues.map((value) => Number(value))
          : setValues
      )
    );
  }
  return next;
}

function serializeState() {
  return {
    version: 2,
    savedAt: Date.now(),
    counters: {
      nextClanId: state.nextClanId,
      nextClanInviteId: state.nextClanInviteId,
      nextAccountId: state.nextAccountId,
      nextCharacterId: state.nextCharacterId,
      nextQuestInstanceId: state.nextQuestInstanceId,
      nextMarketListingId: state.nextMarketListingId,
      nextChatMessageId: state.nextChatMessageId
    },
    maps: {
      accounts: mapToEntries(state.accounts),
      accountsByEmail: mapToEntries(state.accountsByEmail),
      accountsByUsername: mapToEntries(state.accountsByUsername),
      sessions: mapToEntries(state.sessions),
      characters: mapToEntries(state.characters),
      charactersByAccount: mapToEntriesWithSetValues(state.charactersByAccount),
      questInstances: mapToEntries(state.questInstances),
      questsByCharacter: mapToEntriesWithSetValues(state.questsByCharacter),
      runtimeByCharacter: mapToEntries(state.runtimeByCharacter),
      marketListings: mapToEntries(state.marketListings),
      planetOwnershipByNode: mapToEntries(state.planetOwnershipByNode),
      discoveredPlanetsByAccount: mapToEntriesWithSetValues(state.discoveredPlanetsByAccount),
      chatChannelsByCharacter: mapToEntries(state.chatChannelsByCharacter),
      clans: mapToEntries(state.clans),
      clanInvites: mapToEntries(state.clanInvites),
      factionReputation: mapToEntries(state.factionReputation),
      planetEconomy: mapToEntries(state.planetEconomy),
      loginStreaks: mapToEntries(state.loginStreaks),
      dailyCompletions: Array.from(state.dailyCompletions, ([id, value]) =>
        [id, { ...value, completed: [...value.completed] }])
    },
    arrays: {
      chatMessages: Array.isArray(state.chatMessages) ? state.chatMessages : []
    }
  };
}

function restoreState(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') {
    return false;
  }

  resetState();

  const maps = snapshot.maps || {};
  const counters = snapshot.counters || {};
  const arrays = snapshot.arrays || {};

  state.accounts = entriesToMap(maps.accounts || [], { numericKey: true });
  state.accountsByEmail = entriesToMap(maps.accountsByEmail || []);
  state.accountsByUsername = entriesToMap(maps.accountsByUsername || []);
  state.sessions = entriesToMap(maps.sessions || []);
  state.characters = entriesToMap(maps.characters || [], { numericKey: true });
  state.charactersByAccount = entriesToMapWithSetValues(maps.charactersByAccount || [], {
    numericKey: true,
    numericSetValues: true
  });
  state.questInstances = entriesToMap(maps.questInstances || [], { numericKey: true });
  state.questsByCharacter = entriesToMapWithSetValues(maps.questsByCharacter || [], {
    numericKey: true,
    numericSetValues: true
  });
  state.runtimeByCharacter = entriesToMap(maps.runtimeByCharacter || [], { numericKey: true });
  state.marketListings = entriesToMap(maps.marketListings || [], { numericKey: true });
  state.planetOwnershipByNode = entriesToMap(maps.planetOwnershipByNode || []);
  state.discoveredPlanetsByAccount = entriesToMapWithSetValues(maps.discoveredPlanetsByAccount || [], {
    numericKey: true
  });
  state.chatChannelsByCharacter = entriesToMap(maps.chatChannelsByCharacter || [], { numericKey: true });
  state.clans = entriesToMap(maps.clans || []);
  state.nextClanId = counters.nextClanId || 1 + Math.max(0, ...[...state.clans.values()].map(c => c.clanId || 0));
  state.nextClanInviteId = counters.nextClanInviteId || 1;
  for (const key of ['clanInvites', 'factionReputation', 'planetEconomy', 'loginStreaks', 'dailyCompletions']) {
    state[key] = entriesToMap(maps[key]);
  }
  for (const entry of state.dailyCompletions.values()) entry.completed = new Set(entry.completed);
  state.chatMessages = Array.isArray(arrays.chatMessages) ? arrays.chatMessages : [];

  state.nextAccountId = Math.max(1, Number(counters.nextAccountId || 1));
  state.nextCharacterId = Math.max(1, Number(counters.nextCharacterId || 1));
  state.nextQuestInstanceId = Math.max(1, Number(counters.nextQuestInstanceId || 1));
  state.nextMarketListingId = Math.max(1, Number(counters.nextMarketListingId || 1));
  state.nextChatMessageId = Math.max(1, Number(counters.nextChatMessageId || 1));

  return true;
}

async function loadFromDatabase() {
  if (!dbService.isEnabled()) {
    return false;
  }

  const result = await dbService.query(
    `SELECT payload FROM game_state_snapshots WHERE snapshot_key = $1 LIMIT 1`,
    [SNAPSHOT_KEY]
  );

  const payload = result.rows?.[0]?.payload || null;
  if (!payload) {
    return false;
  }

  return restoreState(payload);
}

// The complete checkpoint keeps flight and economy changes from the same tick together.
// Accounts and sessions can be newer than that tick, so merge those tables after restore.
async function restoreGame(tables) {
  const result = await dbService.query('SELECT payload FROM game_state_snapshots WHERE snapshot_key = $1', [SNAPSHOT_KEY]);
  const snapshot = result.rows[0]?.payload;
  if (snapshot?.version === 2) {
    restoreState(snapshot);
    const nextAccount = state.nextAccountId;
    await tables.loadAllAccounts();
    await tables.loadAllSessions();
    state.nextAccountId = Math.max(nextAccount, state.nextAccountId);
    return;
  }
  if (snapshot && snapshot.version !== 1) throw new Error('Unsupported save format.');
  const normalized = await tables.loadAllState();
  if (!snapshot) return;
  if (!normalized) {
    restoreState(snapshot);
  } else {
    // Version 1 stored more detail in the backup than in the pilot tables.
    const savedRuntime = new Map(snapshot.maps.runtimeByCharacter);
    for (const [id, old] of snapshot.maps.characters) {
      const pilot = state.characters.get(id);
      if (pilot?.accountId !== old.accountId || !savedRuntime.has(id)) continue;
      const rt = state.runtimeByCharacter.get(id);
      const saved = savedRuntime.get(id);
      for (const key of ['onboarding','stats','combat','safety','modules','crew','shipProgress','deaths']) {
        if (saved[key] != null) rt[key] = saved[key];
      }
      if (pilot.sectorCode === old.sectorCode && saved.navigation) {
        rt.navigation = saved.navigation;
        pilot.locationNode = old.locationNode;
      }
      if (Number.isFinite(old.coin)) pilot.coin = old.coin;
    }
    state.discoveredPlanetsByAccount = entriesToMapWithSetValues(snapshot.maps.discoveredPlanetsByAccount);
    state.chatMessages = snapshot.arrays?.chatMessages || [];
    state.nextChatMessageId = snapshot.counters.nextChatMessageId || 1;
  }
  for (const pilot of state.characters.values()) pilot.coin ??= pilot.credits ?? 500;
}

async function saveToDatabase() {
  if (!dbService.isEnabled()) {
    return false;
  }

  const payload = serializeState();
  await dbService.query(
    `
      INSERT INTO game_state_snapshots (snapshot_key, payload, updated_at)
      VALUES ($1, $2::jsonb, NOW())
      ON CONFLICT (snapshot_key)
      DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()
    `,
    [SNAPSHOT_KEY, JSON.stringify(payload)]
  );

  return true;
}

module.exports = {
  restoreGame,
  serializeState,
  restoreState,
  loadFromDatabase,
  saveToDatabase
};
