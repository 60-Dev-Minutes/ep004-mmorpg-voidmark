# Project news and alpha invitations

Share `/news` on the deployed realm, or choose **Get updates** on either login screen. The page works without a WebGL context or an account.

## Two separate audiences

- **Voidmark news** collects voluntary signups for project updates and playtests. It is a single opt-in interest list, not proof of email ownership. No addresses are imported from player accounts.
- **[60 Dev Minutes](https://60devminutes.substack.com/subscribe)** is the subscriber channel for alpha invitations. The public link can be changed with `SUBSCRIBER_URL` (HTTPS). The game never sends the news list to Substack, checks a Substack login, or exposes a code. Distribute a code privately via a subscriber-only message. Pilot registration validates the shared `PILOT_INVITE`, not the subscriber identity. Codes can be forwarded. Rotate between waves as described in the [private alpha instructions](../deploy/pilot/README.md).
- Neither list is the in-game Enhanced tier.

## Measure interest

```sh
docker compose exec app npm run news:stats
# Or on a host with DATABASE_URL configured:
node src/scripts/news.js
```

The result contains only counts: `active` (distinct addresses currently on the list), `last_7_days` and `last_30_days` (current signups within each rolling period). Unsubscribing removes the row, so the numbers are not cumulative. There is no public report or address lookup. The command does not run migrations.

## Send an update

This release captures interest. It does **not** automatically send mail. Use a separate mailing tool with a verified sender and a per-recipient unsubscribe link. Retrieve only current subscribers in a private operator session. For example, with the correct origin substituted:

```sql
SELECT email,
       'https://voidmark.example.org/news#unsubscribe=' || unsubscribe_token AS unsubscribe_url
FROM project_news;
```

Treat addresses, opt-out URLs and backups as private. Do not log, commit or publish the results. Refresh the list before each send, respect any additional suppressions in the mailing tool, and discard temporary exports. Do not include the pilot invite code in these messages.

The token stays in a URL fragment until the visitor presses **Unsubscribe**. A mail scanner opening the page alone does not remove an address. The confirmation sends a POST that deletes the corresponding row. Duplicate signups leave the original date and link unchanged.

## Storage and failure modes

Migration 005 creates `project_news` outside game checkpoints. `POST /api/news/subscribe` accepts JSON with `email` and `consent: true`; `POST /api/news/unsubscribe` accepts a `token`. Both have a 2 KiB body cap and a five-request per minute per-IP limit per action. Success never discloses whether a row already existed. With no PostgreSQL, these endpoints return 503 rather than silently losing signups. A full database restore also restores the mailing list at that time: reconcile later opt-outs before sending anything.
