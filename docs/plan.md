# Plan: the layered-heist redesign (working notes, branch claude/dream-game-redesign-0a00ff)

Owner asked for: drop the clinic/patient concept; missions that connect; bigger maps with side missions, semi-open
(Dishonored-like) or open world; Inception theme (dreams within dreams), player picks whether they are in on it;
remove space battle + Escher house for now; realistic NPCs, enemies, player arms and guns; balanced smart weapons
with lock-on and visibly curving bullets; controller support for Edge on Xbox.

## Campaign ("Four Floors Down"), new file heist.js replaces the clinic parts of story.js
Roles chosen at New game: CREW (you are in on it: Rook, point man of the extraction crew) or MARK (you are Adrian Vale,
head of security, who thinks it is a normal night; the truth leaks in, reveal in layer 3, then you hunt them / lock the vault).
Same maps, role-specific objectives, radio voices, texts, ending.
Crew: Sable (lead), Teo (architect), Ilse (chemist, timers), Kit (forger; in MARK role poses as your assistant Maren).
Layers = missions, each a big open map (n 8..12 cells of 24 m), main job + 3 side jobs + pocket dreams (sleepers; reuse rifts.js):
 1 City: rainy night district, office tower, garage, depot. Side: cut power, free captive, steal smart pistol.
 2 Grand hotel and grounds. Side: room 42 etc.
 3 Desert installation: helicopter, dishes, gunship.
 4 Snow fortress: buggy, mech, vault.
 5 Limbo: wreck of all the layers under one sky. The choice.
 6 The Kick: back up through every layer, short timed runs.
What happens above is felt below (tremors etc.). Side jobs give upgrades and change later layers (save.flags).
Pause menu: mission list, replay, map screen (M / View button).

## Art
gfx.js: second vertex format "model" with per-vertex colour/material and up to 4 bone weights, bones as uniforms
(GFX.defModel / GFX.model(layer,id,bones,o)), same fragment shader. Characters = SDF sculpted in code, meshed sparsely at load
(surface nets), smooth-skinned, normals from SDF gradient; LODs. New file models.js (sculpt + gun modelling: bevelled extrusions, lathes).
First-person arms: skinned arm+fingers. Soldiers' existing animation gives joint points -> bone matrices.

## Smart guns
Lock takes time in a cone, limited locks per target, lower damage, steering bullets with trails, cover and jammers break locks; some elites use them on you.

## Controller
Gamepad API standard mapping, aim assist (slowdown + pull), menus by pad, button glyphs instead of keys, rumble, no pointer lock needed, larger HUD text.

Space (space.js) and Escher (escher.js): move to shelf/ folder, not loaded; keep code for later.

## Engine facts worth remembering
- Soldiers' animation (ai.js pose()) yields joints J: pe .94, ne +.5, he +.19, sL/sR +-.2, eL/R (arm .28+.27), iL/R, kL/R (.44+.45), fL/R (ankle, sole 9 cm below). gunP/gunD = weapon. draw() only draws them.
- Level object L: {n, at(I,J)->area type, field, sky, hills, flat, ground, fog, theme, start, title, sub}. Max 12x12 cells (shader cl[144]). Indoor (walled) cells may sit inside a field level; edges get doors. 3 storeys, roof of 'field' houses = storey 2.
- Story.add({t,d(),at(),on(),ok(),tick,end,say}) steps; Mods = puzzle modules; Dream.* = objects; Rifts.join/pocket = see-through doors to side dreams; Game.band(p,kinds,r) spawns a squad; Game.putItem.
- Bullets: Game.bullets {own,p,d,sp,dmg,...}; rockets already have a seek. Input: keys{}, mouse{fire,held,aim}, Player.* actions.
- drawViewGun(P,cam,dt) in guns.js draws first-person weapon; gunModel(k,M,layer,pump,mag) draws a gun anywhere.

## Progress
- [x] gfx.js: skinned model path (`GFX.defModel(id, lods)`, `GFX.model(layer, ids, bones, o)`, `GFX.dropModel`), new materials CAMO GUN POLY LEATHER HAIR EYE WEB GLOW, softer skin light. Nothing in the game uses it yet.
- [ ] NEXT: models.js. SDF prims (capsule, ellipsoid, rounded box, loft along an axis with superellipse sections), smooth unions and cuts, block-pruned surface nets, normals from the gradient, weights from bone segments, 4 lods. Then characters (replace Soldier.draw in ai.js and person() in story.js), first-person arms and guns (guns.js).
- [ ] Then: smart weapons, controller, city cells and big maps, heist.js, shelve space.js/escher.js, bot tests, CLAUDE.md.

## Head sculpt sizes (metres, origin between the ears, -Z front)
Cranium ellipsoid (0,.035,.008) r(.076,.082,.096). Eyes (+-.032,0,-.075) r .0122, lids r .0138. Brow y .017 z -.085. Nose tip (0,-.036,-.1085) r .0105,
wings (+-.0125,-.041,-.097). Mouth y -.0635 z -.0985, half width .023. Chin (0,-.095,-.082). Jaw corners (+-.053,-.055,-.01). Ears (+-.078,-.004,.012). Neck r .055.
Face loft y: rx, front z: .04: .070,-.088; -.03: .064,-.084; -.06: .055,-.088; -.085: .043,-.089; -.105: .026,-.083.

## Tools
Python: "/c/Program Files/Python314/python.exe" (plain `python` is a Store stub). No Node.
