# Dead Angle

A first-person shooter that runs in a browser: F.E.A.R.-like enemy AI, procedural areas, Red Faction-like
destruction, a story about people stuck in dreams ("The Quiet Hours"), vehicles, melee, a gravity house and a space battle.
No dependencies, no build step, no assets: everything is code. Keep it that way unless the owner asks otherwise.

Published (private) at https://claude.ai/artifact/Vi8tcjNeT4wNS1uUrUrean, artifact slug `e87e3d48-dacb-4de7-8e5a-98823251fc93`.
Publish only the 16 files in the project root that the game loads (index.html and the 15 scripts), never `tools/` or `versions/`.

## Running
- `.claude/launch.json` has the preview server "game": `tools/serve.ps1` on http://localhost:8123 (or the port in `PORT`, so that several copies can run).
- Plain `<script>` files sharing globals; a syntax error shows only when the page loads. Node may not be installed.

## Files, in load order
| File | Holds |
|---|---|
| gfx.js | maths (V, xf...), WebGL2 instanced renderer, materials, sky |
| guns.js | guns, pickups |
| areas.js, places.js | indoor area types; outdoor places and the clinic |
| world.js | cells, navigation grid, destruction, props, furniture, falling |
| bodies.js | character bodies and animation |
| ai.js, foes.js | Soldier, Squad and planning; special enemies |
| melee.js | melee weapons: swing, block, parry, throw |
| vehicles.js | helicopter, buggy, gunship |
| story.js | patients, dialogue, missions, voices, clinic hub |
| rifts.js | doors that join one dream to another |
| escher.js | Magda's house: gravity that sticks to surfaces (`Stick`, `Escher`) |
| space.js | Remy's war: `Fighter`, mothership, its interior (`Space`) |
| game.js | Player, Game loop, input, HUD, menu |

## Conventions
- Forward is -Z. Transforms are 12-number arrays. Navigation grid: 0.5 m, 3 storeys of 3.6 m, 24 m cells.
- Draw with `GFX.put(layer, mesh, M, size, col, {m,a,e,add,t})`.
- `Player.B` is set when gravity is sticky; anything using the player's up or look direction must handle it (`P.look()`, `P.at()`).
- A level with `L.own` ('escher', 'space') skips the normal garrison and rifts. `L.with` joins extra zones.
- Story step descriptions (`d`) must be functions, not strings.
- Enemies are fought with cover, flanking and suppression; nothing may float, and no route may dead-end.

## Testing
`tools/test.js` has helpers and bots. With the page open, run in its console:

    (0,eval)(await (await fetch('/tools/test.js?'+Math.random())).text()); boot0();

- `mission('juno',0)` loads a mission layer; patients: ines, marsh, oskar, juno, magda, remy; also `you`, `walkin`.
- `many(['ines'],{max:260,limit:90})` has a bot play missions (not magda or remy). `battle(300)` plays Remy's outside route, `battle(120,{inside:1,god:1,foot})` the inside one. `wander(90)` walks Magda's house.
- `bot(60,{fresh:1})` plays Endless (call `Story.hang();Game.story=0;Game.start('office')` first). `climbs`, `towers`, `features`, `peekTest`, `riftTest` check single systems. `shots([...])` makes a contact sheet. Errors collect in `__err`.
- One call longer than about 45 s of real time fails.
- The ship aims through the camera: a bot must set `Game.cam=P.camera()` before each tick.

`tools/patch.ps1` applies several exact replacements at once.

## Git
- The owner is not a programmer: do the Git work for them and explain it in plain language, without jargon.
- `main` is the good copy and must always be playable. Each idea gets its own branch, in its own worktree when several run at once.
- Commit finished, tested steps. Merge into `main` only when the owner says they want to keep the idea.
- There is no remote: nothing is uploaded to GitHub. The commit identity is a local placeholder, so no private email is stored.

## Versions
`versions/v1` to `v5` are snapshots of each published version (v5 = 2026-12-13). They are history: do not edit them, and leave
them out of searches. Add a new one whenever a version is published.

## Open points
- Difficulty in the mothership's corridors and in Magda's house has not been tested by a person.
- Voices use the browser's speech; quality varies, Edge usually has the best.

## Ideas for directions
- Controller support with aim assist, couch-readable text. Also the first step to Xbox, through Edge.
- An Xbox Developer Mode app.
- A remake in an engine (Godot, Unity, Unreal) for a real console release; PlayStation needs Sony's private tools.
- More patients and dreams, harder or easier modes.
