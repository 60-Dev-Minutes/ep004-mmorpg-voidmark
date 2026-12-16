const { WebSocket } = require('ws');
const playerService = require('../services/playerService');
const chatService = require('../services/chatService');
const { state } = require('../services/store');

function wsSend(ws, type, payload) {
  if (ws.readyState !== WebSocket.OPEN) {
    return;
  }

  ws.send(JSON.stringify({ type, payload }));
}
function broadcastShot(id, fire) {
  const { sectorCode, origin, target, weapon, hit, destroyed } = fire;
  for (const [other, socket] of state.activeConnections) {
    if (other === id || playerService.getCharacter(other)?.sectorCode !== sectorCode) continue;
    if (socket.bufferedAmount < 256 * 1024) {
      wsSend(socket, 'shot', { origin, target, color: weapon.color, hit, destroyed });
    }
  }
}

function wsBroadcastChatMessage(message) {
  for (const [characterId, socket] of state.activeConnections.entries()) {
    if (socket.readyState !== WebSocket.OPEN) {
      continue;
    }
    const character = playerService.getCharacter(characterId);
    if (!character) {
      continue;
    }
    if (!chatService.canDeliverToCharacter(message, character)) {
      continue;
    }
    wsSend(socket, 'chatMessage', { message });
  }
}

module.exports = { wsSend, broadcastShot, wsBroadcastChatMessage };
