# Dead Angle

A first-person shooter that runs in a browser: F.E.A.R.-like enemy AI, Red Faction-like destruction, smart guns, vehicles, melee,
and a story told in dreams, playable from two sides, in two parts: "Four Floors Down" (a heist, mostly on foot) and "The Open Doors"
(five battles with vehicles, a space battle and a walking colossus). Plus Battles (flag-capturing, two armies) and Endless, a procedural building.
It is a Christmas present for the owner's brother, who likes Battlefield and Star Wars Battlefront 2 (2005).
No dependencies, no build step, no assets: everything is code. Keep it that way unless the owner asks otherwise.

Published, both private:
- Version 5 (the old clinic story): https://claude.ai/artifact/Vi8tcjNeT4wNS1uUrUrean, slug `e87e3d48-dacb-4de7-8e5a-98823251fc93`.
- Version 6 (this redesign): https://claude.ai/artifact/PWDAPEt8rwJBDco8CNfFT9, slug `b63d1d64-8551-48c0-be30-9cf4cfa619c4`.
- Version 7 (Part Two, battles, space, perks): see the end of this file.

Publish only the files in the project root that the game loads (index.html, the scripts it names, and sculptor.js, which models.js starts
as a background worker), never `tools/`, `docs/`, `shelf/`, `gift/` or `versions/`.
`tools/gift.ps1` packs everything into one file, `gift/Dead Angle.html`, that opens with a double-click and needs no internet. Run it again after
every change. Names for the title page go into `GIFT` at the top of menu.js.

## Running
- `.claude/launch.json` has the preview server "game": `tools/serve.ps1` on http://localhost:8123 (or the port in `PORT`, so that several copies can run).
- Plain `<script>` files sharing globals; a syntax error shows only when the page loads. Node is not installed; Python may be.

## Files, in load order
| File | Holds |
|---|---|
| maths.js | maths (V, xf...), material and mesh numbers; also used by the worker |
| gfx.js | WebGL2 instanced renderer, skinned models, materials, sky |
| models.js, sculptor.js | realistic people, hands and guns, sculpted from shapes in background workers; outfits in `LOOKS` |
| guns.js | guns, pickups |
| areas.js, places.js | indoor area types; outdoor places |
| world.js | cells, navigation grid, destruction, props, furniture, falling |
| bodies.js | character bodies and animation |
| ai.js, foes.js | Soldier, Squad and planning; special enemies |
| melee.js | melee weapons: swing, block, parry, throw |
| vehicles.js | helicopter, buggy, tank, strider, gunship |
| smart.js | lock-on and bullets that steer, for the player and for hunters |
| war.js | battles between two armies: posts with flags, soldiers (`Trooper`), tanks and striders (`Armor`), the deploy screen, kits |
| perks.js | experience, ranks, perks |
| story.js | building blocks for missions (`Mods`), side jobs (`Jobs`), upgrades (`UPS`), dialogue, radio, saving, the `Story` runner |
| city.js | the rainy night city: streets, shops, flats, towers; `district()`, `crown()` |
| rifts.js | doors that lead into a stranger's dream |
| heist.js | the story itself: `CAST`, `SCRIPT`, `MISSIONS`, `ENDINGS`, and the map screen |
| battles.js | the maps of the Battles menu; `land()`, levels laid out with letters |
| space.js | the space battle: two capital ships, interceptor, bomber, boarding the enemy ship (a second map in the same grid) |
| colossus.js | the walking giant of the last mission: feet on the crossings, three knees, then the heart |
| second.js | Part Two: five missions (`MISSIONS` 6 to 10), `Front` (a story battle), more side-job types, its endings |
| pad.js | Xbox controller: movement, aim help, vibration, moving through menus |
| menu.js | title, side choice, mission replay, options |
| game.js | Player, Game loop, input, HUD |

