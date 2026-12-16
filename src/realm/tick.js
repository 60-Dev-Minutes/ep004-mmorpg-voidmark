const { buildRealtimePayload } = require('../realtime/payload');
const { WebSocket } = require('ws');
const config = require('../config');
const playerService = require('../services/playerService');
const questService = require('../services/questService');
const worldService = require('../services/worldService');
const planetService = require('../services/planetService');
const eventService = require('../services/eventService');
const { state } = require('../services/store');
const { wsBroadcastChatMessage, wsSend } = require('../realtime/delivery');

let lastTickAt = Date.now();
let eventTickCounter = 0;
const EVENT_ROLL_INTERVAL_TICKS = 240; // ~60 seconds at 250ms ticks

function broadcastSystemChat(text) {
  const message = {
    messageId: 0,
    channel: 'GLOBAL',
    text,
    fromCharacterId: null,
    fromPilot: 'SYSTEM',
    faction: null,
    sectorCode: null,
    createdAt: Date.now(),
  };
  state.chatMessages.push(message);
  state.chatMessages = state.chatMessages.slice(-600);
  wsBroadcastChatMessage(message);
}

function processEventSystem() {
  eventTickCounter += 1;

  const { expired } = eventService.processEventTick(0);

  for (const event of expired) {
    if (event.type === 'PIRATE_RAID') {
      const sectorRuntime = worldService.getSectorRuntime(event.sectorCode);
      if (sectorRuntime) {
        eventService.removeRaidHostiles(event, sectorRuntime);
      }
      if (event.raidComplete) {
        broadcastSystemChat(
          `[EVENT] Pirate Raid in ${event.sectorName} has been repelled! All defenders received bonus rewards.`,
        );
      } else {
        broadcastSystemChat(`[EVENT] Pirate Raid in ${event.sectorName} has ended.`);
      }
    } else if (event.type === 'DISTRESS_SIGNAL' && event.claimedByCharacterId) {
      const claimer = playerService.getCharacter(event.claimedByCharacterId);
      const name = claimer ? claimer.name : `Pilot #${event.claimedByCharacterId}`;
      broadcastSystemChat(
        `[EVENT] Distress Signal in ${event.sectorName} answered by ${name}! (+${event.coinReward} cr, +${event.xpReward} XP)`,
      );
    } else if (event.type === 'ASTEROID_STORM') {
      broadcastSystemChat(
        `[EVENT] Asteroid Storm in ${event.sectorName} has subsided. Mining yields return to normal.`,
      );
    } else if (event.type === 'TRADE_BOOM') {
      broadcastSystemChat(`[EVENT] Trade Boom has ended. Prices return to normal.`);
    }
  }

  for (const event of state.worldEvents) {
    if (event.type === 'PIRATE_RAID' && !event.raidComplete) {
      const sectorRuntime = worldService.getSectorRuntime(event.sectorCode);
      if (sectorRuntime) {
        eventService.spawnRaidHostiles(event, sectorRuntime);
        const completed = eventService.checkRaidCompletion(event, sectorRuntime);
        if (completed) {
          broadcastSystemChat(
            `[EVENT] Pirate Raid in ${event.sectorName} has been repelled! All defenders received bonus rewards.`,
          );
        }
      }
    }
  }

  if (eventTickCounter >= EVENT_ROLL_INTERVAL_TICKS) {
    eventTickCounter = 0;
    const newEvent = eventService.rollForEvent();
    if (newEvent) {
      broadcastSystemChat(`[EVENT] ${newEvent.description}`);
      if (newEvent.type === 'PIRATE_RAID') {
        const sectorRuntime = worldService.getSectorRuntime(newEvent.sectorCode);
        if (sectorRuntime) {
          eventService.spawnRaidHostiles(newEvent, sectorRuntime);
        }
      }
    }
  }
}
function tick() {
  const now = Date.now();
  const elapsedMs = Math.max(1, now - lastTickAt);
  lastTickAt = now;

  worldService.simulateWorldStep(elapsedMs, Array.from(state.activeConnections.keys()));
  worldService.regenerateResources(elapsedMs / 1000);
  planetService.simulateColonyTick(elapsedMs);
  processEventSystem();

  // Check for escort quest failures (escort NPC destroyed)
  for (const [characterId] of state.activeConnections.entries()) {
    const failedEscorts = questService.checkEscortQuestFailure(characterId);
    if (failedEscorts.length > 0) {
      const ws = state.activeConnections.get(characterId);
      if (ws && ws.readyState === WebSocket.OPEN) {
        wsSend(ws, 'escortQuestFailed', {
          failedQuests: failedEscorts,
          character: playerService.summarizeCharacter(characterId),
        });
      }
    }
  }

  for (const [characterId, ws] of state.activeConnections.entries()) {
    if (ws.readyState !== WebSocket.OPEN) {
      state.activeConnections.delete(characterId);
      continue;
    }

    if (ws.bufferedAmount > 256 * 1024) continue;
    wsSend(ws, 'tick', {
      now,
      elapsedMs,
      ...buildRealtimePayload(ws, characterId),
    });
  }
}

function startWorld() {
  lastTickAt = Date.now();
  return setInterval(tick, config.worldTickMs);
}
module.exports = { startWorld };
