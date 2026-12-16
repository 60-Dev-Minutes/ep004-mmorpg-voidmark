const http = require('http');
const config = require('./config');
const playerService = require('./services/playerService');
const clanService = require('./services/clanService');
const onboardingService = require('./services/onboardingService');
const planetService = require('./services/planetService');
const achievementService = require('./services/achievementService');
const dbService = require('./services/dbService');
const statePersistenceService = require('./services/statePersistenceService');
const dbPersistenceService = require('./services/dbPersistenceService');
const { state } = require('./services/store');
const { fireAndForget } = require('./services/persist');
const { createApp } = require('./http/app');
const { attachGateway } = require('./realtime/gateway');
const { startWorld } = require('./realm/tick');

let worldTimer;
let lastSaveAt = 0;
let snapshotTimer = null;
let saveInFlight = null;

const server = http.createServer(createApp(() => lastSaveAt));
const wss = attachGateway(server);

function saveStateSnapshot() {
  if (!dbService.isEnabled()) {
    return Promise.resolve(false);
  }

  if (saveInFlight) {
    return saveInFlight;
  }

  saveInFlight = statePersistenceService
    .saveToDatabase()
    .then((saved) => {
      if (saved) lastSaveAt = Date.now();
      return saved;
    })
    .catch((error) => {
      console.error('Failed to save game snapshot:', error.message || error);
      return false;
    })
    .finally(() => {
      saveInFlight = null;
    });

  return saveInFlight;
}

async function bootstrap() {
  await dbService.init();
  if (dbService.isEnabled()) {
    await statePersistenceService.restoreGame(dbPersistenceService);
    for (const id of state.characters.keys()) playerService.stopPilotVector(id);
    if (config.snapshotSaveMs > 0) {
      snapshotTimer = setInterval(saveStateSnapshot, config.snapshotSaveMs);
    }

    // Persist planet economies every 60 seconds (offset by 30s from snapshot)
    setTimeout(() => {
      setInterval(() => {
        fireAndForget(dbPersistenceService.saveAllPlanetEconomies());
      }, 60_000);
    }, 30_000);
  } else {
    console.warn('DATABASE_URL not set. Running without PostgreSQL persistence.');
  }

  planetService.initializePlanetEconomies();
  clanService.seedDefaultClans();
  for (const characterId of playerService.getAllCharacterIds()) {
    onboardingService.reconcileTutorial(characterId);
    achievementService.ensureStats(characterId);
    const character = playerService.getCharacter(characterId);
    if (character) {
      onboardingService.onSectorEntered(characterId, character.sectorCode);
      achievementService.recordSectorVisited(characterId, character.sectorCode);
    }
  }

  if (config.pilot && !(await saveStateSnapshot())) throw new Error('Initial checkpoint failed');
  server.listen(config.port, config.pilot ? '127.0.0.1' : undefined, () => {
    worldTimer = startWorld();
    console.log(`Voidmark server running on http://localhost:${config.port}`);
  });
}

async function shutdown(reason) {
  try {
    if (!worldTimer) return;
    clearInterval(worldTimer);
    server.close();
    for (const socket of wss.clients) socket.terminate();
    if (snapshotTimer) {
      clearInterval(snapshotTimer);
      snapshotTimer = null;
    }
    if (saveInFlight) await saveInFlight;
    await saveStateSnapshot();
    await dbPersistenceService.saveAllPlanetEconomies();
    await dbService.close();
  } catch (error) {
    console.error(`Shutdown error (${reason}):`, error.message || error);
  } finally {
    process.exit(0);
  }
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

bootstrap().catch((error) => {
  console.error('Server bootstrap failed:', error.message || error);
  process.exit(1);
});
