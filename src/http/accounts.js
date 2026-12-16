const { timingSafeEqual } = require('node:crypto');
const express = require('express');
const config = require('../config');
const security = require('../middleware/security');
const authService = require('../services/authService');
const membershipService = require('../services/membershipService');
const playerService = require('../services/playerService');
const clanService = require('../services/clanService');
const dbPersistenceService = require('../services/dbPersistenceService');
const { fireAndForget } = require('../services/persist');
const { requireAccount } = require('./access');

const router = express.Router();

function serializeAccount(account) {
  return {
    accountId: account.accountId,
    email: account.email,
    username: account.username,
    membershipTier: membershipService.getTier(account),
    membership: account.membership,
    entitlements: membershipService.getEntitlements(account),
  };
}
router.post('/register', security.authRateLimit, async (req, res) => {
  try {
    if (config.pilot) {
      const input = req.body?.invite;
      const code = Buffer.from(typeof input === 'string' ? input.trim() : '');
      const expected = Buffer.from(config.inviteCode);
      if (code.length !== expected.length || !timingSafeEqual(code, expected)) {
        return res.status(403).json({ error: 'A valid pilot invite code is required.' });
      }
    }
    const { email, username, password } = req.body || {};
    // Validate and sanitize inputs before passing to authService
    const cleanEmail = security.validateEmail(email);
    const cleanUsername = security.validateUsername(username);
    security.validateStringLength(password, 128, 'Password');
    const result = await authService.register({ email: cleanEmail, username: cleanUsername, password });

    return res.status(201).json({
      token: result.token,
      account: serializeAccount(result.account),
    });
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }
});

router.post('/login', security.authRateLimit, async (req, res) => {
  try {
    const { identity, password } = req.body || {};
    // Sanitize identity (email or username), validate password length
    const cleanIdentity = security.validateStringLength(identity, 254, 'Identity');
    security.validateStringLength(password, 128, 'Password');
    const result = await authService.login({ identity: cleanIdentity, password });

    return res.json({
      token: result.token,
      account: serializeAccount(result.account),
    });
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }
});

router.get('/me', requireAccount, (req, res) => {
  const characters = playerService
    .getCharactersForAccount(req.account.accountId)
    .map((character) => playerService.summarizeCharacter(character.characterId));

  res.json({
    demoMembership: !config.pilot,
    account: serializeAccount(req.account),
    characters,
    invites: characters.length ? clanService.getPendingInvites(characters[0].characterId) : [],
    clans: clanService.listClans(),
  });
});

router.post('/membership/upgrade', requireAccount, (req, res) => {
  if (config.pilot) return res.status(403).json({ error: 'Demo upgrades are disabled on this realm.' });
  const membership = membershipService.upgradeToEnhanced(req.account);
  fireAndForget(dbPersistenceService.saveAccount(req.account));
  res.json({
    message: 'Enhanced membership activated for 30 days.',
    membership,
  });
});
router.post('/characters', requireAccount, (req, res) => {
  try {
    const body = req.body || {};
    // Validate character name and faction before passing to service
    const cleanName = security.validateDisplayName(body.name, 'Character name');
    const cleanFaction = security.sanitize(String(body.faction || ''));
    const character = playerService.createCharacter(req.account, {
      ...body,
      name: cleanName,
      faction: cleanFaction,
    });
    fireAndForget(dbPersistenceService.saveCharacter(character.characterId));
    res.status(201).json({
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
