const fs = require('fs');
const path = require('path');
const dbService = require('./dbService');
const { state } = require('./store');
const worldData = require('../data/world');
const ships = require('../data/ships');

// Quest templates for reconstructing quest instances on load
const templatePayload = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../../db/quest_templates.json'), 'utf8')
);
const templateByCode = new Map((templatePayload.templates || []).map((t) => [t.templateCode, t]));

// Ship definitions for looking up hull/shield defaults on load
const shipByCode = new Map(ships.map((s) => [s.code, s]));

// -------------------------------------------------------------------------
// Internal helpers
// -------------------------------------------------------------------------

function nodeTypeForCode(nodeCode, sectorCode) {
  const sector = worldData.sectors.find((s) => s.code === sectorCode);
  if (!sector) return 'station';
  const node = (sector.nodes || []).find((n) => n.code === nodeCode);
  return node?.type || 'station';
}

function nodePositionForCode(nodeCode, sectorCode) {
  const sector = worldData.sectors.find((s) => s.code === sectorCode);
  if (!sector) return { x: 50, y: 50 };
  const node = (sector.nodes || []).find((n) => n.code === nodeCode);
  return { x: node?.x ?? 50, y: node?.y ?? 50 };
}

function createFreshRuntime(sectorCode, nodeCode) {
  const nodeType = nodeTypeForCode(nodeCode, sectorCode);
  const pos = nodePositionForCode(nodeCode, sectorCode);
  return {
    inventory: {},
    cargoUsed: 0,
    mineCooldownUntil: 0,
    moveCooldownUntil: 0,
    completedTemplateCounts: {},
    totalQuestsCompleted: 0,
    shipProgress: {
      level: 1,
      xp: 0,
      skillPoints: 0,
      skills: { mining: 0, engine: 0, fuel: 0 },
      distanceTravelled: 0,
      totalMined: 0
    },
    onboarding: {
      tutorialStage: 1,
      tutorialCompleted: false,
      dockedPlanets: 0,
      minedUnits: 0,
      soldUnits: 0,
      sectorsVisited: [sectorCode],
      hostilesDestroyed: 0,
      marketListingsCreated: 0,
      chatMessagesSent: 0,
      planetClaims: 0,
      colonyUpgrades: 0
    },
    safety: { newbieProtectionUntil: 0 },
    crew: 0,
    combat: {
      selectedWeaponCode: 'MINING_LASER',
      weaponCooldownUntil: {},
      shotsFired: 0,
      shotsHit: 0,
      kills: 0
    },
    navigation: {
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      thrustX: 0,
      thrustY: 0,
      autopilotNodeCode: null,
      docked: true,
      dockedNodeType: nodeType,
      fuel: 100,
      fuelMax: 100,
      lastUpdatedAt: Date.now()
    },
    lastActions: []
  };
}

// -------------------------------------------------------------------------
// Save functions (fire-and-forget safe: always check isEnabled first)
// -------------------------------------------------------------------------

async function saveAccount(account) {
  if (!dbService.isEnabled()) return;
  await dbService.query(
    `INSERT INTO accounts
       (account_id, email, username, password_hash, membership_tier,
        membership_expires_at, created_at, last_login_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (account_id) DO UPDATE SET
       email                 = EXCLUDED.email,
       username              = EXCLUDED.username,
       password_hash         = EXCLUDED.password_hash,
       membership_tier       = EXCLUDED.membership_tier,
       membership_expires_at = EXCLUDED.membership_expires_at,
       last_login_at         = EXCLUDED.last_login_at`,
    [
      account.accountId,
      account.email,
      account.username,
      account.passwordHash,
      account.membership?.tier || 'FREE',
      account.membership?.expiresAt ? new Date(account.membership.expiresAt) : null,
      new Date(account.createdAt),
      account.lastLoginAt ? new Date(account.lastLoginAt) : null
    ]
  );
}

async function saveSession(tokenHash, session) {
  if (!dbService.isEnabled()) return;
  await dbService.query(
    `INSERT INTO sessions (token_hash, account_id, expires_at)
     VALUES ($1,$2,$3)
     ON CONFLICT (token_hash) DO UPDATE SET
       expires_at = EXCLUDED.expires_at`,
    [tokenHash, session.accountId, new Date(session.expiresAt)]
  );
}

async function deleteSession(tokenHash) {
  if (!dbService.isEnabled()) return;
  await dbService.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
}

