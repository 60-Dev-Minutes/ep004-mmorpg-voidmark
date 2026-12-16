-- PostgreSQL schema for browser MMORPG MVP.
-- Aligned with dbPersistenceService.js column names and ON CONFLICT targets.

CREATE TYPE membership_tier AS ENUM ('FREE', 'ENHANCED');
CREATE TYPE faction_type AS ENUM ('AURORA_LEAGUE', 'IRON_SYNDICATE', 'OUTLAND_COLLECTIVE');
CREATE TYPE quest_type AS ENUM ('MINING', 'DELIVERY', 'BOUNTY', 'SCAN', 'ESCORT');
CREATE TYPE quest_status AS ENUM ('AVAILABLE', 'ACCEPTED', 'COMPLETED', 'FAILED', 'EXPIRED');

-- ──────────────────────────────────────────
-- Auth
-- ──────────────────────────────────────────

-- account_id supplied by in-memory counter (not DB-generated)
CREATE TABLE accounts (
  account_id BIGINT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  membership_tier membership_tier NOT NULL DEFAULT 'FREE',
  membership_expires_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ
);

-- token_hash is the natural key used for ON CONFLICT lookups
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  account_id BIGINT NOT NULL REFERENCES accounts(account_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);
CREATE INDEX idx_sessions_account_id ON sessions(account_id);
CREATE INDEX idx_sessions_expires_at ON sessions(expires_at);

CREATE TABLE membership_entitlements (
  tier membership_tier PRIMARY KEY,
  character_slots INTEGER NOT NULL,
  ship_slots INTEGER NOT NULL,
  active_quest_limit INTEGER NOT NULL,
  market_listing_limit INTEGER NOT NULL,
  queue_priority INTEGER NOT NULL
);

INSERT INTO membership_entitlements (tier, character_slots, ship_slots, active_quest_limit, market_listing_limit, queue_priority) VALUES
  ('FREE', 1, 2, 2, 10, 0),
  ('ENHANCED', 3, 5, 5, 35, 1)
ON CONFLICT DO NOTHING;

-- ──────────────────────────────────────────
-- Characters & ships
-- ──────────────────────────────────────────

