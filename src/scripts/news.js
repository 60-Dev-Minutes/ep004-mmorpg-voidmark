const db = require('../services/dbService');

async function main() {
  if (!db.isEnabled()) throw new Error('Set DATABASE_URL to the migrated realm database.');
  try {
    await db.init({ migrate: false });
    const { rows } = await db.query(`
      SELECT count(*)::int AS active,
             count(*) FILTER (WHERE subscribed_at >= now() - interval '7 days')::int AS last_7_days,
             count(*) FILTER (WHERE subscribed_at >= now() - interval '30 days')::int AS last_30_days
      FROM project_news
    `);
    console.log(JSON.stringify(rows[0]));
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error('Cannot read project news totals:', error.message);
  process.exitCode = 1;
});
