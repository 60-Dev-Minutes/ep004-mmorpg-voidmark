# Progression and rewards

Pilot level is capped at 10. The XP required for the next level is 130 + 95 times current level. First landing, 30 mined units and 15 sold units advance training in order. Counts accumulate across trips. Each new stage fills only missing levels up to its target. Completing training unlocks ordinary contracts. Pilot level 4 unlocks player trading, level 9 unlocks claims.

Suggested objectives for levels 4 through 10 are three sectors, five hostile kills, 250 mined units, one listing, three chat messages, a claim and a colony upgrade. They are not additional XP locks.

The server and flight guide share targets in `src/data/training.json`. A stage raises the pilot to its minimum level without removing banked XP. On restore, old pilots who finished training below level 4 keep their history and receive only the missing levels. Optional practice uses separate counters in the pilot snapshot and cannot award those levels again. Normal economic actions still count toward lifetime totals.

## Contract board

The source of truth is db/quest_templates.json. Ten templates per family have different level bands. These ranges are read from the 50 templates, not estimated multipliers.

| Family   | Quantity | Credits | Pilot XP | How progress counts                                                                                                     |
| -------- | -------: | ------: | -------: | ----------------------------------------------------------------------------------------------------------------------- |
| Mining   |    19-52 | 143-506 |   92-299 | Extract the named resource after accepting.                                                                             |
| Delivery |    13-38 | 123-438 |   82-268 | Carry the full stack and complete at a station. Named destinations in the fiction currently accept station equivalents. |
| Bounty   |     3-10 | 183-642 |  112-361 | Defeat matching pirate fighters. Outer-sector warlord wings have a different type.                                      |
| Scan     |      2-7 | 113-404 |   87-284 | Visit distinct sector/node pairs. Repeating a scan does not count twice.                                                |
| Escort   |      1-4 | 203-710 |  122-392 | Keep the convoy alive across sector crossings or relay jumps.                                                           |

Standard completions award ship XP equal to 65% of pilot XP, rounded down with a minimum of 10. From the fourth completion of the same template, credit payouts are 80%, rounded down. The counter is persistent, not a rolling 24-hour window. There are no automatic time, party or no-damage bonuses. Template material fields and advertised cooldowns should not be treated as fulfilled rewards or enforced timers.

Three dailies rotate at midnight UTC: mining, bounty and one of the other families. These use a separate completion action and twice the template credit and pilot XP. Login rewards start at 50 credits and 30 XP with a streak bonus. Daily slots are separate from ordinary contracts.

## Ship growth

Distance grants 0.55 ship XP per unit, excluding sector coordinate wraps. Mining grants 1.9 per accepted unit. Scans grant 15-24 pilot XP plus half that amount in ship XP rounded down, with a ten-second recharge. Ship thresholds are 80 + 58 times current ship level. Each level gives one point for mining, engine, fuel, hull or shield. Each skill has ten ranks.

The starter Scout holds 28, so training should be tested with a sell-before-30 trip. The Miner holds 48. A 38-unit delivery requires a larger hull than the Scout. Check a contract's quantity against the hold before accepting.
