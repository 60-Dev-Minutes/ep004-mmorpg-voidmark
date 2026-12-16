const express = require('express');
const security = require('../middleware/security');
const playerService = require('../services/playerService');
const clanService = require('../services/clanService');
const chatService = require('../services/chatService');
const { requireAccount, parseCharacterId, parseOptionalCharacter } = require('./access');

const router = express.Router();

router.get('/clans', (_req, res) => {
  res.json({ clans: clanService.listClans() });
});

router.post('/clan/create', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const clanName = security.validateDisplayName(req.body?.name, 'Clan name');
    const clanTag = security.validateStringLength(req.body?.tag, 10, 'Clan tag');
    const clan = clanService.createClan(character.characterId, clanName, clanTag);
    res.status(201).json({ clan, character: playerService.summarizeCharacter(character.characterId) });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/clan/invite', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const targetCharacterId = Number(req.body?.targetCharacterId);
    if (!Number.isInteger(targetCharacterId) || targetCharacterId <= 0) {
      throw new Error('Invalid targetCharacterId.');
    }
    const invite = clanService.inviteToClan(
      Number(req.body?.clanId),
      character.characterId,
      targetCharacterId,
    );
    res.status(201).json({ invite });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/clan/accept', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const clanId = Number(req.body?.clanId);
    if (!Number.isInteger(clanId) || clanId <= 0) {
      throw new Error('Invalid clanId.');
    }
    const clan = clanService.acceptInvite(character.characterId, clanId);
    res.json({ clan, character: playerService.summarizeCharacter(character.characterId) });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/clan/leave', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const result = clanService.leaveClan(character.characterId);
    res.json({ ...result, character: playerService.summarizeCharacter(character.characterId) });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/clan/kick', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const targetCharacterId = Number(req.body?.targetCharacterId);
    if (!Number.isInteger(targetCharacterId) || targetCharacterId <= 0) {
      throw new Error('Invalid targetCharacterId.');
    }
    const clan = clanService.kickMember(Number(req.body?.clanId), character.characterId, targetCharacterId);
    res.json({ clan });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/clan/promote', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const targetCharacterId = Number(req.body?.targetCharacterId);
    if (!Number.isInteger(targetCharacterId) || targetCharacterId <= 0) {
      throw new Error('Invalid targetCharacterId.');
    }
    const role = security.validateStringLength(req.body?.role, 30, 'Role');
    const clan = clanService.promoteMember(
      Number(req.body?.clanId),
      character.characterId,
      targetCharacterId,
      role,
    );
    res.json({ clan });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get('/clan/info', requireAccount, (req, res) => {
  try {
    const clanId = Number(req.query?.clanId);
    if (!Number.isInteger(clanId) || clanId <= 0) {
      throw new Error('Invalid clanId.');
    }
    const clan = clanService.getClanInfo(clanId);
    res.json({ clan });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});
router.get('/chat/history', requireAccount, (req, res) => {
  try {
    const character =
      parseOptionalCharacter(req, req.query.characterId) ||
      playerService.getCharactersForAccount(req.account.accountId)[0];
    if (!character) {
      throw new Error('Character not found.');
    }

    const channel = req.query.channel
      ? security.validateStringLength(req.query.channel, 20, 'Channel')
      : null;
    const limit = Math.min(120, Math.max(1, Number(req.query.limit || 60)));
    const messages = chatService.listHistory(character, { channel, limit });
    res.json({
      channel: channel || 'ALL',
      messages,
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