`shelf/` holds what the owner asked to set aside and may want back: clinic.js (the old story), escher.js (Magda's house), space.js (the old space battle; the new one is in the root).
They are not loaded. Some hooks for them remain in game.js (`Player.B`, `L.own`) and do nothing.

## The story
- Part One, six missions: city, hotel, desert, snow fortress, the bottom, and three timed stages back up. Each has a main job and side jobs in any order; side jobs give upgrades.
- Part Two, five missions: mail (desert, helicopter), march (snow, strider), plum (garden, defence), night (space), giant (city, the colossus).
  The strangers from behind the odd doors in Part One will not wake up, and their dreams have run together into one war. It starts after
  the end of Part One, or straight from the menu ("Skip to Part Two"). Missions with `war:1` are fought with war.js.
- Two sides, `Story.save.role`: 'crew' (Rook, in on it) and 'mark' (Adrian Vale, who thinks it is an ordinary night until mission 3). Same places, other texts and steps.
- A text can be a string or `{crew, mark}`. Step descriptions (`d`) must be functions.
- A mission is `{make(S) -> level, plan(S,L) -> adds steps, jobs(S,L), rewards, rifts, above, crown, stages}`.

## Conventions
- Forward is -Z. Transforms are 12-number arrays. Navigation grid: 0.5 m, 3 storeys of 3.6 m, 24 m cells.
- Draw with `GFX.put(layer, mesh, M, size, col, {m,a,e,add,t})`.
- Enemies are fought with cover, flanking and suppression; nothing may float, and no route may dead-end.
- Anything shown on screen must be reachable with a controller: menus carry `data-nav`, back buttons `data-back`; key names in tips use `{e}`-style marks or `<kbd>`, which pad.js translates.

## Testing
`tools/test.js` has helpers and bots, `tools/stage.js` views. With the page open, run in its console:

    for (const f of ['test','stage']) (0,eval)(await (await fetch('/tools/'+f+'.js?'+Math.random())).text()); boot0();

- `mission('city','mark')` loads a mission from one side; ids: city, hotel, desert, snow, limbo, kick (third value: stage 0 to 2), mail, march, plum, night, giant.
- `runs([['city','crew',1],['snow','mark']],{max:500,limit:120})` has a bot play missions in the background (1 = side jobs first, `god:0` to let it die); read the result with `await wait9()`.
- `blocks()`, `towers()`, `down()` check stairs and roofs, `riftTest(0)` the doors. `later(['city','snow'],down)` runs a check on several missions.
- `padOn(); pad({b:[7],l:[0,-1]},frames)` pretends to be a controller. `starts([...])`, `propShow('car')` make contact sheets. Errors collect in `__err`.
- `battle(0..4)` loads a battle, `fight(30)` lets it run; `battle(4)` is space, then `orbits('land'|'fly'|'bomb', 300, {god:1})`.
- `go2([['mail','crew']])` (tools/go.js) runs bots without vehicles, `st()` shows how far they are; `later([...],reach)` checks that every side job can be walked to.
- `see(p,yaw,pitch)`, `seeB(distance,yaw,height,pitch)` put the camera somewhere, `see0()` gives it back. The page is slow while the browser pane is hidden.
- `bot(60,{fresh:1})` plays Endless (call `Story.hang();Game.story=0;Game.start('office')` first).
- One call longer than about 45 s of real time fails. `mission()` switches saving off until the page is reloaded.

`tools/patch.ps1` applies several exact replacements at once.

## Git
- The owner is not a programmer: do the Git work for them and explain it in plain language, without jargon.
- `main` is the good copy and must always be playable. Each idea gets its own branch, in its own worktree when several run at once.
- Commit finished, tested steps. Merge into `main` only when the owner says they want to keep the idea.
- There is no remote: nothing is uploaded to GitHub. The commit identity is a local placeholder, so no private email is stored.

## Versions
`versions/v1` to `v6` are snapshots of each published version (v5 and v6 = 2026-12-13). They are history: do not edit them, and leave
them out of searches. Add a new one whenever a version is published.

## Open points
- Nobody has played the redesign by hand yet: difficulty, story pace and aim help were only tested by bots.
- The controller was tested with a pretend one, not a real pad or an Xbox. Frame rate on an Xbox is unknown; the picture sharpness adapts by itself, and "Best graphics" can be turned off.
- Voices use the browser's speech; quality varies, Edge usually has the best.

## Ideas for directions
- Bring back the space battle and Magda's house from `shelf/` as edited missions.
- An Xbox Developer Mode app.
- A remake in an engine (Godot, Unity, Unreal) for a real console release; PlayStation needs Sony's private tools.
