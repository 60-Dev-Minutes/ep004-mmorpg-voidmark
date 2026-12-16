# Voidmark | 60 Dev Minutes, Episode 004

![Voidmark: a Scout approaching a blue planet](promo/Voidmark-Cover.jpg)

A browser space RPG for a shared, persistent frontier. Fly in three dimensions through 100 linked sectors, land, mine, sell cargo, escort convoys, fight pirates and settle planets. The default WebGL 2 client and the Classic canvas client connect to the same authoritative Node.js game server.

**Private alpha:** invite codes are distributed to [60 Dev Minutes subscribers](https://60devminutes.substack.com/subscribe). **Get updates** on either login screen opens the separate Voidmark news list at `/news`. It does not issue codes, create accounts or sign you up for Substack. Local development allows open registration by default.

[Trailer](promo/Voidmark-Trailer.mp4) | [Vertical cut](promo/Voidmark-Vertical.mp4) | [Pilot manual](docs/game-manual.md) | [Architecture comparison](docs/architecture.md) | [Run a private alpha](deploy/pilot/README.md)

## Play locally

With Docker Desktop running, from this directory:

```sh
docker compose up -d --build
docker compose ps
```

Open [Voidmark 3D](http://localhost:4173/) or [Classic](http://localhost:4173/classic). Register for a recoverable login or use **Fly as guest** for a browser-bound session. Guest pilots are server records, not temporary sandboxes. Signing out loses guest access. The ship carousel previews models. Everyone starts with a Scout.

Select **Fly to Astra 0-0** to travel, or **Warp** for an immediate landing. Try holding W, steering with A/D and climbing with R. Press C for other cameras. On phones use the stick, drag the sky and tap the lift arrows. Settings includes an in-game guide. A WebGL failure offers Classic instead.

PostgreSQL 16 runs on host port 5433. Compose uses its internal port 5432 and migrates automatically. The named data volume survives ordinary restarts. Do not run two game processes against the same database or remove the volume to update. Local credentials are for development only.

Try [project news](http://localhost:4173/news) without a pilot or WebGL. Run `docker compose exec app npm run news:stats` for active addresses and signups in the last 7 and 30 days. See [news operations](docs/news.md) for unsubscribe links, mail delivery and configuration.

## Develop

Node 22, npm and a recent WebGL 2 browser. Use Docker for Postgres or omit DATABASE_URL for an ephemeral in-memory game. News signups require a database and fail explicitly without one.

```sh
npm ci
docker compose up -d postgres
npm run build
node --env-file=.env.example src/server.js
```

Stop the Compose app before running the host server. The example file matches the local database. For other credentials point --env-file at your private file. Plain npm start and npm run dev rebuild the client but do not load .env automatically. Rebuild after frontend changes. Vite bundles fonts, Three.js and icons locally. The build bakes procedural planet textures and generates the service worker manifest.

## Verify

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm run loadtest:flight
```

The browser suite starts a disposable server on port 4197. The flight load test uses port 4198, Docker and temporary sessions. Neither uses your Postgres data. See [deployment](docs/deployment.md) for test limits and how to validate a database upgrade.

## Documentation

- [Pilot manual and faction history](docs/game-manual.md)
- [Design decisions and 3D conversion assessment](docs/game-design.md)
- [World simulation, protocol and saves](docs/architecture.md)
- [Deployment, recovery and measured load](docs/deployment.md)
- [Quests and progression](docs/quest-balance.md)
- [Free and Enhanced accounts](docs/monetization.md)
- [Remaining release work](docs/mvp-backlog.md)
