# Voidmark: Pilot Manual

## First launch

The private alpha requires an invite code for registration. Codes are shared with [60 Dev Minutes subscribers](https://60devminutes.substack.com/subscribe). **Get updates** on either login screen is a separate email list for Voidmark development and playtest news. It does not grant access. Guest flight is available only on open development realms.

Sign in with your username or email. New accounts choose a call sign and allegiance. The fleet viewer previews five hulls. You start with one Scout, 500 credits and a full tank at New Horizon Station in Quadrant 0-0. The quick guest option uses a generated Aurora account and the local session. It cannot be recovered after sign-out, expiry or clearing browser data.

The ship lives on the server. Use only one tab per pilot. Opening another flight replaces the previous connection. If the server disappears, the cached scene is for viewing, not offline progress. Reconnect to resume.

## Flight school

The upper-left card follows your pilot. Press its title to collapse it or the book icon for all three goals. **Quests > Flight school** and **Settings > Flight school** open the same checklist. Use **Resume lesson** to return to the cockpit. In Classic, skipping the introductory tour does not complete these lessons.

1. **Land.** Select Astra 0-0 in the sky or Sector. Choose Fly for autopilot. Watch the planet approach, or use Warp to spend 20 fuel and arrive immediately. On landing, the view changes to the surface and Intel permanently reveals deposits, population, ownership and prices to your account. Landing advances training to level 2.
2. **Mine 30 units across trips.** Use **Mine ore** for your first extraction. Then choose **Fill hold** to run the mining laser as it cools down. Press **Stop mining** to interrupt. Leaving the planet, opening a panel, hiding the guide, losing focus or disconnecting also stops the run. It never restarts on its own. For individual cycles, press F or Mine about every 1.4 seconds. Intel lets you pick a deposit.
3. **Sell 15 units in total.** A Scout holds 28 units. When full, choose **Open cargo > Sell to colony** to sell without taking off. Alternatively, fly to New Horizon and use **Cargo > Sell at station**. Early sales count. Mine the remaining two units at the planet. If you already sold 15 or more, both remaining lessons finish together. Otherwise the guide shows the balance still due. Player listings are not training sales.

Graduation unlocks contracts and brings you to at least pilot level 4, the minimum for player trading. For a first job, select **Choose contract > Anomaly Sweep 1-1 > Accept**. Scan at your current dock, then fly to another site. Docking at a different site logs the second signal. Choose **Collect reward**, then **Complete** on the contract. Quests also lists daily missions, a login reward and suggested milestones through level 10.

**Replay:** Graduates can choose **Flight school > Replay training**. Practice has separate, saved lesson counts. If already on a planet, use the Dock prompt to confirm your landing. **End practice** returns to your career at any time. Your existing unlocks and contracts remain available. You use your actual ship, fuel and inventory; trades are real. Replaying does not repeat the level awards or the First Steps bonus.

## Flight deck

| Input                 | Action                                                          |
| --------------------- | --------------------------------------------------------------- |
| W / S                 | Forward / reverse thrust                                        |
| A / D or left / right | Turn                                                            |
| Up / down arrows      | Pitch up / down                                                 |
| R / V                 | Climb / descend independently of heading                        |
| Z / X                 | Roll                                                            |
| Drag space / scroll   | Steer / adjust camera distance                                  |
| C                     | Chase, tactical, cockpit                                        |
| G / B                 | Fly to selected navigation node / cancel autopilot              |
| E / F / Q             | Dock, mine, scan                                                |
| Space                 | Fire selected loadout at the target or nearest hostile in range |
| M / Esc               | Galaxy map / close overlay                                      |

On mobile, push the stick up or down for thrust and sideways for turning. Drag the sky to aim. Hold a lift arrow to change altitude. Use the command row to change camera, dock, mine, scan or fire. Sound is opt-in. For lower GPU cost choose Settings > Eco.

The reticle is a heading cue. Select a marker or use Sector > Target to aim. Range is three-dimensional, even if two blips overlap on the radar. Tactical looks down on the sector. The map shows the frontier, not the local altitude of ships. Named moons and belts can also be mined. Shard Delta is above the orbital plane and Deep Vein is below it.

## Range, fuel and jumping

- A normal sector spans 0 to 100 on each horizontal axis. Altitude ranges from -35 to +35. Cross an edge to enter the adjacent sector. The outermost edges stop at the frontier.
- Fly drives toward a node until the ship slows and docks. Manual thrust cancels the route. Dock works within 6 units. Automatic docking requires near-zero thrust, low speed and a distance of at most 4.2. Launch from a planet sets a station course. Thrust also leaves the surface.
- Warp is local to the current sector. It costs 20 fuel, needs at least 6 units of separation and recharges for 12 seconds. To jump between sectors, dock at a relay, open Sector and select a listed route. A relay jump costs 8 + twice local danger in fuel. Map also lets you select an adjacent route while docked.
- Full thrust burns 1.35 fuel per second before skills. Only a ship docked on a planet regenerates fuel, at 7.5 per second before skills. Stations do not refuel. Empty tanks still allow emergency flight, capped at 0.9 units per second. Head for a planet rather than attempting a warp.

## Ships

Prices are in credits. A station refit replaces your only hull without a refund. Empty excess cargo, offload crew and remove excess modules first. Ship experience, skills and compatible fittings stay with the pilot. Change hull paint in Ship.

| Mk I        | Price | Cargo | Mine per cycle | Hull / shield | Slots | Crew |
| ----------- | ----: | ----: | -------------: | ------------: | ----: | ---: |
| Scout       |     0 |    28 |              2 |      120 / 90 |     1 |    4 |
| Miner       |  2400 |    48 |              5 |      130 / 80 |     2 |    6 |
| Interceptor |  5200 |    24 |              1 |     170 / 130 |     3 |    6 |
| Hauler      |  5800 |    85 |              2 |     220 / 120 |     2 |   12 |
| Cruiser     | 14500 |    66 |              3 |     320 / 260 |     4 |   20 |

Each ship level gives a skill point. Mining, engine, fuel, hull and shield each have ten ranks. Open Ship to allocate points and fit modules. Pilot level and ship level are separate. Flight and mining award ship XP. Scans, contracts and combat are sources of pilot XP.

## Conflict and safety

Hostiles patrol and pursue eligible pilots. Pick Mining Laser, Pulse Cannon or Rail Driver in the selector and use Fire. Shields absorb damage before hull. Nearby pilots can fight the same enemies. The final hit gets the normal kill reward. Pilots who hit that NPC within the last 15 seconds earn half pilot and ship XP plus matching bounty credit if still connected, in-sector and not respawning. Do not expect a shared wallet or automatic party loot.

Danger 4 and 5 sectors allow player combat. Red dots on the galaxy map mark these sectors. A new pilot gets one hour of protection measured from creation, not time played. The nine-unit station zone and docking on your own planet also protect you. Protected pilots cannot engage each other in PvP. Empty sectors and offline pilots do not participate in normal combat.

Destruction costs cargo, crew and 15% of credits. The ship returns to a station with partial hull, no shield, full fuel and a ten-second recovery timer. Keep reserve funds and sell before exploring the outer quadrants.

## Markets and colonies

Cargo sells directly at stations or at local colony prices. A colony's demand changes when goods arrive. Trade lists player orders. Dock at a station to create or buy a listing. Set quantity and unit price. Listed cargo leaves the hold. Buyers can fill part of an order. Cancellation requires room to recover the remainder.

At level 9, land on an unclaimed planet and use Intel to claim it for 2200 credits. Owners earn income when others trade or mine there. Colony tax starts at 8%. Manual upgrades cost 1400 times the current level, up to level 5. Recruit crew at a station for 50 credits each. Use Cargo to drop crew as settlers on a planet. Supply water ice, construction materials, energy and advanced goods to support the population. New structures appear with colony level. You manage a landing site, not a walkable surface.

## After the Ember Collapse

The last public transmission before the Collapse was a maintenance request. The gate crews wanted six replacement coils. By morning the inner systems were silent. A generation later, pilots still draw a hollow V beside a route no one has returned from. The mark is a warning, and for some a job offer.

**Aurora League / Solar Wardens.** The first convoy out of New Horizon carried engineers instead of soldiers. They repaired one relay every winter and left a free distress channel on each. The Wardens still keep that promise, even for Syndicate crews who refuse to pay the station levy.

**Iron Syndicate / Forge Fleet.** When relief ships stopped arriving, the foundries cut their own docking rings into spare parts. Three shipyards survived by sharing ore, air and a single tug. Their successors now escort every shipment and insist that whoever keeps the furnaces lit deserves to set the price.

**Outland Collective / Rift Nomads.** The inner systems wrote off twelve survey vessels. Eleven returned a decade later with farms in their holds and a map of the dark lanes. The twelfth still broadcasts a beacon. The Nomads resist permanent borders and sell passage through routes they will never put on a public chart.

Global chat reaches the server. Sector reaches your current quadrant. The third channel is your faction until you join a player clan, then it becomes private clan chat. Find pilot IDs in Pilot. Use Clan network to create a clan for 5000 credits, invite pilots or accept an invitation.
