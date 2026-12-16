const pilot = process.env.PILOT_MODE === '1';
const maxPlayers = Number(process.env.MAX_PLAYERS || 8);
const origin = process.env.PUBLIC_ORIGIN;
const inviteCode = process.env.PILOT_INVITE;
const subscriberUrl = process.env.SUBSCRIBER_URL?.trim() || 'https://60devminutes.substack.com/subscribe';
const url = new URL(subscriberUrl);
if (url.protocol !== 'https:' || url.username || url.password) {
  throw new Error('SUBSCRIBER_URL must be a public HTTPS link');
}
if (pilot) {
  if (!Number.isSafeInteger(maxPlayers) || maxPlayers < 1) throw new Error('Invalid MAX_PLAYERS');
  if (!origin || !origin.startsWith('https://') || new URL(origin).origin !== origin) {
    throw new Error('PUBLIC_ORIGIN must be an HTTPS origin');
  }
  if (!inviteCode || inviteCode.trim().length < 16) throw new Error('PILOT_INVITE is missing or too short');
  if (!process.env.DATABASE_URL?.trim() || !(Number(process.env.SNAPSHOT_SAVE_MS || 4000) > 0)) {
    throw new Error('Pilot mode requires database checkpoints');
  }
}

module.exports = {
  pilot, maxPlayers, origin, inviteCode, subscriberUrl,
  port: Number(process.env.PORT || 4173),
  worldTickMs: Number(process.env.WORLD_TICK_MS || 250),
  snapshotSaveMs: Number(process.env.SNAPSHOT_SAVE_MS || 4000),
  sessionTtlMs: 1000 * 60 * 60 * 24 * 7,
  membershipDurationMs: 1000 * 60 * 60 * 24 * 30,
  databaseUrl: process.env.DATABASE_URL || ''
};
