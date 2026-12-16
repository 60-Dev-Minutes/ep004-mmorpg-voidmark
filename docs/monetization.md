# Account tiers

| Feature                                        | Free | Enhanced |
| ---------------------------------------------- | ---: | -------: |
| Pilots and total ships                         |    1 |        1 |
| Concurrent ordinary contracts                  |    2 |        5 |
| Open market listings                           |   10 |       35 |
| Sector access, hulls, skills, combat, colonies |  All |      All |

All players can refit a single ship and change paint. No tier grants direct damage, fuel, mining or travel bonuses. Daily missions have a separate board.

**Local demo only.** Pilot > Activate Enhanced calls /api/membership/upgrade. It grants 30 days without collecting payment. Free limits return on expiry. The configured priority number does not implement an actual login queue. Neither a cash shop nor recurring billing is live.

Before commercial release, disable demo activation, authorize grants from verified billing events, record an idempotent entitlement ledger and define refunds, expiry and treatment of over-limit existing listings. Keep payment state separate from game currency. Never advertise additional pilot or ship slots in this version.
