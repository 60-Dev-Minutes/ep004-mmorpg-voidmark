# Operating one Voidmark realm

## Local startup

```sh
docker compose up -d --build
docker compose ps
curl -fsS http://localhost:4173/api/health
docker compose logs --tail=60 app
```

Compose runs the compiled game as a non-root Node 22 user and Postgres 16 with a persistent volume. Game: http://localhost:4173, Classic: http://localhost:4173/classic, Postgres host port: 5433, container port: 5432. No separate migration step is needed. PORT, WORLD_TICK_MS, SNAPSHOT_SAVE_MS and DATABASE_URL are read from the environment. Defaults for a host process differ from Compose. See .env.example. With no DATABASE_URL the game is ephemeral.

For frontend iteration outside Docker, stop the app, keep Postgres running and follow the host commands in the README. After a build, reload the page. The worker cache has a content-derived version. Use a fresh browser context to diagnose a stale installed shell. The Classic and 3D clients must share an origin to share the login.

## Safe updates

Build before stopping the current app. Do not run concurrent writers against a database. Stop the app gracefully for a final checkpoint. Back up outside the repo and protect dumps like credentials.

```sh
docker compose build app
docker compose stop app
umask 077
mkdir -p "$HOME/.voidmark-backups"
backup="$HOME/.voidmark-backups/realm-$(date +%Y%m%d-%H%M%S).dump"
docker compose exec -T postgres pg_dump -U voidmark -Fc voidmark > "$backup"
docker compose exec -T postgres pg_restore -l < "$backup" > /dev/null
docker compose up -d app
```

Recovery drill: restore to an **empty, separate** database, never over the active one. Choose a fresh name if the example exists.

```sh
docker compose exec -T postgres createdb -U voidmark voidmark_restore
docker compose exec -T postgres pg_restore --exit-on-error --no-owner -U voidmark -d voidmark_restore < "$backup"
PORT=4192 DATABASE_URL=postgres://voidmark:voidmark@127.0.0.1:5433/voidmark_restore node src/server.js
```

Check existing pilot counts, log in, change paint, move to a different sector, mine an elevated asteroid, then stop and start the verification process. Verify the original session and a fresh login restore location, altitude, XP, paint, credits and cargo. For rollback, point the old build at a restored pre-upgrade database after stopping the new writer. Retain the failed database for inspection. Never use down -v as an update step.

## Load tests

```sh
npm ci
npm run build
npm test
npx playwright install chromium
npm run test:browser
npm run loadtest:flight
TARGET_VUS=100 SESSION_SECONDS=120 npm run loadtest:flight
```

The flight runner starts a disposable in-memory realm on port 4198 with generated sessions, runs Grafana k6 via Docker, then removes temporary sessions. It never registers against the main realm. Each virtual user holds one socket, authenticates, requests history, steers in three axes every 400 ms and sends a sector message. Pilots spread evenly over the grid. Thresholds: all authenticated, zero game errors, p95 tick spacing below 350 ms and p95 input acknowledgement below 300 ms. Acknowledgement measures command processing, not the time until the next rendered frame.

Observed on the local development machine after splitting the server, 16 December 2026:

| 45-second scenario             |    Result |
| ------------------------------ | --------: |
| Simultaneous sessions          |       500 |
| Successful authentication      | 500 / 500 |
| Game errors                    |         0 |
| Tick messages                  |    111940 |
| Tick gap p95                   |    213 ms |
| Input acknowledgement p95      |     18 ms |
| Client receive rate, aggregate |  8.3 MB/s |

This is a short loopback simulation with five pilots per sector, **not** a production guarantee. It excludes real account creation, Postgres writes, public network latency, client rendering, busy markets and heavy combat in a single sector. The older ws-500-smoke.js and ws-500-realtime.js create accounts via HTTP. Use only against disposable targets. They are subject to registration rate limits and are not the source of the table.

## Before public deployment

- Start a staging trial with one high-clock 4-vCPU / 8 GB app node and a private 4-vCPU / 8-16 GB SSD-backed Postgres instance in the same region. This is a sizing hypothesis. Benchmark with live persistence, realistic network delays and a crowded starting system. Measure sustained bandwidth, CPU, event loop delay, socket backlog, checkpoint latency, DB growth and player-visible latency.
- Terminate HTTPS/WSS at a proxy with WebSocket upgrades and long-lived connection timeouts. Expose only the proxy. Use a private DB network and replace every local password and connection string. Configure proxy trust explicitly for rate limiting.
- Keep one authority per realm. Sticky routing alone cannot synchronize pilots, markets, chat or ownership. To scale beyond one process, assign exclusive sector ownership, transactional cross-sector handoff and a durable shared economy before adding writers.
- Health reports process availability in local mode. In private alpha mode it also checks checkpoint freshness. Monitor save errors and backup restores. Run a sustained soak with restarts, packet loss and trading. Test real mobile hardware before publishing performance claims.
- Demo membership grants, throwaway guest accumulation, browser-side bearer storage, moderation and crash recovery are release risks. Review the [release backlog](mvp-backlog.md).
