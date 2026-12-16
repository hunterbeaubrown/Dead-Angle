# Dead Angle

A first-person shooter that runs in a browser: F.E.A.R.-like enemy AI, Red Faction-like destruction, smart guns, vehicles, melee,
and a story told in dreams, playable from two sides, in two parts: "Four Floors Down" (a heist, mostly on foot) and "The Open Doors"
(five battles with vehicles, a space battle and a walking colossus). Plus Battles (flag-capturing, two armies) and Endless, a procedural building.
It is a Christmas present for the owner's brother, who likes Battlefield and Star Wars Battlefront 2 (2005).
No dependencies, no build step, no assets: everything is code. Keep it that way unless the owner asks otherwise.

Published:
- Version 5 (the old clinic story): https://claude.ai/artifact/Vi8tcjNeT4wNS1uUrUrean, slug `e87e3d48-dacb-4de7-8e5a-98823251fc93`.
- Version 6 (this redesign): https://claude.ai/artifact/PWDAPEt8rwJBDco8CNfFT9, slug `b63d1d64-8551-48c0-be30-9cf4cfa619c4`. Public since 2026-12-14 at the latest (the sharing was changed after publishing): ask before changing it.
- Version 7 (Part Two, battles, space, perks), private: https://claude.ai/artifact/Pkvzu1np9fF94y9ioGduFu, slug `b84b4f6a-4838-4672-80f5-0ccd5ca6ad40`.
- Version 8 (faster, limbo, climbing, own soldier voices), private: https://claude.ai/artifact/DDrW1NfKiCKFWQVEQCCV1p, slug `62f9183d-6b01-4b19-9c4e-df6a531ce927`.
- Version 9 (stealth, dream arts, guard beats, offices, new side jobs), private: https://claude.ai/artifact/TG7jtJbrzAKj6Gqo2BNz8h, slug `d4a9ea3d-cdc3-4f2d-b2bb-7bb6830c3cca`.
- Version 10 (underground maps, rooms over shops, duel), private: https://claude.ai/artifact/6ftSkanvsNPF29oeNP6EvW, slug `2deba8f8-ba0f-4296-8499-cf287806437b`.
- Version 11 (Sleepwalk: the open world of doors, the House), private: https://claude.ai/artifact/BvYpsyPHxmSVGVnNtVUzLY, slug `58756b68-e51d-4098-89f7-2acada0dc609`.
- Version 12 (missions joined by doors, peaceful Sleepwalk, walking together), private: https://claude.ai/artifact/DuMBwYSadUVkm6q8Bgw5DN, slug `687cc819-c94d-44c2-8645-72479c4a6e3d`.
- "Dead Angle 1.11" (the weapon wheel; branch `claude/dead-angle-1.11`, snapshot `versions/v1.11`), private: https://claude.ai/artifact/RQwwsQRyQNMMmTwQrghNyA, slug `c5b34bd6-2543-499f-b4f1-526745b530bd`.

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
| quality.js | graphics presets and settings; the automatic mode that watches the frame rate |
| models.js, sculptor.js | realistic people, hands and guns, sculpted from shapes in background workers; outfits in `LOOKS` |
| guns.js | guns, pickups |
| areas.js, places.js | indoor area types; outdoor places |
| world.js | cells, navigation grid, destruction, props, furniture, falling; lamps hanging high on long cords get a solid top to land on (`perch`), never over stairs |
| bodies.js | character bodies and animation |
| ai.js, foes.js | Soldier, Squad and planning; special enemies |
| melee.js | melee weapons: swing, block, parry, throw |
| vehicles.js | helicopter, buggy, tank, strider, gunship |
| smart.js | lock-on and bullets that steer, for the player and for hunters |
| war.js | battles between two armies: posts with flags, soldiers (`Trooper`), tanks and striders (`Armor`), the deploy screen, kits |
| perks.js | experience, ranks, perks |
| story.js | building blocks for missions (`Mods`), side jobs (`Jobs`), upgrades (`UPS`), dialogue, radio, saving, the `Story` runner |
| limbo.js | deaths that matter: threads, and the walk through limbo when they run out (`Limbo`) |
| voice.js | the soldiers' voices, made from nothing: a throat with five resonances, then a helmet radio (`Voice`). Only words in `WORDS` can be said |
| climb.js | vaulting and mantling (`Climb`) |
| stealth.js | the quiet way: guard posts, routes and talking pairs (`Beat`); suspicion, bodies found, takedowns from behind, carrying bodies (`Hush`); the dream arts Blink, Dark vision, Shadow walk, Shove, paid for with will (`Arts`); side jobs `listen` (eavesdrop for a safe's numbers), `ghost` (steal it before the keeper burns it), `bring` (kill, or knock out and carry) |
| city.js | the rainy night city: streets, shops (with rooms upstairs, `upstairs()`), flats, offices (three floors, all enterable), towers; `district()`, `crown()` |
| rifts.js | doors that lead into a stranger's dream; two or three doors in every mission that lead elsewhere in the same map; `Onward`: missions are joined by doors. Each mission loads a small piece of the next one's place (`SEEN`) and of the last one's; `Story.deeper()` first opens a door near you onto the next place (`Onward.open`), walking through loads the next mission, and the door you came through stands open behind you (`Onward.arrive`). Not for replays, staged missions or space |
| depths.js | what lies under seven missions (`DEEP`): a second map beside the main one (World.zones), reached by hatches with a fade between (`Depths`); the two-storey halls `cistern` (also pump hall and crypt, by `L.look`) and `station` |
| heist.js | the story itself: `CAST`, `SCRIPT`, `MISSIONS`, `ENDINGS`, and the map screen |
| battles.js | the maps of the Battles menu; `land()`, levels laid out with letters |
| space.js | the space battle: two capital ships, interceptor, bomber, boarding the enemy ship (a second map in the same grid) |
| colossus.js | the walking giant of the last mission: feet on the crossings, three knees, then the heart |
| second.js | Part Two: five missions (`MISSIONS` 6 to 10), `Front` (a story battle), more side-job types, its endings |
| pad.js | Xbox controller: movement, aim help, vibration, moving through menus |
| menu.js | title, side choice, mission replay, options |
| game.js | Player, Game loop, input, HUD |
| wander.js | Sleepwalk, the open world: `PLACES` (eight places and the House), `LINKS` between them. The place you are in is loaded with its linked places beside it (2×2 slots of 6 cells, grid 12): doors between them are seamless rifts; doors to places further away are closed doors that reload (`Wander.door`); every place has rift pairs into itself and a door to the House (Endless, whose new rooms may hold a way out, `Wander.room`). Nine keepsakes; saved in localStorage `deadangle-wander`. Peaceful (`calm`): no soldiers; three lamps per place reveal its keepsake; a buggy outdoors. Together (`co`): two players over duel.js's `Net`, peaceful, places built from one seed (`Duel.rng`), doors taken together (`wgo`), lamps (`wl`) and keepsakes (`wk`) shared; dream doors (`wr`), hatches (`wh`) and damage (`wx` explosions, `wb` blocks, `wc` ceilings, `wp` furniture) are sent and done again with the same dice (`Wander.tell`); no House. Markers (`Wander.marks`, drawn with `paintMarks` from story.js): your friend (green), dark lamps, the keepsake, then doors to places that still hold one |
| wheel.js | the weapon wheel (`Wheel`): hold Tab or LB, point with the mouse or right stick, let go or click; eight places: main gun, sidearm, blade, gear, Blink, Dark vision, Shadow walk, Shove. Time at a quarter while open (not with another player). Blink from the wheel is armed (`Arts.armed`) and goes off with fire. The soldiers' plans moved from Tab to I |
| duel.js | two players on two computers: `Net` (WebRTC, linked by pasting two codes, no server of ours), `Duel` (same map from one seed, first to ten), `Rival` (the other player as a puppet soldier). Each computer decides the damage its own player takes; shots and grenades are sent and fired again |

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
- Speed on big maps: never loop over the whole navigation grid per frame or per enemy. `World.refresh` redoes only the blocks that changed (`gridCheck()` tests that),
  `World.flood` takes an `aim` so that it searches towards its goal, `World.askVis` works out what a squad can see a few rows per frame.
- Draw with `GFX.put(layer, mesh, M, size, col, {m,a,e,add,t})`.
- Drawing: only the map you are in (zones), only cells in front of the camera and within `far`; indoors only what the visibility flood reaches. On outdoor maps furniture under a roof is a separate chunk per cell (`c.inner`), drawn within `World.inside` (40 m). Most of a frame is pixel shading, not object count.
- Nothing that stands still is drawn piece by piece: it is poured into one chunk per cell (`GFX.seal`), and its shadow is kept. Things that move go through `GFX.put` every frame; keep those few.
- `Gait` (ai.js) says where a foot is while walking; a foot on the ground must not slide. `viewElbow` (guns.js) hangs the player's elbows from a shoulder.
- New lines for soldiers (`LINES`): add missing words to `WORDS` in voice.js, or the browser's voice is used for that line.
- Scripts share globals: two functions with the same name silently replace each other. `tools/dupes.py` finds them.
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
- `flow(n)` (perf.js) only draws frames; to let the game run in a job use `for(let i=0;i<n;i++)Game.tick(1/60)` with `Game.mode='play'` (press() needs it).
- Duel: `tools/duel.js` has `duelTest()`: two game pages in iframes, linked, one shoots the other until a kill and a respawn. Top-level `const`s are not on `window`: reach them with `frame.contentWindow.eval('Duel')`.
- `bot(60,{fresh:1})` plays Endless (call `Story.hang();Game.story=0;Game.start('office')` first).
- One call longer than about 45 s of real time fails. `mission()` switches saving off until the page is reloaded.

**Without the browser pane:** `python tools/lab.py job.js` runs the game in an invisible Edge window with the real graphics card, loads all test tools, runs the job and
prints what it returns; `await shot('name')` saves a picture. This is the quickest way to test (menus need the pane). `tools/look.js` makes contact sheets
(`lookAt`, `grid`, `stairsShow('hotel')`, `roomsShow('city')`), `tools/perf.js` measures frames (`perf(10)`, `trial()`).
Bots cannot drive a walker (side job `walker`), blow up the tanks in `fuel`, eavesdrop or blow safes (`tickets`, `m_bags`), or use takedowns and the arts; all of these were checked by hand-written tests and work.

`tools/patch.ps1` applies several exact replacements at once.

## Git
- The owner is not a programmer: do the Git work for them and explain it in plain language, without jargon.
- `main` is the good copy and must always be playable. Each idea gets its own branch, in its own worktree when several run at once.
- Commit finished, tested steps. Merge into `main` only when the owner says they want to keep the idea.
- The remote `origin` is the public GitHub repository https://github.com/hunterbeaubrown/Dead-Angle (since 2026-12-16), pushed over HTTPS with Git Credential Manager. `main` is the default branch. Everything pushed is public: check for secrets first. The commit identity is a local placeholder, so no private email is stored.

## Versions
`versions/v1` to `v12` are snapshots of each published version (v5 and v6 = 2026-12-13, v7 and v8 = 2026-12-14, v9 to v12 = 2026-12-15). They are history: do not edit them, and leave
them out of searches. Add a new one whenever a version is published.

## Open points
- The owner played some of version 7 and asked for version 8: faster, cleaner buildings, threads and limbo, climbing, arms and walking, plane wreck, voices, space deploy screen. Nobody has played Part Two, the battles or the space battle by hand yet: difficulty, pace and length were only tested by bots, which cannot die and mostly went on foot.
- The controller was tested with a pretend one, not a real pad or an Xbox. Frame rate on an Xbox is unknown; the picture sharpness adapts by itself, and "Best graphics" can be turned off.
- Story voices use the browser's speech; quality varies, Edge usually has the best. Soldiers have their own (voice.js): Windows' speech recogniser understood 79 of 80 lines, 72 of 80
  through the helmet radio, choosing from the list of all lines. Nobody has judged by ear yet whether they sound good; there is a switch in Options.

- Version 9 (stealth, arts, offices, new side jobs) was tested by bots and hand-written tests only: how hard it is to stay unseen, how fast guards notice (ai.js `sense`), and how much will the arts cost (`ARTS`) still want a human's judgement.
- The flats' upper stairs and a few doorways next to street crates can still catch a soldier for a moment (`blocks()` lists them); soldiers find another way after a second.

- Version 10 (underground maps, rooms over shops, duel): the duel was tested between two copies of the game in one browser only. Across the internet it needs both computers to reach each other: a public STUN server (Google's) helps, but some home routers will refuse without a relay (TURN) server, which we do not have. The claude.ai page may not allow the link; the gift file is the safer way to duel.
- Sleepwalk (version 11) was tested by scripts only: loading, walking through doors, closed doors, the House, keepsakes, dying. Rifts close by themselves when nobody is within 16 m (open them near you in tests). Enemies come back each time a place is loaded.
- Version 12: missions joined by doors, peaceful Sleepwalk and walking together. Tested by scripts and two copies in one browser; bots replay missions, so they skip the doors between missions.
- Slow time in a duel only slows your own side; enemies' AI does not exist in a duel.

## Ideas for directions
- Bring back Magda's house from `shelf/` as an edited mission.
- An Xbox Developer Mode app.
- A remake in an engine (Godot, Unity, Unreal) for a real console release; PlayStation needs Sony's private tools.
