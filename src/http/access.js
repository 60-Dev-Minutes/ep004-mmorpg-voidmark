const authService = require('../services/authService');
const playerService = require('../services/playerService');

function getTokenFromRequest(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length);
  }

  return req.headers['x-session-token'] || null;
}
function requireAccount(req, res, next) {
  const token = getTokenFromRequest(req);
  const account = authService.getAccountByToken(token);
  if (!account) {
    return res.status(401).json({ error: 'Unauthorized.' });
  }

  req.account = account;
  req.token = token;
  return next();
}

function parseCharacterId(req, value) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error('Invalid characterId.');
  }

  const character = playerService.getCharacterForAccount(req.account.accountId, parsed);
  if (!character) {
    throw new Error('Character not found for account.');
  }

  return character;
}

function parseOptionalCharacter(req, value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  return parseCharacterId(req, value);
}

module.exports = { requireAccount, parseCharacterId, parseOptionalCharacter };
