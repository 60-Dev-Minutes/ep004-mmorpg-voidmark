const worldService = require('../services/worldService');
const playerService = require('../services/playerService');

function buildRealtimePayload(ws, characterId) {
  const worldDelta = worldService.getRealtimeWorldDelta(characterId);
  const characterRealtime = playerService.summarizeCharacterRealtime(characterId);
  const payload = {};

  // Delta compression: only send characterRealtime fields that changed
  const lastSent = ws.session?.lastCharacterRealtime;
  if (lastSent && characterRealtime) {
    const delta = {};
    let hasChange = false;
    for (const key of Object.keys(characterRealtime)) {
      const cur = characterRealtime[key];
      const prev = lastSent[key];
      // Always include recentActions if present
      if (key === 'recentActions') {
        if (cur && cur.length > 0) {
          delta[key] = cur;
          hasChange = true;
        }
        continue;
      }
      // Deep compare via JSON for objects, strict equality for primitives
      if (typeof cur === 'object' && cur !== null) {
        if (JSON.stringify(cur) !== JSON.stringify(prev)) {
          delta[key] = cur;
          hasChange = true;
        }
      } else if (cur !== prev) {
        delta[key] = cur;
        hasChange = true;
      }
    }
    // Always include characterId for identification
    delta.characterId = characterRealtime.characterId;
    payload.characterRealtime = hasChange ? delta : { characterId: characterRealtime.characterId };
  } else {
    payload.characterRealtime = characterRealtime;
  }

  // Cache for next tick comparison
  if (ws.session) {
    ws.session.lastCharacterRealtime = characterRealtime;
  }

  if (!ws.session?.lastSectorCode || ws.session.lastSectorCode !== worldDelta.sectorCode) {
    const world = worldService.getWorldSnapshot(characterId);
    if (ws.session) {
      ws.session.lastSectorCode = world.sectorCode || ws.session.lastSectorCode;
    }
    payload.world = world;
  } else {
    payload.worldDelta = worldDelta;
  }

  return payload;
}

module.exports = { buildRealtimePayload };
