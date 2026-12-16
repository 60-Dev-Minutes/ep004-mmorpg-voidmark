// Disposable server and sessions. Never change the authentication policy of a live realm.
process.env.DATABASE_URL = '';
process.env.PORT = '4198';
process.env.WORLD_TICK_MS = '200';
const fs = require('node:fs');
const { randomBytes, createHash } = require('node:crypto');
const { state, createAccountId } = require('../src/services/store');
const players = require('../src/services/playerService');
const { sectors } = require('../src/data/world');
const count = Number(process.env.TARGET_VUS || 500);
const sessions = Array.from({ length: count }, (_, i) => {
  const accountId = createAccountId();
  const name = 'Sim' + accountId;
  const account = { accountId, username: name, membership: { tier: 'FREE' } };
  state.accounts.set(accountId, account);
  const c = players.createCharacter(account, { name, faction: 'AURORA_LEAGUE' });
  const sector = sectors[i % sectors.length];
  c.sectorCode = sector.code;
  c.locationNode = sector.nodes[0].code;
  const token = randomBytes(24).toString('hex');
  state.sessions.set(createHash('sha256').update(token).digest('hex'), {
    accountId,
    expiresAt: Date.now() + 3600000,
  });
  return { characterId: c.characterId, token };
});
fs.writeFileSync(process.argv[2], JSON.stringify(sessions), { flag: 'wx' });
require('../src/server');
