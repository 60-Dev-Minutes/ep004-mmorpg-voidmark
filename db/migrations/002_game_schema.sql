-- Migration 002: Normalized game schema for runtime persistence.
-- All tables use integer PKs matching in-memory JS-assigned IDs.
-- Run after 001_game_state_snapshots.sql.

-- accounts ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS accounts (
  account_id   INTEGER      PRIMARY KEY,
  email        TEXT         NOT NULL UNIQUE,
  username     TEXT         NOT NULL UNIQUE,
  password_hash TEXT        NOT NULL,
  membership_tier TEXT      NOT NULL DEFAULT 'FREE',
  membership_expires_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ
);

-- sessions ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT         PRIMARY KEY,
  account_id  INTEGER      NOT NULL REFERENCES accounts(account_id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ  NOT NULL,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sessions_account_id  ON sessions(account_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at  ON sessions(expires_at);

-- characters -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS characters (
  character_id  INTEGER      PRIMARY KEY,
  account_id    INTEGER      NOT NULL REFERENCES accounts(account_id) ON DELETE CASCADE,
  name          TEXT         NOT NULL,
  faction       TEXT         NOT NULL,
  level         INTEGER      NOT NULL DEFAULT 1,
  experience    INTEGER      NOT NULL DEFAULT 0,
  credits       BIGINT       NOT NULL DEFAULT 500,
  sector_code   TEXT         NOT NULL DEFAULT 'SOL-1',
  node_code     TEXT         NOT NULL DEFAULT 'NEW_HORIZON_STATION',
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_characters_account_id ON characters(account_id);

-- character_ships (one active ship per character) -----------------------
CREATE TABLE IF NOT EXISTS character_ships (
  character_id       INTEGER  PRIMARY KEY REFERENCES characters(character_id) ON DELETE CASCADE,
  ship_code          TEXT     NOT NULL,
  skill_points       INTEGER  NOT NULL DEFAULT 0,
  skill_mining       INTEGER  NOT NULL DEFAULT 0,
  skill_engine       INTEGER  NOT NULL DEFAULT 0,
  skill_fuel         INTEGER  NOT NULL DEFAULT 0,
  ship_level         INTEGER  NOT NULL DEFAULT 1,
  ship_xp            INTEGER  NOT NULL DEFAULT 0,
  current_hull       INTEGER  NOT NULL DEFAULT 80,
  current_shield     INTEGER  NOT NULL DEFAULT 0,
  total_mined        INTEGER  NOT NULL DEFAULT 0,
  distance_travelled NUMERIC(14,2) NOT NULL DEFAULT 0,
  kills              INTEGER  NOT NULL DEFAULT 0
);

-- character_inventory ----------------------------------------------------
CREATE TABLE IF NOT EXISTS character_inventory (
  character_id   INTEGER  NOT NULL REFERENCES characters(character_id) ON DELETE CASCADE,
  resource_code  TEXT     NOT NULL,
  quantity       INTEGER  NOT NULL DEFAULT 0,
  PRIMARY KEY (character_id, resource_code)
);

-- character_quests -------------------------------------------------------
CREATE TABLE IF NOT EXISTS character_quests (
  quest_instance_id  INTEGER      PRIMARY KEY,
  character_id       INTEGER      NOT NULL REFERENCES characters(character_id) ON DELETE CASCADE,
  template_code      TEXT         NOT NULL,
  status             TEXT         NOT NULL DEFAULT 'ACCEPTED',
  objectives         JSONB        NOT NULL DEFAULT '[]',
  accepted_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  completed_at       TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_character_quests_character_id ON character_quests(character_id);

-- market_listings --------------------------------------------------------
CREATE TABLE IF NOT EXISTS market_listings (
  listing_id          INTEGER      PRIMARY KEY,
  seller_character_id INTEGER      NOT NULL REFERENCES characters(character_id) ON DELETE CASCADE,
  resource_code       TEXT         NOT NULL,
  unit_price          INTEGER      NOT NULL,
  amount_remaining    INTEGER      NOT NULL,
  amount_original     INTEGER      NOT NULL,
  sector_code         TEXT         NOT NULL,
  status              TEXT         NOT NULL DEFAULT 'OPEN',
  created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_market_listings_status ON market_listings(status);

-- planet_ownership -------------------------------------------------------
CREATE TABLE IF NOT EXISTS planet_ownership (
  node_key      TEXT         PRIMARY KEY,
  character_id  INTEGER      NOT NULL REFERENCES characters(character_id) ON DELETE CASCADE,
  colony_level  INTEGER      NOT NULL DEFAULT 1,
  tax_rate      NUMERIC(6,4) NOT NULL DEFAULT 0.08,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
