# Voidmark 3D design review

## What changed

The former manual, roadmap, membership proposal and code described different games. The old roadmap listed a single static map, the runtime had 100 sectors, and the membership proposal promised multiple ships. The 3D release keeps one persistent pilot and hull per account, the 10 by 10 world, factions and existing services. It replaces the default map renderer and changes the simulation where depth affects gameplay. Classic remains available. This is one world, not a second save slot.

| Decision    | Shipped behavior                                                           | Reason                                                                                                |
| ----------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Flight      | Server-authoritative three-axis translation with local yaw, pitch and roll | Movement and range agree across clients. Roll is visual, not an extra speed bonus.                    |
| Cameras     | Chase, overhead tactical and cockpit with a flight overlay                 | Switch between immersion, navigation and first-person without changing physics.                       |
| Navigation  | Explicit Fly, local Warp and adjacent relay jumps                          | A target selection never spends fuel. The 3D map is not a teleport menu.                              |
| Discovery   | Public coordinates, private planet surveys                                 | Plot a route before knowing the value of deposits. First landing records intel by account.            |
| Fuel        | Only landed planets recharge. Emergency thrust remains.                    | Players can always reach a planet. Stations are trade hubs, not fuel stops.                           |
| Progression | Three training objectives, open progression to pilot level 10              | Sales before the 30th unit count. The starter ship does not need a larger hold.                       |
| Ships       | Five hulls, permanent skills, modules and paint                            | A purchase replaces a hull, not the pilot. No paid stat tier.                                         |
| Settlement  | Landed inspection, claim, crew, supply, tax and upgrades                   | A colony is a managed outpost. No terrain traversal, block building or population simulation offline. |
| Social      | Visible pilots in all sectors, global/sector/clan chat, player listings    | Shared targets and convoy play without mandatory grouping. No party reward splitting.                 |
| Combat      | Hostile AI and opt-in travel to PvP danger 4-5                             | Give beginners protected time and a reliable station refuge.                                          |

## Art and interaction

The client uses original geometry, not imported game assets. Hull sections, fins, turbines and cockpit glass are assembled in code. Paint and installed equipment alter the model. Instanced rock fields, rotating bodies, local sky textures, atmospheric shells, trails and surface buildings share a scene. Warp and touchdown transition into a separate landing site, not a seamless atmospheric simulation. Sound starts only on player request.

The map remains the main surface. Target controls and training occupy opposite corners. Keep forms and selectors mounted while ticks arrive. Side panels are for decisions, not mandatory scrolling during flight. Touch input must leave enough room to see the heading and the ship.

## Limits

The world is finite, deterministic and shared. Each sector has one station, one relay, a planet, a moon and three belts including two off-plane fields. Identifiers persist across deployments. Never renumber a sector that has a colony or active pilot. Add content by extending generation and validating links, existing IDs, travel costs and discovery keys before expanding beyond 100 sectors.

The remaining work is tracked in [release backlog](mvp-backlog.md). The [pilot manual](game-manual.md) covers playable rules and lore.
