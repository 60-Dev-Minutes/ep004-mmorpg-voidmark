const { randomBytes } = require('node:crypto');
const db = require('./dbService');

// Reject malformed input instead of HTML-escaping it into a different address.
function normalizeEmail(raw) {
  if (typeof raw !== 'string' || raw.length > 320) return null;
  const email = raw.trim().toLowerCase();
  const [local, domain, extra] = email.split('@');
  if (!domain || extra !== undefined || email.length > 254 || local.length > 64) return null;
  if (!/^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*$/.test(local)) return null;
  const labels = domain.split('.');
  if (labels.length < 2 || !/^[a-z]{2,63}$/.test(labels.at(-1))) return null;
  if (!labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return null;
  return email;
}

async function subscribe(email) {
  // A repeat submission must not invalidate an existing opt-out link.
  await db.query(
    'INSERT INTO project_news (email, unsubscribe_token) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING',
    [email, randomBytes(32).toString('hex')],
  );
}

async function unsubscribe(token) {
  await db.query('DELETE FROM project_news WHERE unsubscribe_token = $1', [token]);
}

module.exports = { normalizeEmail, subscribe, unsubscribe };