async function saveCharacter(characterId) {
  if (!dbService.isEnabled()) return;
  const character = state.characters.get(characterId);
  if (!character) return;
  const runtime = state.runtimeByCharacter.get(characterId);

  await dbService.query(
    `INSERT INTO characters
       (character_id, account_id, name, faction, level, experience,
        credits, sector_code, node_code, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     ON CONFLICT (character_id) DO UPDATE SET
       level       = EXCLUDED.level,
       experience  = EXCLUDED.experience,
       credits     = EXCLUDED.credits,
       sector_code = EXCLUDED.sector_code,
       node_code   = EXCLUDED.node_code`,
    [
      character.characterId,
      character.accountId,
      character.name,
      character.faction,
      character.level,
      character.xp || 0,
      character.coin,
      character.sectorCode,
      character.locationNode,
      new Date(character.createdAt)
    ]
  );

  // Save active ship + progress
  const activeShip = (character.ships || []).find((s) => s.isActive) || (character.ships || [])[0];
  if (activeShip && runtime) {
    const sp = runtime.shipProgress || {};
    const combat = runtime.combat || {};
    await dbService.query(
      `INSERT INTO character_ships
         (character_id, ship_code, skill_points, skill_mining, skill_engine, skill_fuel,
          ship_level, ship_xp, current_hull, current_shield,
          total_mined, distance_travelled, kills)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       ON CONFLICT (character_id) DO UPDATE SET
         ship_code          = EXCLUDED.ship_code,
         skill_points       = EXCLUDED.skill_points,
         skill_mining       = EXCLUDED.skill_mining,
         skill_engine       = EXCLUDED.skill_engine,
         skill_fuel         = EXCLUDED.skill_fuel,
         ship_level         = EXCLUDED.ship_level,
         ship_xp            = EXCLUDED.ship_xp,
         current_hull       = EXCLUDED.current_hull,
         current_shield     = EXCLUDED.current_shield,
         total_mined        = EXCLUDED.total_mined,
         distance_travelled = EXCLUDED.distance_travelled,
         kills              = EXCLUDED.kills`,
      [
        characterId,
        activeShip.shipCode,
        sp.skillPoints || 0,
        sp.skills?.mining || 0,
        sp.skills?.engine || 0,
        sp.skills?.fuel || 0,
        sp.level || 1,
        sp.xp || 0,
        activeShip.hull,
        activeShip.shield,
        sp.totalMined || 0,
        sp.distanceTravelled || 0,
        combat.kills || 0
      ]
    );
  }
}

