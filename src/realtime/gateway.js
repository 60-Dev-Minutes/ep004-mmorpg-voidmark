const { WebSocketServer } = require('ws');
const config = require('../config');
const security = require('../middleware/security');
const authService = require('../services/authService');
const playerService = require('../services/playerService');
const questService = require('../services/questService');
const worldService = require('../services/worldService');
const onboardingService = require('../services/onboardingService');
const chatService = require('../services/chatService');
const achievementService = require('../services/achievementService');
const dbPersistenceService = require('../services/dbPersistenceService');
const { state } = require('../services/store');
const { fireAndForget } = require('../services/persist');
const { broadcastShot, wsBroadcastChatMessage, wsSend } = require('./delivery');

function wsSendError(ws, message) {
  wsSend(ws, 'error', { message });
}
function pushSnapshot(ws, characterId) {
  const world = worldService.getWorldSnapshot(characterId);
  if (ws.session) {
    ws.session.lastSectorCode = world.sectorCode || null;
  }
  wsSend(ws, 'snapshot', {
    now: Date.now(),
    world,
    character: playerService.summarizeCharacter(characterId),
    activeQuests: questService.getActiveQuests(characterId),
  });
}

function attachGateway(server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  server.on('upgrade', (req, socket, head) => {
    if (req.url !== '/ws' || (config.pilot && req.headers.origin !== config.origin)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });
  wss.on('connection', onConnection);
  return wss;
}

function onConnection(ws) {
  ws.on('error', () => ws.terminate());
  const authTimeout = setTimeout(() => ws.terminate(), 10000);
  let heartbeat;
  let alive = true;
  ws.on('pong', () => {
    alive = true;
  });
  ws.session = {
    accountId: null,
    characterId: null,
    lastSectorCode: null,
    lastCharacterRealtime: null,
  };

  wsSend(ws, 'hello', {
    message: 'Authenticate with {type:"auth", token, characterId} to start realtime sync.',
  });

  ws.on('message', (raw) => {
    try {
      // Validate message size, rate, type whitelist, and sanitize string fields
      const validation = security.validateWsMessage(ws, raw);
      if (!validation.valid) {
        console.warn(`[WS-SECURITY] Rejected message: ${validation.reason}`);
        return wsSendError(ws, validation.reason);
      }
      const message = validation.message;
      const type = String(message.type || '').toLowerCase();

      if (type === 'auth') {
        if (typeof message.token !== 'string') return wsSendError(ws, 'Invalid session token.');
        const account = authService.getAccountByToken(message.token);
        if (!account) {
          return wsSendError(ws, 'Invalid session token.');
        }

        const character = playerService.getCharacterForAccount(
          account.accountId,
          Number(message.characterId),
        );
        if (!character) {
          return wsSendError(ws, 'Character not found for account.');
        }

        if (ws.session.characterId) return wsSendError(ws, 'Socket already authenticated.');
        const previous = state.activeConnections.get(character.characterId);
        if (config.pilot && !previous && state.activeConnections.size >= config.maxPlayers) {
          wsSendError(ws, 'Pilot server full. Try again in a few minutes.');
          ws.close(4003, 'Realm full');
          return;
        }
        clearTimeout(authTimeout);
        heartbeat = setInterval(() => {
          if (!alive) return ws.terminate();
          if (!authService.getAccountByToken(message.token)) return ws.close(4002, 'Session expired');
          alive = false;
          ws.ping();
        }, 30000);
        if (previous) previous.close(4001, 'Opened in another tab');
        playerService.stopPilotVector(character.characterId);
        ws.session.accountId = account.accountId;
        ws.session.characterId = character.characterId;
        state.activeConnections.set(character.characterId, ws);

        pushSnapshot(ws, character.characterId);
        wsSend(ws, 'chatHistory', {
          messages: chatService.listHistory(character, { limit: 40 }),
        });
        return;
      }

      if (!ws.session.characterId || state.activeConnections.get(ws.session.characterId) !== ws) {
        return wsSendError(ws, 'Not authenticated on websocket.');
      }

      if (type === 'move') {
        const travel = worldService.moveCharacterToNode(ws.session.characterId, message.nodeCode);
        const world = worldService.getWorldSnapshot(ws.session.characterId);
        ws.session.lastSectorCode = world.sectorCode || ws.session.lastSectorCode;
        wsSend(ws, 'moveResult', {
          autopilotTo: travel.node.code,
          sectorCode: travel.sectorCode,
          etaSeconds: travel.etaSeconds,
          world,
          character: playerService.summarizeCharacter(ws.session.characterId),
        });
        return;
      }

      if (type === 'pilot') {
        worldService.setPilotInput(
          ws.session.characterId,
          Number(message.x || 0),
          Number(message.y || 0),
          Number(message.z || 0),
        );
        wsSend(ws, 'pilotResult', {
          character: playerService.summarizeCharacter(ws.session.characterId),
        });
        return;
      }

      if (type === 'warp') {
        const id = ws.session.characterId;
        worldService.warpToNode(id, message.nodeCode);
        pushSnapshot(ws, id);
        return;
      }

      if (type === 'stoppilot') {
        worldService.stopPilotInput(ws.session.characterId);
        wsSend(ws, 'pilotStopResult', {
          character: playerService.summarizeCharacter(ws.session.characterId),
        });
        return;
      }

      if (type === 'dock') {
        const node = worldService.dockAtNearestNode(ws.session.characterId);
        const world = worldService.getWorldSnapshot(ws.session.characterId);
        ws.session.lastSectorCode = world.sectorCode || ws.session.lastSectorCode;
        wsSend(ws, 'dockResult', {
          dockedAt: node.code,
          world,
          character: playerService.summarizeCharacter(ws.session.characterId),
        });
        return;
      }

      if (type === 'mine') {
        const result = worldService.mineAtCurrentLocation(ws.session.characterId, message.resourceCode);
        const questUpdates = questService.applyMiningProgress(
          ws.session.characterId,
          result.resourceCode,
          result.amount,
        );
        const world = worldService.getWorldSnapshot(ws.session.characterId);
        ws.session.lastSectorCode = world.sectorCode || ws.session.lastSectorCode;
        fireAndForget(dbPersistenceService.saveInventory(ws.session.characterId));
        for (const update of questUpdates) {
          fireAndForget(dbPersistenceService.saveQuestInstance(update.questInstanceId));
        }

        wsSend(ws, 'mineResult', {
          mining: result,
          questUpdates,
          world,
          character: playerService.summarizeCharacter(ws.session.characterId),
        });
        return;
      }

      if (type === 'jump') {
        const jump = worldService.jumpSector(ws.session.characterId, message.sectorCode);
        const world = worldService.getWorldSnapshot(ws.session.characterId);
        ws.session.lastSectorCode = world.sectorCode || ws.session.lastSectorCode;
        fireAndForget(dbPersistenceService.saveCharacter(ws.session.characterId));
        wsSend(ws, 'jumpResult', {
          jump,
          world,
          character: playerService.summarizeCharacter(ws.session.characterId),
        });
        return;
      }

      if (type === 'selectweapon') {
        const combat = playerService.setSelectedWeapon(ws.session.characterId, message.weaponCode);
        wsSend(ws, 'selectWeaponResult', {
          combat,
          characterRealtime: playerService.summarizeCharacterRealtime(ws.session.characterId),
        });
        return;
      }

      if (type === 'chat') {
        const character = playerService.getCharacter(ws.session.characterId);
        const chatMessage = chatService.createMessage(character, {
          channel: message.channel,
          text: message.text,
        });
        onboardingService.onChatMessage(ws.session.characterId);
        wsBroadcastChatMessage(chatMessage);
        return;
      }

      if (type === 'chathistory') {
        const character = playerService.getCharacter(ws.session.characterId);
        wsSend(ws, 'chatHistory', {
          messages: chatService.listHistory(character, {
            channel: message.channel || null,
            limit: Number(message.limit || 40),
          }),
        });
        return;
      }

      if (type === 'fire') {
        const fire = worldService.fireWeapon(ws.session.characterId, {
          weaponCode: message.weaponCode,
          targetCode: message.targetCode,
        });
        const world = worldService.getWorldSnapshot(ws.session.characterId);
        ws.session.lastSectorCode = world.sectorCode || ws.session.lastSectorCode;
        broadcastShot(ws.session.characterId, fire);
        wsSend(ws, 'fireResult', {
          fire,
          world,
          character: playerService.summarizeCharacter(ws.session.characterId),
        });
        return;
      }

      if (type === 'upgradeskill') {
        const skillKey = String(message.skillKey || '')
          .trim()
          .toLowerCase();
        const shipProgress = playerService.upgradeShipSkill(ws.session.characterId, skillKey);
        fireAndForget(dbPersistenceService.saveCharacter(ws.session.characterId));
        wsSend(ws, 'upgradeSkillResult', {
          skillKey,
          shipProgress,
          character: playerService.summarizeCharacter(ws.session.characterId),
        });
        return;
      }

      if (type === 'buymodule') {
        const nav = playerService.getNavigation(ws.session.characterId);
        if (!nav || !nav.docked || nav.dockedNodeType !== 'station') {
          return wsSendError(ws, 'You must dock at a station to buy modules.');
        }
        const moduleCode = String(message.moduleCode || '')
          .trim()
          .toUpperCase();
        const result = playerService.buyModule(ws.session.characterId, moduleCode);
        fireAndForget(dbPersistenceService.saveCharacter(ws.session.characterId));
        wsSend(ws, 'buyModuleResult', {
          ...result,
          character: playerService.summarizeCharacter(ws.session.characterId),
        });
        return;
      }

      if (type === 'removemodule') {
        const moduleCode = String(message.moduleCode || '')
          .trim()
          .toUpperCase();
        const result = playerService.removeModule(ws.session.characterId, moduleCode);
        fireAndForget(dbPersistenceService.saveCharacter(ws.session.characterId));
        wsSend(ws, 'removeModuleResult', {
          ...result,
          character: playerService.summarizeCharacter(ws.session.characterId),
        });
        return;
      }

      if (type === 'scannode') {
        const result = worldService.scanNode(ws.session.characterId);
        const newAchievements = achievementService.checkAchievements(ws.session.characterId);
        fireAndForget(dbPersistenceService.saveCharacter(ws.session.characterId));
        for (const update of result.questUpdates || []) {
          fireAndForget(dbPersistenceService.saveQuestInstance(update.questInstanceId));
        }
        wsSend(ws, 'scanNodeResult', {
          scan: result,
          newAchievements: newAchievements.length ? newAchievements : undefined,
          character: playerService.summarizeCharacter(ws.session.characterId),
        });
        return;
      }

      if (type === 'abandonquest') {
        const questInstanceId = Number(message.questInstanceId);
        if (!Number.isInteger(questInstanceId) || questInstanceId <= 0) {
          return wsSendError(ws, 'Invalid quest instance ID.');
        }
        const result = questService.abandonQuest(ws.session.characterId, questInstanceId);
        fireAndForget(dbPersistenceService.saveQuestInstance(questInstanceId));
        wsSend(ws, 'abandonQuestResult', {
          ...result,
          character: playerService.summarizeCharacter(ws.session.characterId),
        });
        return;
      }

      if (type === 'snapshot') {
        pushSnapshot(ws, ws.session.characterId);
        return;
      }

      wsSendError(ws, 'Unsupported websocket command.');
    } catch (error) {
      wsSendError(ws, error.message || 'Failed to process message.');
    }
  });

  ws.on('close', () => {
    clearTimeout(authTimeout);
    clearInterval(heartbeat);
    if (state.activeConnections.get(ws.session?.characterId) === ws) {
      playerService.stopPilotVector(ws.session.characterId);
      state.activeConnections.delete(ws.session.characterId);
    }
  });
}

module.exports = { attachGateway };