-- character_id supplied by in-memory counter (not DB-generated)
CREATE TABLE characters (
  character_id BIGINT PRIMARY KEY,
  account_id BIGINT NOT NULL REFERENCES accounts(account_id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  faction faction_type NOT NULL,
  level INTEGER NOT NULL DEFAULT 1,
  experience INTEGER NOT NULL DEFAULT 0,
  reputation INTEGER NOT NULL DEFAULT 0,
  coin BIGINT NOT NULL DEFAULT 500,
  -- column names match dbPersistenceService (sector_code / node_code)
  sector_code TEXT NOT NULL DEFAULT 'SOL-1',
  node_code TEXT NOT NULL DEFAULT 'NEW_HORIZON_STATION',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (account_id, name)
);
CREATE INDEX idx_characters_account_id ON characters(account_id);

-- One row per character (1:1). character_id is the PK so ON CONFLICT (character_id) works.
CREATE TABLE character_ships (
  character_id BIGINT PRIMARY KEY REFERENCES characters(character_id) ON DELETE CASCADE,
  ship_code TEXT NOT NULL,
  current_hull INTEGER NOT NULL DEFAULT 80,
  current_shield INTEGER NOT NULL DEFAULT 0,
  ship_level INTEGER NOT NULL DEFAULT 1,
  ship_xp INTEGER NOT NULL DEFAULT 0,
  skill_points INTEGER NOT NULL DEFAULT 0,
  skill_mining INTEGER NOT NULL DEFAULT 0,
  skill_engine INTEGER NOT NULL DEFAULT 0,
  skill_fuel INTEGER NOT NULL DEFAULT 0,
  total_mined INTEGER NOT NULL DEFAULT 0,
  distance_travelled NUMERIC(14,2) NOT NULL DEFAULT 0,
  kills INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- resource_code is a freeform code from world.js — no FK to a resources table
CREATE TABLE character_inventory (
  character_id BIGINT NOT NULL REFERENCES characters(character_id) ON DELETE CASCADE,
  resource_code TEXT NOT NULL,
  quantity BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (character_id, resource_code)
);

-- ──────────────────────────────────────────
-- Quests
-- ──────────────────────────────────────────

-- quest_templates is kept for reference / future seeding; not used by current load path
CREATE TABLE quest_templates (
  template_id BIGSERIAL PRIMARY KEY,
  template_code TEXT NOT NULL UNIQUE,
  quest_type quest_type NOT NULL,
  display_name TEXT NOT NULL,
  description TEXT NOT NULL,
  min_level INTEGER NOT NULL,
  max_level INTEGER NOT NULL,
  tier INTEGER NOT NULL CHECK (tier BETWEEN 1 AND 5),
  objectives JSONB NOT NULL,
  rewards JSONB NOT NULL,
  cooldown_seconds INTEGER NOT NULL DEFAULT 0,
  repeat_window_hours INTEGER NOT NULL DEFAULT 24,
  faction_lock faction_type
);
CREATE INDEX idx_quest_templates_type_tier ON quest_templates(quest_type, tier);

-- quest_instance_id supplied by in-memory counter; template_code is text (not FK)
CREATE TABLE character_quests (
  quest_instance_id BIGINT PRIMARY KEY,
  character_id BIGINT NOT NULL REFERENCES characters(character_id) ON DELETE CASCADE,
  template_code TEXT NOT NULL,
  status quest_status NOT NULL DEFAULT 'ACCEPTED',
  -- column name is 'objectives' (not 'progress')
  objectives JSONB NOT NULL DEFAULT '{}'::jsonb,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ
);
CREATE INDEX idx_character_quests_character_id ON character_quests(character_id);
CREATE INDEX idx_character_quests_status ON character_quests(status);

-- ──────────────────────────────────────────
-- Economy
-- ──────────────────────────────────────────

-- listing_id supplied by in-memory counter
CREATE TABLE market_listings (
  listing_id BIGINT PRIMARY KEY,
  seller_character_id BIGINT NOT NULL REFERENCES characters(character_id) ON DELETE CASCADE,
  resource_code TEXT NOT NULL,
  unit_price INTEGER NOT NULL,
  amount_remaining INTEGER NOT NULL,
  amount_original INTEGER NOT NULL,
  sector_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_market_listings_status ON market_listings(status);
CREATE INDEX idx_market_listings_sector ON market_listings(sector_code);

CREATE TABLE economy_transactions (
  transaction_id BIGSERIAL PRIMARY KEY,
  character_id BIGINT REFERENCES characters(character_id) ON DELETE SET NULL,
  transaction_type TEXT NOT NULL,
  coin_delta BIGINT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_economy_transactions_created_at ON economy_transactions(created_at);

-- ──────────────────────────────────────────
-- Planets
-- ──────────────────────────────────────────

-- node_key format: "SECTOR_CODE:NODE_CODE"
CREATE TABLE planet_ownership (
  node_key TEXT PRIMARY KEY,
  character_id BIGINT NOT NULL REFERENCES characters(character_id) ON DELETE CASCADE,
  colony_level INTEGER NOT NULL DEFAULT 1,
  tax_rate NUMERIC(6,4) NOT NULL DEFAULT 0.08,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ──────────────────────────────────────────
-- Planet economy (stockpile, demand, population)
-- ──────────────────────────────────────────

CREATE TABLE planet_economy (
  node_key    TEXT         PRIMARY KEY,
  population  INTEGER      NOT NULL DEFAULT 0,
  stockpile   JSONB        NOT NULL DEFAULT '{}'::jsonb,
  demand      JSONB        NOT NULL DEFAULT '{}'::jsonb,
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ──────────────────────────────────────────
-- State persistence
-- ──────────────────────────────────────────

-- Full JSONB snapshot used as safety net between incremental saves
CREATE TABLE game_state_snapshots (
  snapshot_key TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ──────────────────────────────────────────
-- Clans (player-created guilds)
-- ──────────────────────────────────────────

CREATE TYPE clan_role AS ENUM ('LEADER', 'OFFICER', 'MEMBER');

CREATE TABLE clans (
  clan_id BIGINT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  tag TEXT NOT NULL UNIQUE,
  leader_character_id BIGINT NOT NULL REFERENCES characters(character_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_clans_leader ON clans(leader_character_id);

CREATE TABLE clan_members (
  clan_id BIGINT NOT NULL REFERENCES clans(clan_id) ON DELETE CASCADE,
  character_id BIGINT NOT NULL REFERENCES characters(character_id) ON DELETE CASCADE,
  role clan_role NOT NULL DEFAULT 'MEMBER',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (clan_id, character_id)
);
CREATE INDEX idx_clan_members_character ON clan_members(character_id);

CREATE TABLE clan_invites (
  invite_id BIGINT PRIMARY KEY,
  clan_id BIGINT NOT NULL REFERENCES clans(clan_id) ON DELETE CASCADE,
  inviter_character_id BIGINT NOT NULL REFERENCES characters(character_id) ON DELETE CASCADE,
  target_character_id BIGINT NOT NULL REFERENCES characters(character_id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_clan_invites_target ON clan_invites(target_character_id, status);