async function saveInventory(characterId) {
  if (!dbService.isEnabled()) return;
  const runtime = state.runtimeByCharacter.get(characterId);
  if (!runtime) return;

  const entries = Object.entries(runtime.inventory || {}).filter(([, qty]) => qty > 0);
  const client = await dbService.getClient();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM character_inventory WHERE character_id = $1', [characterId]);
    for (const [resourceCode, quantity] of entries) {
      await client.query(
        'INSERT INTO character_inventory (character_id, resource_code, quantity) VALUES ($1,$2,$3)',
        [characterId, resourceCode, quantity]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function saveQuestInstance(questInstanceId) {
  if (!dbService.isEnabled()) return;
  const instance = state.questInstances.get(questInstanceId);
  if (!instance) return;

  await dbService.query(
    `INSERT INTO character_quests
       (quest_instance_id, character_id, template_code, status, objectives,
        accepted_at, completed_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (quest_instance_id) DO UPDATE SET
       status       = EXCLUDED.status,
       objectives   = EXCLUDED.objectives,
       completed_at = EXCLUDED.completed_at`,
    [
      instance.questInstanceId,
      instance.characterId,
      instance.templateCode,
      instance.status,
      JSON.stringify(instance.objectives),
      new Date(instance.acceptedAt),
      instance.completedAt ? new Date(instance.completedAt) : null
    ]
  );
}

async function saveListing(listingId) {
  if (!dbService.isEnabled()) return;
  const listing = state.marketListings.get(listingId);
  if (!listing) return;

  await dbService.query(
    `INSERT INTO market_listings
       (listing_id, seller_character_id, resource_code, unit_price,
        amount_remaining, amount_original, sector_code, status,
        created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     ON CONFLICT (listing_id) DO UPDATE SET
       amount_remaining = EXCLUDED.amount_remaining,
       status           = EXCLUDED.status,
       updated_at       = EXCLUDED.updated_at`,
    [
      listing.listingId,
      listing.sellerCharacterId,
      listing.resourceCode,
      listing.unitPrice,
      listing.amountRemaining,
      listing.amountTotal,
      listing.sectorCode,
      listing.status,
      new Date(listing.createdAt),
      new Date(listing.updatedAt)
    ]
  );
}

async function savePlanetOwnership(nodeKey) {
  if (!dbService.isEnabled()) return;
  const ownership = state.planetOwnershipByNode.get(nodeKey);
  if (!ownership) return;

  await dbService.query(
    `INSERT INTO planet_ownership
       (node_key, character_id, colony_level, tax_rate, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (node_key) DO UPDATE SET
       character_id = EXCLUDED.character_id,
       colony_level = EXCLUDED.colony_level,
       tax_rate     = EXCLUDED.tax_rate,
       updated_at   = EXCLUDED.updated_at`,
    [
      ownership.key,
      ownership.ownerCharacterId,
      ownership.colonyLevel,
      ownership.taxRate,
      new Date(ownership.createdAt),
      new Date(ownership.updatedAt)
    ]
  );
}

// -------------------------------------------------------------------------
// Save: planet economy (stockpile, demand, population per planet node)
// -------------------------------------------------------------------------

async function savePlanetEconomy(nodeKey) {
  if (!dbService.isEnabled()) return;
  const economy = state.planetEconomy.get(nodeKey);
  if (!economy) return;

  await dbService.query(
    `INSERT INTO planet_economy
       (node_key, population, stockpile, demand, updated_at)
     VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (node_key) DO UPDATE SET
       population = EXCLUDED.population,
       stockpile  = EXCLUDED.stockpile,
       demand     = EXCLUDED.demand,
       updated_at = EXCLUDED.updated_at`,
    [
      nodeKey,
      economy.population,
      JSON.stringify(economy.stockpile),
      JSON.stringify(economy.demand),
      new Date()
    ]
  );
}

async function saveAllPlanetEconomies() {
  if (!dbService.isEnabled()) return;
  for (const nodeKey of state.planetEconomy.keys()) {
    await savePlanetEconomy(nodeKey);
  }
}

// -------------------------------------------------------------------------
// Individual load functions
// -------------------------------------------------------------------------

/**
 * Load all accounts from DB into state.accounts, state.accountsByEmail,
 * state.accountsByUsername. Returns the number of accounts loaded.
 */
async function loadAllAccounts() {
  const accountRows = (await dbService.query('SELECT * FROM accounts')).rows;
  if (accountRows.length === 0) return 0;

  let maxAccountId = 0;
  for (const row of accountRows) {
    const account = {
      accountId: row.account_id,
      email: row.email,
      username: row.username,
      passwordHash: row.password_hash,
      membership: {
        tier: row.membership_tier || 'FREE',
        expiresAt: row.membership_expires_at ? new Date(row.membership_expires_at).getTime() : null
      },
      createdAt: new Date(row.created_at).getTime(),
      lastLoginAt: row.last_login_at ? new Date(row.last_login_at).getTime() : null
    };
    state.accounts.set(account.accountId, account);
    state.accountsByEmail.set(account.email, account.accountId);
    state.accountsByUsername.set(account.username.toLowerCase(), account.accountId);
    if (account.accountId > maxAccountId) maxAccountId = account.accountId;
  }
  state.nextAccountId = maxAccountId + 1;
  return accountRows.length;
}

/**
 * Load non-expired sessions into state.sessions.
 */
async function loadAllSessions() {
  const sessionRows = (
    await dbService.query('SELECT * FROM sessions WHERE expires_at > NOW()')
  ).rows;
  for (const row of sessionRows) {
    state.sessions.set(row.token_hash, {
      accountId: row.account_id,
      expiresAt: new Date(row.expires_at).getTime()
    });
  }
  return sessionRows.length;
}

/**
 * Load all characters from DB into state.characters, state.charactersByAccount,
 * and state.runtimeByCharacter. Also loads character_ships and assigns starter
 * ships to characters without a ship row.
 */
async function loadAllCharacters() {
  const characterRows = (await dbService.query('SELECT * FROM characters')).rows;
  let maxCharacterId = 0;
  for (const row of characterRows) {
    const character = {
      characterId: row.character_id,
      accountId: row.account_id,
      name: row.name,
      faction: row.faction,
      level: row.level,
      xp: row.experience,
      reputation: 0,
      coin: Number(row.credits),
      sectorCode: row.sector_code,
      locationNode: row.node_code,
      createdAt: new Date(row.created_at).getTime(),
      ships: [],
      activeQuestIds: []
    };
    state.characters.set(character.characterId, character);

    let byAccount = state.charactersByAccount.get(character.accountId);
    if (!byAccount) {
      byAccount = new Set();
      state.charactersByAccount.set(character.accountId, byAccount);
    }
    byAccount.add(character.characterId);

    // Create fresh runtime — will be populated by subsequent table loads
    state.runtimeByCharacter.set(
      character.characterId,
      createFreshRuntime(character.sectorCode, character.locationNode)
    );

    if (character.characterId > maxCharacterId) maxCharacterId = character.characterId;
  }
  state.nextCharacterId = maxCharacterId + 1;

  // Load character_ships -> merge into character.ships + runtime.shipProgress
  const shipRows = (await dbService.query('SELECT * FROM character_ships')).rows;
  for (const row of shipRows) {
    const character = state.characters.get(row.character_id);
    const runtime = state.runtimeByCharacter.get(row.character_id);
    if (!character || !runtime) continue;

    const shipDef = shipByCode.get(row.ship_code);
    character.ships = [
      {
        shipInstanceId: 1,
        shipCode: row.ship_code,
        customName: shipDef?.displayName || row.ship_code,
        hull: row.current_hull,
        shield: row.current_shield,
        isActive: true
      }
    ];

    runtime.shipProgress = {
      level: row.ship_level,
      xp: row.ship_xp,
      skillPoints: row.skill_points,
      skills: {
        mining: row.skill_mining,
        engine: row.skill_engine,
        fuel: row.skill_fuel
      },
      distanceTravelled: Number(row.distance_travelled),
      totalMined: row.total_mined
    };
    runtime.combat.kills = row.kills;
  }

  // Ensure any character without a ship row still gets a starter ship
  for (const character of state.characters.values()) {
    if (!character.ships || character.ships.length === 0) {
      const starter = ships.find((s) => s.code === 'SCOUT_MK1') || ships[0];
      character.ships = [
        {
          shipInstanceId: 1,
          shipCode: starter.code,
          customName: 'Pioneer',
          hull: starter.hull,
          shield: starter.shield,
          isActive: true
        }
      ];
    }
  }

  return characterRows.length;
}

/**
 * Load all character inventories from DB into runtime.inventory maps.
 * Must be called after loadAllCharacters so runtimeByCharacter is populated.
 */
async function loadAllInventories() {
  const inventoryRows = (await dbService.query('SELECT * FROM character_inventory')).rows;
  for (const row of inventoryRows) {
    const runtime = state.runtimeByCharacter.get(row.character_id);
    if (!runtime) continue;
    runtime.inventory[row.resource_code] = row.quantity;
    runtime.cargoUsed = Object.values(runtime.inventory).reduce((sum, q) => sum + q, 0);
  }
  return inventoryRows.length;
}

/**
 * Load all active quest instances from DB into state.questInstances and
 * state.questsByCharacter. Rebuilds character.activeQuestIds for ACCEPTED quests.
 */
async function loadAllQuests() {
  const questRows = (await dbService.query('SELECT * FROM character_quests')).rows;
  let maxQuestInstanceId = 0;
  for (const row of questRows) {
    const template = templateByCode.get(row.template_code);
    if (!template) continue;

    const instance = {
      questInstanceId: row.quest_instance_id,
      characterId: row.character_id,
      templateCode: row.template_code,
      questType: template.questType,
      displayName: template.displayName,
      description: template.description,
      tier: template.tier,
      objectives: row.objectives,
      rewards: template.rewards,
      status: row.status,
      acceptedAt: new Date(row.accepted_at).getTime(),
      completedAt: row.completed_at ? new Date(row.completed_at).getTime() : null
    };
    state.questInstances.set(instance.questInstanceId, instance);

    let set = state.questsByCharacter.get(instance.characterId);
    if (!set) {
      set = new Set();
      state.questsByCharacter.set(instance.characterId, set);
    }
    set.add(instance.questInstanceId);

    // Rebuild character.activeQuestIds
    if (instance.status === 'ACCEPTED') {
      const character = state.characters.get(instance.characterId);
      if (character && !character.activeQuestIds.includes(instance.questInstanceId)) {
        character.activeQuestIds.push(instance.questInstanceId);
      }
    }

    if (instance.questInstanceId > maxQuestInstanceId) maxQuestInstanceId = instance.questInstanceId;
  }
  state.nextQuestInstanceId = maxQuestInstanceId + 1;
  return questRows.length;
}

/**
 * Load all market listings from DB into state.marketListings.
 * Must be called after loadAllCharacters to restore sellerAccountId.
 */
async function loadMarketListings() {
  const listingRows = (await dbService.query('SELECT * FROM market_listings')).rows;
  let maxListingId = 0;
  for (const row of listingRows) {
    const listing = {
      listingId: row.listing_id,
      sellerCharacterId: row.seller_character_id,
      sellerAccountId: null, // not persisted; reconstruct from character
      resourceCode: row.resource_code,
      unitPrice: row.unit_price,
      amountTotal: row.amount_original,
      amountRemaining: row.amount_remaining,
      sectorCode: row.sector_code,
      status: row.status,
      createdAt: new Date(row.created_at).getTime(),
      updatedAt: new Date(row.updated_at).getTime()
    };
    // Restore sellerAccountId from in-memory character if available
    const sellerCharacter = state.characters.get(listing.sellerCharacterId);
    if (sellerCharacter) listing.sellerAccountId = sellerCharacter.accountId;

    state.marketListings.set(listing.listingId, listing);
    if (listing.listingId > maxListingId) maxListingId = listing.listingId;
  }
  state.nextMarketListingId = maxListingId + 1;
  return listingRows.length;
}

/**
 * Load planet ownership records from DB into state.planetOwnershipByNode.
 * Must be called after loadAllCharacters to restore ownerAccountId.
 */
async function loadPlanetOwnerships() {
  const planetRows = (await dbService.query('SELECT * FROM planet_ownership')).rows;
  for (const row of planetRows) {
    const character = state.characters.get(row.character_id);
    const ownership = {
      key: row.node_key,
      sectorCode: row.node_key.split(':')[0] || '',
      nodeCode: row.node_key.split(':')[1] || '',
      ownerAccountId: character?.accountId || null,
      ownerCharacterId: row.character_id,
      colonyLevel: row.colony_level,
      taxRate: Number(row.tax_rate),
      createdAt: new Date(row.created_at).getTime(),
      updatedAt: new Date(row.updated_at).getTime()
    };
    state.planetOwnershipByNode.set(ownership.key, ownership);
  }
  return planetRows.length;
}

/**
 * Load planet economy state from DB into state.planetEconomy.
 * Merges persisted values into any already-initialized economy entries
 * (initializePlanetEconomies creates defaults for every planet node).
 */
async function loadPlanetEconomies() {
  const rows = (await dbService.query('SELECT * FROM planet_economy')).rows;
  for (const row of rows) {
    const existing = state.planetEconomy.get(row.node_key);
    const economy = existing || {
      sectorCode: row.node_key.split(':')[0] || '',
      nodeCode: row.node_key.split(':')[1] || '',
      stockpile: {},
      demand: { sustenance: 1.0, construction: 1.0, energy: 1.0, advanced: 1.0 },
      population: 0,
      lastTickAt: Date.now()
    };

    economy.population = row.population;
    economy.stockpile = row.stockpile || economy.stockpile;
    economy.demand = row.demand || economy.demand;
    economy.lastTickAt = row.updated_at ? new Date(row.updated_at).getTime() : Date.now();

    state.planetEconomy.set(row.node_key, economy);
  }
  return rows.length;
}

// -------------------------------------------------------------------------
// Master load: calls all individual load functions in dependency order.
// Returns true if any data was found, false if tables are empty.
// -------------------------------------------------------------------------

async function loadAllState() {
  if (!dbService.isEnabled()) return false;

  // Accounts must load first (other tables reference account data)
  const accountCount = await loadAllAccounts();
  if (accountCount === 0) return false;

  await loadAllSessions();

  // Characters must load before inventory, quests, listings, and planet data
  await loadAllCharacters();
  await loadAllInventories();
  await loadAllQuests();
  await loadMarketListings();
  await loadPlanetOwnerships();
  await loadPlanetEconomies();

  return true;
}

// Backwards compatibility: keep the old name pointing to the new master
async function loadStateFromDatabase() {
  return loadAllState();
}

module.exports = {
  saveAccount,
  saveSession,
  deleteSession,
  saveCharacter,
  saveInventory,
  saveQuestInstance,
  saveListing,
  savePlanetOwnership,
  savePlanetEconomy,
  saveAllPlanetEconomies,
  loadAllAccounts,
  loadAllSessions,
  loadAllCharacters,
  loadAllInventories,
  loadAllQuests,
  loadMarketListings,
  loadPlanetOwnerships,
  loadPlanetEconomies,
  loadAllState,
  loadStateFromDatabase
};
