-- Migration 003: Planet economy table for persisting stockpile, demand, population.

CREATE TABLE IF NOT EXISTS planet_economy (
  node_key    TEXT         PRIMARY KEY,
  population  INTEGER      NOT NULL DEFAULT 0,
  stockpile   JSONB        NOT NULL DEFAULT '{}'::jsonb,
  demand      JSONB        NOT NULL DEFAULT '{}'::jsonb,
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
