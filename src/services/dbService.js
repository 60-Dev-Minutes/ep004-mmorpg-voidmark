const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const config = require('../config');

let pool = null;
let initialized = false;

function getDatabaseUrl() {
  return String(config.databaseUrl || process.env.DATABASE_URL || '').trim();
}

function isEnabled() {
  return Boolean(getDatabaseUrl());
}

async function applyMigrations(p) {
  await p.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      migration_name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const appliedResult = await p.query('SELECT migration_name FROM schema_migrations');
  const applied = new Set(appliedResult.rows.map((r) => r.migration_name));

  const migrationsDir = path.join(__dirname, '../../db/migrations');
  if (!fs.existsSync(migrationsDir)) return;

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    const client = await p.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (migration_name) VALUES ($1)', [file]);
      await client.query('COMMIT');
      console.log(`Applied migration: ${file}`);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}

async function init({ migrate = true } = {}) {
  if (initialized) {
    return;
  }

  if (!isEnabled()) {
    initialized = true;
    return;
  }

  pool = new Pool({
    connectionString: getDatabaseUrl(),
    ...(config.pilot && { max: 4, connectionTimeoutMillis: 5000, statement_timeout: 10000 })
  });

  pool.on('error', (error) => console.error('Database connection error:', error.message));
  if (migrate) await applyMigrations(pool);

  initialized = true;
}

async function query(text, params = []) {
  if (!pool) {
    throw new Error('Database pool is not initialized.');
  }
  return pool.query(text, params);
}

async function getClient() {
  if (!pool) {
    throw new Error('Database pool is not initialized.');
  }
  return pool.connect();
}

async function close() {
  if (!pool) {
    return;
  }
  await pool.end();
  pool = null;
  initialized = false;
}

module.exports = {
  init,
  isEnabled,
  query,
  getClient,
  close
};
