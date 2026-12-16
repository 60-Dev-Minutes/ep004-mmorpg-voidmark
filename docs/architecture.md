# Realm architecture

## What changed

| Area | Original canvas game | Current Voidmark |
| --- | --- | --- |
| Browser | JavaScript canvas, flat map and flight controls | TypeScript, Three.js, three cameras, altitude and mobile flight controls. Classic still runs at `/classic`. Both use the same save. |
| World | 100 sectors, server-authoritative movement, mining and trading | The same grid and stable IDs. Altitude affects range. Older saves default to zero altitude. |
| Server | API handlers, socket commands, ticks, event processing and saves in one entry point | Separate HTTP, realtime and simulation modules. One authoritative Node process still owns the realm. |
| Persistence | Checkpoints and relational records; manual and startup migrations had separate runners | One ordered migration runner. The version 2 checkpoint preserves the full pilot state. News is an independent SQL table, not part of game saves. |
| Access | Open registration and demo membership | Local development stays open. The hosted pilot uses invite-only registration, capacity and origin checks. Project news is public and never confers access. |
| Delivery | Static canvas shell | Vite builds the 3D and news pages separately. Generated assets, local secrets and promotional media stay out of runtime images where not needed. |

The 3D renderer, pilot restrictions and checkpoint upgrade preceded the source cleanup. This release separates responsibilities, consolidates migration execution and adds subscriptions. It does not introduce sharding, Redis or distributed writers.

```text
3D + Classic ------ HTTPS /api ------ src/http ----------+
              +---- WSS /ws -------- src/realtime ------+-- game services + in-memory realm
                                    src/realm/tick ----+     | checkpoint + relational writes
News page --------- POST /api/news -- newsService ----------- PostgreSQL 16 (separate table)
```

## Ownership

One Node.js 22 process owns a realm. Express serves dist at /, the old canvas at /classic, the account API, shipyard, quests and economy. The ws endpoint /ws runs on the same port. PostgreSQL 16 stores durable data. No Redis, physics plugin, asset CDN or second simulation process is required.

- `src/server.js`: process startup, restore, checkpoints and graceful shutdown.
- `src/http/`: static files, health, account and ownership checks, and routes grouped by game feature. `news.js` uses a smaller body limit and its own rate limit.
- `src/realtime/`: WebSocket upgrades, pilot sessions, commands, message delivery and per-client delta construction.
- `src/realm/tick.js`: event cadence, AI, resources, colonies, escort failures and player tick scheduling.
- `flight/news.html` and `news.ts`: standalone [news signup and unsubscribe](news.md). No game account, bearer token or WebGL required.

- flight/main.ts: access, socket lifecycle, snapshot merge, flight HUD, radar and map actions.
- flight/input.ts: keyboard, drag, joystick and release on blur. Flight sends vectors, never positions.
- flight/space.ts and models.ts: Three.js scene, mesh batching, geometry, atmospheric shader, interpolation, visual targeting and landing.
- flight/panels.ts and console.ts: account-bound actions, chat, sector list, icons and optional Web Audio.
- src/scripts/atlas.js: deterministic local JPEG texture bake. offline.js fingerprints built assets and the Classic shell for the service worker.
- src/data/world.js: stable sector graph and coordinates. src/services/worldService.js owns travel, AI, range, mining and combat. playerService.js owns pilot and hull state. Other services handle the market, progression, daily missions, reputation, chat and ownership.

## Protocol

1. POST /api/register or /api/login. Use the returned bearer token for GET /api/me. POST /api/characters once with a call sign and faction if no pilot exists.
2. Connect to /ws. Send an auth message with token and characterId. The server checks account ownership and replaces a previous socket for this pilot (4001). Do not reconnect automatically after replacement.
3. A snapshot contains world, character and activeQuests. Later ticks contain partial characterRealtime fields and either a full world or worldDelta. Merge top-level fields. Lists replace lists. A missing delta means unchanged, not zero. A sector transition needs a full world. Re-request snapshot after actions changing static intel, inventory or onboarding.
4. Send pilot with x, y, z components, or stoppilot. A missing z means zero thrust. Use move or warp with nodeCode and jump with sectorCode. Dock, mine, scannode, selectweapon, fire, chat and chathistory use the same connection. The server rejects unavailable actions. Chat is filtered on both live delivery and history.
5. HTTP handles purchases and account management. Include characterId in the query for reads or JSON body for commands. After a write, refresh the pilot snapshot. Never grant money, damage, ownership or inventory locally.

## Simulation and rendering

Compose ticks every 200 ms. The host default is 250 ms unless configured. The server clamps elapsed time to 50-450 ms and normalizes thrust to length one. Horizontal sector coordinates span 0-100, vertical coordinates -35 to 35. Three.js uses (game X, game altitude, game Y). The renderer interpolates remote transforms and extrapolates local movement briefly. Large jumps reset smoothing. Authoritative interactions use game space, not rendered bounding boxes.

Only connected pilots advance. Sector buckets restrict full hostile AI to populated areas. World deltas include up to 24 nearby peers and current NPCs. A slow socket with more than 256 KiB queued skips ticks. The client updates the weapon selector only outside an active selection. Classic uses the same server and projects movement onto the horizontal plane. Use 3D or autopilot for elevated targets.

## Persistence

Database initialization and `npm run migrate` both apply `db/migrations/*.sql` in order using `dbService`. Migration 004 allows a null node while travelling and non-integer hull, shield and ship XP. Migration 005 adds project news without changing player records. The historical files under `db/legacy` are not applied. Credits in the relational schema correspond to coin in the simulation.

The version 2 JSONB checkpoint is the authoritative complete flight save. It includes inventory, modules, pilot and ship state, chat, discovery sets, market, colony data, reputation, clans, dailies and ID counters. Serialized collections are rebuilt as Maps and Sets. Accounts and sessions are also merged from relational tables on startup. Version 1 uses available normalized records and supplements matching pilots with checkpoint data. Absent altitude defaults to zero. NPC positions, short-lived effects, world events and depleted resource nodes are not durable.

The default Compose checkpoint interval is three seconds, plus a final save on orderly shutdown. A crash can lose changes after the last successful checkpoint. Normalized writes for individual actions are not a transaction log. Never start a second writer for the same database. Treat snapshots as sensitive, including session hashes, password hashes and chat.

## Caching

The build generates dist/service-worker.js. Install preloads a versioned list of same-origin static assets. The worker tries the network first for navigation. It does not cache API or socket messages. The 3D client separately stores a recent flight snapshot locally for a read-only scene. Sign-out removes the local token and both clients' snapshots. Service workers need localhost or HTTPS. A phone connecting over plain LAN HTTP cannot be used to validate installation or offline behavior.
