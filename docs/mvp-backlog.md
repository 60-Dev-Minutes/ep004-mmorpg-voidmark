# Release backlog

The 3D build targets a local multiplayer playtest. The [design review](game-design.md) lists shipped behavior. Do not equate a successful local run with a production sign-off.

## Before public access

1. Replace development credentials, isolate Postgres and terminate HTTPS/WSS. Verify proxy-origin handling, connection quotas, session expiry, revocation and logout on every client.
2. Disable demo membership grants. Define guest retention, account recovery, reporting, blocking and chat moderation. Prevent accidental loss of a guest pilot when switching devices.
3. Establish transactional persistence for high-value trades, claims and membership changes. Exercise power loss between snapshots, backup rotation, restore drills and previous-version rollback.
4. Load test with Postgres enabled, concentrated station traffic, active PvE and PvP, concurrent trades, chat bursts and reconnect storms. Verify server load and browser frame time independently. Measure actual low-memory phone and tablet behavior.
5. Expand automation to include WebKit, Android touch, recovery under network changes and the level 9-10 colony loop in the browser. The current Chromium suite uses simulated mobile input. Do not claim complete coverage.

## Next game iteration

- Add explicit parties, group invitations, shared objectives beyond bounties and contribution-based loot. Current cooperation includes assist XP, shared bounty progress, chat and clan coordination.
- Author destination-specific delivery routes and enforce their exact endpoints. Add custom faction campaigns, persistence for dynamic events and a claim transfer/cooldown policy.
- Introduce authored interchange assets and lower-detail variants if art direction needs them. Current meshes and spherical textures are original procedural assets. Evaluate frame budgets before adding postprocessing.
- Add more landing environments, a buildable surface and meaningful colony logistics. Do not advertise free walking, procedural infinite expansion or seamless planetary re-entry yet.
- Test the next grid expansion against existing sector IDs and save migrations. A larger grid need not imply more server replicas.
