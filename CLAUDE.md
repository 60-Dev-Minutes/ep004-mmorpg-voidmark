# Voidmark engineering notes

Start with [README](README.md), [realm architecture](docs/architecture.md), [pilot manual](docs/game-manual.md) and [release backlog](docs/mvp-backlog.md). These supersede the original static map, extra ship slots and pre-3D backlog.

## Repository conventions

- Server: Node 22 CommonJS and Express with ws. Startup and shutdown belong in src/server.js. Keep routes in src/http, socket delivery and commands in src/realtime, and simulation scheduling in src/realm. Keep account ownership checks at command boundaries and business rules in services. Do not trust client positions or reward claims.
- Project news: flight/news.html loads without the flight renderer. Keep signups separate from save files, game entitlements and invitation distribution. Never commit addresses or private links.
- State: src/services/store.js maps. playerService owns pilot state. worldService owns sector simulation. Preserve old saves and protocol compatibility. Ship coordinates use x, y and vertical z. Zero is the legacy altitude.
- 3D: strict TypeScript and Three.js under flight. Classic: client/app.js and client/index.html. Serve both through src/server.js. Never edit dist, generated atlas images or node_modules.
- Avoid rebuilding form elements in tick handlers. Use textContent or escape untrusted values before building markup. Keep joystick, keyboard and reconnect behavior in sync.
- Database: PostgreSQL 16 with ordered SQL migrations and a versioned checkpoint. Never run two writable instances against one DB. Do not point tests or load generators at user saves.
- Run npm test, npm run build and npm run test:browser after changes. Browser tests need Chromium installed. For local WebSocket load use npm run loadtest:flight. See [deployment](docs/deployment.md) for scope, recovery and sizing.
