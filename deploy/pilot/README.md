# Private pilot operations

This is an example for a small private alpha, not the local Compose setup. Run one Node 22 process under systemd. Nginx terminates HTTPS/WSS for the game hostname only. Adapt the units, limits and paths to your machine. Never install this template over an existing virtual host as-is.

- Replace every occurrence of `voidmark.example.org` in `voidmark.nginx` with your own host. Set up DNS and a matching certificate before enabling TLS. The Certbot challenge root in this example is /var/www/voidmark-acme.
- Public routes: /, /classic and /news. The [news list](../../docs/news.md) is independent of pilot access. Only distribute the code privately to 60 Dev Minutes subscribers.
- Release: /opt/voidmark/current points to a root-owned versioned directory. No builds on this small host. The app runs as the unprivileged voidmark user and listens on 127.0.0.1:4174. Nginx overwrites the forwarded address; do not expose the backend.
- PostgreSQL 16 cluster: 16/voidmark, Unix socket only, port 5441, peer authentication. Database and non-superuser owner: voidmark. No local pilot data was imported.
- Registration: shared code for trusted testers, not a single-use invitation. Rotate PILOT_INVITE in /etc/voidmark/realm.env (root only, mode 0600) and restart voidmark to close an invitation wave. Rotating does not invalidate existing accounts. Keep the operator's copy outside the repository. Do not reuse personal passwords.
- Cap: eight concurrent authenticated ships. The account count is not capped. No guest or demo upgrade in pilot mode. This is a small playtest, not a durable real-money economy. Public registration, payments and higher concurrency require separate review.
- Example resource limits in the service unit: game 35% of one CPU, 200 MiB memory. Size PostgreSQL separately. Maintain headroom for other services.
- Configuration: PILOT_MODE=1, MAX_PLAYERS=8, PILOT_INVITE (random, at least 16 characters), PUBLIC_ORIGIN (exact HTTPS origin), PORT=4174, WORLD_TICK_MS=200, SNAPSHOT_SAVE_MS=5000, DATABASE_URL=postgresql://voidmark@localhost/voidmark?host=/var/run/postgresql&port=5441.

## Checks on the host

```sh
systemctl is-active voidmark postgresql@16-voidmark voidmark-backup.timer nginx
systemctl show voidmark postgresql@16-voidmark -p MemoryCurrent -p MemoryPeak -p NRestarts
curl -fsS http://127.0.0.1:4174/api/health
journalctl -u voidmark -n 30 --no-pager
systemctl list-timers voidmark-backup.timer
```

Health includes online count, capacity and last successful checkpoint in epoch milliseconds. Returns 503 after four missed intervals (minimum 20 seconds). A crash can roll back progress to the last checkpoint. Automatic backups are hourly, kept about 48 hours in /var/backups/voidmark on this host. They do not cover droplet loss. Copy encrypted backups off-host before expanding the alpha. Test restore into a new empty database, never over the live one.

## Update or roll back

Run npm ci, npm test, npm run build and npm run test:browser locally. Stage dist, client, src, db, deploy/pilot, package.json and package-lock.json under a new /opt/voidmark/releases directory. Install production dependencies with npm ci --omit=dev --ignore-scripts, or stage a clean production install locally if all dependencies remain platform independent. Never upload local .env files, dumps or credentials.

Stop only voidmark, run systemctl start voidmark-backup.service, and record the old symlink. Point /opt/voidmark/current at the staged release, start voidmark and check health. Restore the old symlink if necessary; for incompatible migrations use a separate restored database. Never run two writers on one realm. Only install updated systemd units or the dedicated Nginx site if changed, using systemctl daemon-reload or nginx -t followed by a graceful reload as appropriate.

## Validation

Local test/pilot.test.js exercises invite-only registration, origin checks, an occupied slot, pilot replacement and disabled demo upgrades. The initial online rehearsal used a disposable database and a different code: eight connected pilots sharing one sector, a ninth refused, a reconnect at capacity, and a restart retaining all nine accounts and the first pilot's mining progress. This was a short functional check, not a soak test. Keep load tests off this shared machine.
