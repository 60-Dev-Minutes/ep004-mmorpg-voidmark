const db = require('../services/dbService');

async function main() {
  if (!db.isEnabled()) throw new Error('DATABASE_URL is required for migrations.');
  try {
    await db.init();
    console.log('Migrations up to date.');
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error('Migration failed:', error.message);
  process.exitCode = 1;
});
