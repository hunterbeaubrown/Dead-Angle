'use strict';
/* melee.js — things to hit people with. Every one of them can be swung, thrown, blocked with and parried with,
   by you and by them. Raising your guard just before a blow lands turns it: the attacker reels, and a bullet goes
   back where it came from. Holding the guard up only softens things, and tires you. */

// wind: seconds before the blow lands. thr: damage when thrown. stick: stays in what it hits. len: grip to tip. two: two-handed
const BLADES = {
  knife: { name: 'Knife', dmg: 48, cd: .34, wind: .09, reach: 1.75, thr: 130, block: 4, stick: 1, len: .30, hold: .55, w: 1 },
  pipe: { name: 'Steel pipe', dmg: 72, cd: .56, wind: .17, reach: 2.1, thr: 80, block: 16, len: .78, hold: .85, two: 1, w: 1.6, push: 4 },
  bat: { name: 'Baseball bat', dmg: 64, cd: .5, wind: .15, reach: 2.15, thr: 65, block: 12, len: .80, hold: .8, two: 1, w: 1.5, push: 7, wood: 1 },
  axe: { name: 'Fire axe', dmg: 135, cd: .86, wind: .28, reach: 2.2, thr: 190, block: 46, stick: 1, len: .80, hold: .75, two: 1, w: 2.2, push: 5 },
  sword: { name: 'Sword', dmg: 92, cd: .46, wind: .13, reach: 2.4, thr: 120, block: 9, stick: 1, len: 1.0, hold: 1, two: 1, w: 1.2, push: 3 },
};
for (const k in BLADES) GUNS[k] = { ...BLADES[k], melee: 1, mag: 1, spread: .006, ads: .006, reload: 1, kick: 1, speed: 1, snd: 'swing', edmg: 0, ecd: 1 };
const blades = Object.keys(BLADES);

// Grip at the origin, tip toward -Z
function bladeModel(k, M, layer) {
  const b = (m, x, y, z, sx, sy, sz, c, o, p = 0, w = 0) => GFX.put(layer, m, xfMul(M, xf(x, y, z, w, p)), [sx, sy, sz], c, o), st = { m: MAT.METAL }, wd = { m: MAT.WOOD }, cl = { m: MAT.CLOTH }, S = [.50, .52, .55], D = [.05, .05, .055], tube = (z, r, l, c, o) => b(CYL, 0, 0, z, r * 2, l, r * 2, c, o, PI / 2);
  if (k === 'knife') { tube(.01, .014, .12, D, { m: MAT.PAINT }); b(BOX, 0, 0, -.056, .012, .055, .012, [.2, .2, .2], st); b(BOX, 0, .002, -.15, .004, .030, .18, S, st); b(BOX, 0, .008, -.25, .0035, .018, .04, S, st, .35); b(BOX, 0, -.014, -.15, .0015, .004, .18, [.9, .92, .95], st); }
  else if (k === 'pipe') { tube(-.28, .019, .98, [.30, .30, .31], st); for (const z of [-.72, -.70]) tube(z, .029, .035, [.22, .20, .19], st); tube(-.77, .026, .07, [.36, .16, .08], st); tube(.0, .023, .20, [.10, .09, .08], cl); }
  else if (k === 'bat') { tube(-.02, .016, .26, [.06, .06, .07], cl); tube(.115, .025, .02, [.42, .28, .16], wd); tube(-.22, .020, .18, [.50, .34, .19], wd); tube(-.38, .027, .18, [.50, .34, .19], wd); tube(-.60, .033, .30, [.50, .34, .19], wd); b(BALL, 0, 0, -.75, .066, .066, .05, [.50, .34, .19], wd); tube(-.57, .0335, .02, [.5, .06, .04], { m: MAT.PAINT }); }
  else if (k === 'axe') { tube(-.30, .017, .98, [.62, .10, .05], { m: MAT.PAINT }); tube(.02, .020, .18, D, cl); b(BOX, 0, .0, -.72, .036, .10, .10, [.30, .30, .31], st); b(BOX, 0, -.09, -.72, .020, .10, .13, [.62, .10, .05], { m: MAT.PAINT }); b(BOX, 0, -.155, -.72, .009, .05, .18, S, st); b(BOX, 0, -.183, -.72, .003, .010, .20, [.9, .92, .95], st); b(BOX, 0, .08, -.72, .020, .09, .03, [.30, .30, .31], st); }
  else { tube(.02, .015, .24, [.10, .03, .04], cl); for (let i = 0; i < 6; i++) b(BOX, 0, 0, -.08 + i * .036, .033, .012, .012, [.55, .48, .34], cl, 0, PI / 4); b(CYL, 0, 0, -.115, .085, .010, .085, [.42, .30, .10], st, PI / 2); for (let i = 0; i < 4; i++) { const z = -.21 - i * .2, y = .004 + i * i * .006; b(BOX, 0, y, z, .006, .030 - i * .002, .205, S, st, .035 * i); b(BOX, 0, y - .014 + i * .001, z, .0018, .004, .205, [.95, .97, 1], { e: .25 }, .035 * i); } }
}

const Melee = {
  // ---------- you ----------
  guard: P => !!(P.G.melee && mouse.aim && !P.mech && !P.veh && !P.dead && P.kitT <= 0 && !P.cook && P.brk <= 0),
  update(P, dt) {
    P.brk -= dt; const on = Melee.guard(P) && !(P.sw && P.sw.t < P.G.cd * .7); if (on && !P.blkOn) P.blkT = P.lowT > .22 ? 0 : 1; P.lowT = on ? 0 : P.lowT + dt; P.blkOn = on; P.blkT += dt; P.blk = damp(P.blk, on ? 1 : 0, on ? 26 : 12, dt); P.stam = min(1, P.stam + dt * (on ? .12 : .34)); P.jolt = damp(P.jolt, 0, 10, dt);
    const s = P.sw; if (s) { s.t += dt; if (!s.hit && s.t >= P.G.wind) { s.hit = 1; Melee.land(P, s); } if (s.t > P.G.cd + .12) P.sw = null; }
  },
  swing(P) { if (P.brk > 0) return; const G = P.G; P.side2 = P.sw && P.sw.t < G.cd + .12 ? -P.side2 : 1; P.sw = { t: 0, hit: 0, side: P.side2, run: hypot(P.v[0], P.v[2]) > 5.4 }; P.cool = G.cd; P.reveal = .5; Snd.play('swing', null, .5 + G.w * .25); },
  land(P, s) { // the blow arrives
    const G = P.G, o = P.eye(), f = P.look(), r = [cos(P.yaw), 0, -sin(P.yaw)]; let any = 0, body = 0;
    for (const g of Game.grenades) if (V.dist(g.p, o) < G.reach + .5 && V.dot(V.norm(V.sub(g.p, o)), f) > .3) { g.v = V.mul(P.look([.12]), G.push > 5 ? 22 : 15); Snd.play('clang', null, 1); any = 1; }
    const near = Game.foes().map(e => { const c = e.J.ne, q = V.sub(c, o), l = V.len(q); return { e, l, a: V.dot(q, f) / (l || 1) }; }).filter(q => q.l < G.reach + (q.e.mech ? .5 : 0) && q.a > (P.gun.k === 'knife' ? .72 : .45) && World.los(o, q.e.J.ne)).sort((a, b) => b.a - a.a).slice(0, P.gun.k === 'knife' ? 1 : 3);
    for (const { e } of near) { body = any = 1; Melee.hitFoe(P, e, s); }
    if (!body) { const h = World.ray(o, f, G.reach, { glass: 1 }); if (h && h.s) { any = 1; const at = V.add(o, f, h.t); if (h.s.glass) Game.smash(h.s, V.mul(f, 5)); else { Fx.impact(at, h.n, h.s); if (h.s.rig && h.s.rig.shot) h.s.rig.shot({ own: 'player', p: at, d: f, dmg: G.dmg }); if (h.s === 'ceiling') World.hitCeil(at, G.block); else if (h.s.prop) World.hurtProp(h.s.prop, G.block * 1.3, f, G.push || 2); else if (h.s.body) Phys.hurt(h.s.body, at, G.block, f, .4); else if (h.s.pn) { World.hitBlock(h.s, at, h.n, G.block, f); if (P.gun.k === 'axe') World.blast(V.add(at, f, .08), .55, 24, 2); } else if (h.s.door && P.gun.k === 'axe') { h.s.door.chop = (h.s.door.chop || 0) + 1; if (h.s.door.chop > 2) World.breakDoor(h.s.door, f); } P.jolt = .6; Game.noise(P.p, 11); } } }
    if (any) { Game.shake(.06 + G.w * .05); World.kickLoose(V.add(P.p, f, .9), 1, 3); }
  },
  hitFoe(P, e, s) {
    const G = perk('blade') ? { ...P.G, dmg: P.G.dmg * 1.5 } : P.G, f = P.B ? P.look() : dirOf(P.yaw), at = V.add(e.J.ne, f, -.18); if (e.stick) { Fx.chips(at, V.mul(f, -1), e.col || [.35, .3, .22], 8, .06, 4); Snd.play('thump', at, 1.2); e.hurt(G.dmg, f, 'body', 3); Game.mark(e.dead); P.jolt = .6; return; } const know = e.S.contact && e.aware > .3, front = V.dot(f, dirOf(e.yaw)) < -.35, dir = V.norm([f[0] - cos(P.yaw) * .5 * s.side, .25, f[2] + sin(P.yaw) * .5 * s.side]);
    if (e.mech) { Fx.sparks(at, V.mul(f, -1), 14, 5); Snd.play('clang', at, 1); e.hurt(G.dmg * .9, f, front ? 'armor' : 'vent'); P.jolt = 1; Game.mark(e.dead); return; }
    if (e.shield > 0 && front && !(e.stag > .4)) { e.shield -= G.dmg * .7; e.stag = s.run || G.w > 2 ? 1.3 : .4; if (e.shield <= 0) e.shatter(); Melee.clash(at, f); P.jolt = 1; return; }
    if (know && front && !(e.stun > 0) && !s.run && e.canBlock && e.canBlock()) { // turned aside
      e.blockT = .4; Melee.clash(at, f); P.jolt = 1; P.cool = max(P.cool, G.cd * 1.1); if (e.riposte) e.riposte(P); return; }
    const back = !know || (!front && !e.sees), k = back ? 4 : e.stun > 0 ? 2.4 : s.run ? 1.6 : 1; Fx.blood(at, dir, k > 1.5); Snd.play(G.wood || P.gun.k === 'pipe' ? 'thump' : 'slash', at, 1.3); e.hurt(G.dmg * k, dir, rnd() < .3 ? 'head' : 'body', (G.push || 3) * (k > 1 ? 1.3 : 1)); e.v = V.mul(f, G.push || 2.5); if (!e.dead && G.w > 1.4) e.stagger(.45); Game.mark(e.dead); if (!back) Game.noise(P.p, 10); Game.hitch = .05;
  },
  clash(at, f, big) { Fx.sparks(at, V.mul(f, -1), big ? 26 : 12, big ? 7 : 5); Fx.light(at, big ? [12, 10, 6] : [6, 5, 3], 5, .1); Snd.play(big ? 'parry' : 'clang', at, big ? 1.6 : 1.1); },
  facing: (P, from) => { const d = V.norm([from[0] - P.p[0], 0, from[2] - P.p[2]]), f = dirOf(P.yaw); return d[0] * f[0] + d[2] * f[2] > .35; },
  ready: P => P.blkOn && P.blkT < [.34, .26, .19][opts.diff], // in time to parry rather than block
  // Somebody swings at you. Returns 'parry', 'block' or 'hit'
  strike(e, n) {
    const P = Player, at = V.add(P.eye(), dirOf(P.yaw), .7); if (!P.mech && !P.veh && !P.dead && Melee.facing(P, e.p)) {
      if (Melee.ready(P) || (P.bootT > .12 && !e.mech)) { Melee.clash(at, dirOf(P.yaw), 1); e.stagger(1.7); e.v = V.mul(dirOf(P.yaw), 4); P.stam = min(1, P.stam + .35); P.cool = 0; P.jolt = .8; Game.shake(.15); Game.hitch = .09; Game.note('Parried'); return 'parry'; }
      if (P.blkOn) { Melee.clash(at, dirOf(P.yaw)); P.stam -= n * .014; P.jolt = 1; Game.shake(.2); if (P.stam <= 0) { P.stam = .25; P.brk = 1; Game.note('Guard broken'); Game.hurtPlayer(n * .6, e.p, true); } else Game.hurtPlayer(n * .12, e.p, false); return 'block'; }
    } Game.hurtPlayer(n, e.p, true); return 'hit';
  },
  // A bullet reaches a raised weapon: true if it goes no further
  bullet(b) {
    const P = Player; if (!P.blkOn || V.dot(b.d, P.B ? P.look() : dirOf(P.yaw)) > -.5) return false; const at = V.add(P.eye(), b.d, -.55);
    if (Melee.ready(P)) { const f = dirOf(P.yaw, P.pitch); let t = null, best = .86; for (const e of Game.foes()) { const q = V.norm(V.sub(e.J.ne, P.eye())), a = V.dot(q, f); if (a > best) { best = a; t = q; } } P.blkT = min(P.blkT, .1); Game.fire('player', at, V.norm(V.add(t || f, [rnd(-.01, .01), rnd(-.01, .01), rnd(-.01, .01)])), 130, b.dmg * 5, [0, 0, 0], 1); Melee.clash(at, b.d, 1); P.jolt = .5; return true; }
    P.stam -= .085; Melee.clash(at, b.d); P.jolt = .4; if (P.stam <= 0) { P.stam = .2; P.brk = .9; Game.note('Guard broken'); } return rnd() < .75;
  },
  // ---------- throwing ----------
  hurl(P) { if (P.calm || P.cool > 0 || P.brk > 0) return; const k = P.gun.k, d = P.look([.03]); Melee.toss('player', k, V.add(P.eye(), d, .3), V.add(V.mul(d, 24), P.v, .4)); P.slots[2] = null; P.sw = null; P.blkOn = false; P.cur = P.slots[P.was] && P.was !== 2 ? P.was : 0; P.draw = 1; P.cool = .25; P.toss = 1; },
  toss(own, k, p, v) { Game.thrown.push({ own, k, p: [...p], v: [...v], spin: 0, t: 0 }); Snd.play('swing', own === 'player' ? null : p, 1.3); },
  step(dt) {
    for (const t of [...Game.thrown]) {
      const G = BLADES[t.k], end = () => Game.thrown.splice(Game.thrown.indexOf(t), 1); t.t += dt; t.spin += dt * (t.k === 'knife' ? 22 : 15); t.v[1] -= 8 * dt; const l = V.len(t.v) * dt, d = V.norm(t.v); if (l < 1e-5) continue; const h = World.ray(t.p, d, l + .05, { glass: 1 }); let T = h ? h.t : l, who = null, part;
      if (t.own === 'player') { for (const e of Game.foes()) for (const s of [0, 1]) { const q = e.hitTest(V.add(t.p, [0, s ? -.18 : .06, 0]), d, T + .1); if (q) { T = q.t; who = e; part = q.part; } } }
      else { const P = Player; for (const y of [P.eyeH, P.eyeH * .6]) { const r = V.sub(P.at(y), t.p), k = V.dot(r, d); if (k > 0 && k < T + .1 && V.len(V.sub(r, V.mul(d, k))) < .34) who = P; } }
      const at = V.add(t.p, d, T);
      if (who === Player) { const P = Player; if (P.blkOn && Melee.ready(P) && Melee.facing(P, V.sub(t.p, d))) { Melee.clash(at, d, 1); Melee.toss('player', t.k, at, V.mul(V.norm(V.sub(t.from && !t.from.dead ? t.from.J.ne : V.sub(t.p, d, 9), at)), 26)); Game.note('Sent it back'); } else if (P.blkOn && Melee.facing(P, V.sub(t.p, d))) { Melee.clash(at, d); P.stam -= .25; P.jolt = 1; Melee.settle(t, at, [0, 0, 0], d); } else { Game.hurtPlayer(26, V.sub(t.p, d), true); Melee.settle(t, at, [0, 0, 0], d); } end(); continue; }
      if (who) { const plate = part === 'plate' || part === 'armor'; if (plate || (who.blade && who.S.contact && !(who.stun > 0) && rnd() < .3)) { Melee.clash(at, d); if (who.blade) who.blockT = .4; if (plate) who.hurt(G.thr * .5, d, part); } else { Fx.blood(at, d, 1); Snd.play('slash', at, 1.5); who.hurt(G.thr * (part === 'head' ? 2 : 1), d, part, 5); if (!who.dead) who.stagger(.9); Game.mark(who.dead); } Melee.settle(t, V.add(at, d, -.3), V.mul(d, -1), d, 1); end(); continue; }
      if (h && h.s.glass) { Game.smash(h.s, t.v); continue; } if (h) { if (h.s.rig && h.s.rig.shot && t.own === 'player') h.s.rig.shot({ own: 'player', p: at, d, dmg: G.thr }); if (h.s.prop) World.hurtProp(h.s.prop, G.block, d, 3); else if (h.s.pn) World.hitBlock(h.s, at, h.n, G.block * .6, d); if (h.s.x0 !== undefined) Fx.impact(at, h.n, h.s); Game.noise(at, 10); Melee.settle(t, at, h.n, d, !G.stick); end(); continue; }
      t.p = V.add(t.p, t.v, dt); const fy = World.floor(t.p[0], t.p[2]); if (t.p[1] < fy + .04 && t.p[1] > -5) { Snd.play('clang', t.p, .5); Melee.settle(t, [t.p[0], fy + .06, t.p[2]], [0, 1, 0], d, 1); end(); } else if (t.t > 6) end();
    }
  },
  settle(t, at, n, d, loose) { // it lands: either lies about, or stays in the wall to be pulled out again
    const G = BLADES[t.k], yaw = atan2(-d[0], -d[2]); if (loose) { Game.putItem(t.k, V.add(at, n, .12), { ammo: 1, res: 0 }, V.mul(n, .6)); return; }
    Game.putItem(t.k, V.add(at, d, -G.len * .82), { ammo: 1, res: 0 }); const l = World.loose[World.loose.length - 1]; l.r = [yaw, Math.asin(clamp(d[1], -1, 1)), 0]; l.sleep = 1; l.stuck = 1; Snd.play('thunk', at, 1.2);
  },
  draw() { for (const t of Game.thrown) { const q = V.norm([t.v[0], 0, t.v[2]]); bladeModel(t.k, xfMul(xfMul(xfLook(t.p, q), xf(0, 0, 0, 0, -t.spin)), xf(0, 0, BLADES[t.k].len * .45)), SOLID); } },
  // ---------- first person ----------
  pose(P, cam, dt) { // where the hand is: rest, guard and the two halves of a swing, blended
    const G = P.G, k = P.gun.k, b = P.bob * lerp(.35, 1, min(1, opts.sway)), mix = (a, c, t) => a.map((v, i) => lerp(v, c[i], t)), stab = k === 'knife', big = k === 'axe', s = P.sw; let q = stab ? [.24, -.22, -.46, .10, -.95, .10] : [.29, -.235, -.52, .12, -.55, -.16];
    const g = stab ? [.06, -.17, -.40, .25, -.25, 1.05] : [.25, -.20, -.50, .10, -.28, 1.12]; q = mix(q, g, smooth(P.blk));
    if (s) { const w = G.wind, t = s.t, S = s.side, A = stab ? (S > 0 ? [.26, -.16, -.28, .1, -1.3, .1] : [.34, -.08, -.40, -.9, -.9, -.4]) : big ? [.22 * S + .08, .12, -.36, -.12 * S, .75, -.25 * S] : S > 0 ? [.44, -.02, -.42, -.75, -.15, -.65] : [-.16, -.04, -.44, .75, -.15, .75], B = stab ? (S > 0 ? [.06, -.10, -.82, .06, -1.52, .05] : [-.10, -.20, -.62, .8, -1.3, .3]) : big ? [.06, -.34, -.62, .02, -1.95, -.05] : S > 0 ? [-.18, -.22, -.58, .95, -1.50, .25] : [.36, -.20, -.56, -.95, -1.50, -.25], a = smooth(clamp(t / (w * .7))), c = smooth(clamp((t - w * .7) / (w * .9))), e = smooth(clamp((t - w * 1.9) / max(.1, G.cd - w * 1.5))); q = mix(mix(mix(q, A, a), B, c), q, e); }
    const down = P.draw * .4 + (P.cook ? .07 : 0) + .35 * sin(PI * clamp(P.kitT / 1.2)) ** .5 * (P.kitT > 0), r = P.run || 0, T = [q[0] + sin(P.bobT) * .012 * b - P.sway[0] * .4, q[1] - abs(cos(P.bobT)) * .014 * b - down - r * .04 + P.sway[1] * .3, q[2] + P.jolt * .06];
    return xfMul(cam.m, xf(...T, q[3] + P.sway[0] * .8 + r * .2, q[4] + P.jolt * .22 - r * .25, q[5] + P.sway[0] * .5));
  },
  trail(P, M) { const s = P.sw, k = P.gun.k, tip = xfPt(M, [0, BLADES[k].len - .06, .03]), mid = xfPt(M, [0, BLADES[k].len * .5, .03]); P.tr = P.tr || []; if (s && s.t > P.G.wind * .7 && s.t < P.G.wind * 1.9) P.tr.push([tip, mid]); else if (P.tr.length) P.tr.shift(); if (P.tr.length > 7) P.tr.shift(); for (let i = 1; i < P.tr.length; i++) for (const j of [0, 1]) GFX.limb(BLEND, P.tr[i - 1][j], P.tr[i][j], .006 * i / 7, .012 * i / 7, [.7, .8, .9], { a: .10 * i, e: .6, add: .6 }); },
};

// ---------- the same for soldiers ----------
Object.assign(Soldier.prototype, {
  stun: 0, blockT: 0,
  stagger(t) { if (this.dead || this.mech) return; this.stun = max(this.stun, t); this.S.release(this); this.drop(); this.meleeT = this.throwT = this.pushT = this.reloadT = 0; this.flinch = [rnd(-.5, .5), -.5]; this.burst = 0; if (this.ph2) { this.ph2 = this.kind === 'wraith' ? 'flee' : 'close'; this.tm = t + .6; } this.sw = 0; },
  reel(dt) { this.stun -= dt; if (this.grab) { this.v = [0, 0, 0]; this.crouchTo = .15; this.gunTo = 0; return; } this.crouchTo = .55; this.gunTo = 0; this.yaw += sin(this.stun * 9) * dt * 1.4; this.accel(this.v[0] * .6, this.v[2] * .6, dt); if (rnd() < dt * 8) this.flinch = [rnd(-.35, .35), -.25]; },
  canBlock() { return !this.vault && !this.reloadT && !this.throwT && !this.fleeing && !this.meleeT && !this.noGun && rnd() < [.10, .24, .42][opts.diff]; },
});

LINES.blade = ['Closing in!', 'I want him up close!', 'He is mine!', 'No more shooting!'];
class Brawler extends Soldier { // comes at you with something heavy, guards, and waits for an opening
  constructor(S, x, z, i) { super(S, x, z, i, 'pistol'); this.blade = pick(['pipe', 'bat', 'axe', 'sword', 'knife', 'pipe']); Object.assign(this, { kind: 'blade', noGun: 1, hp: 150, nades: 0, ph2: 'close', tm: 0, sw: 0, side: 1, pathT: 0, atk: rnd(.4, 1), grd: 0, spare: this.blade === 'knife' ? 3 : 1, thrT: rnd(2, 5), col: [.19, .07, .06] }); this.pose(); }
  canBlock() { return !this.vault && this.ph2 !== 'wind' && this.ph2 !== 'hit' && !this.fleeing && rnd() < [.4, .6, .75][opts.diff]; }
  riposte() { if (rnd() < [.25, .5, .7][opts.diff]) { this.ph2 = 'wind'; this.tm = .34; this.side = -this.side; } }
  die(...a) { super.die(...a); Game.putItem(this.blade, [this.p[0], this.p[1] + .8, this.p[2]], { ammo: 1, res: 0 }, [rnd(-.6, .6), 0, rnd(-.6, .6)]); }
  think(dt) {
    const S = this.S, P = Player; this.gunTo = .2; if (!(S.contact && S.time - S.lk.t < 9) || Game.threat(this) || this.fleeing || P.dead) { this.ph2 = 'close'; this.sw = 0; this.grd = 0; return super.think(dt); } if (this.act) this.drop();
    const G = BLADES[this.blade], d = d2(this.p, P.p), lev = abs(P.p[1] - this.p[1]) < 1.2, lk = S.lk.p; this.tm -= dt; this.atk -= dt; this.thrT -= dt; this.aimAtTarget(dt, true); this.crouchTo = .2; const open = this.sees && lev && World.los([this.p[0], this.p[1] + .9, this.p[2]], [P.p[0], P.p[1] + .9, P.p[2]]);
    if (this.ph2 === 'close') {
      this.sw = max(0, this.sw - dt * 3); this.grd = this.sees && d < 7 && this.thrT > -9 ? 1 : 0; S.say(this, 'blade');
      if (open && d < G.reach + .1 && this.atk < 0) { this.ph2 = 'wind'; this.tm = this.wT = (.36 + G.wind) * [1.25, 1, .82][opts.diff]; this.side = rnd() < .5 ? 1 : -1; Snd.play('scrape', this.p, .5); }
      else if (open && this.spare > 0 && this.thrT < 0 && d > 5 && d < 15 && !P.mech) { this.ph2 = 'throw'; this.tm = .55; }
      else if (d > 1.5 || !open) { if ((this.pathT -= dt) < 0 || !this.path) { this.pathT = this.goWhere((i, c) => hypot(World.cx(i) - lk[0], World.cz(i) - lk[2]) < 1.1 && abs(World.cy(i) - lk[1]) < 1.3 ? c : null, i => this.side * angDiff(atan2(-(World.cx(i) - lk[0]), -(World.cz(i) - lk[2])), P.yaw) > 0 ? .25 : 0, { x: lk[0], z: lk[2], r: 1.1, first: 1 }) ? .35 : rnd(1.5, 2.5); } if (open && d < 4.5 && !World.walk[World.ci((this.p[0] + P.p[0]) / 2, (this.p[2] + P.p[2]) / 2, this.p[1])]) this.walkTo(P.p, dt, 4.6); else if (this.path && this.path.length) this.follow(dt, d > 4 ? 6 : 4.4, d < 6); else this.stop(dt); } else this.strafe(this.side, dt);
    } else if (this.ph2 === 'wind') { this.grd = 0; this.sw = .45 * clamp(1 - this.tm / (this.wT || .5)); this.walkTo(P.p, dt, 2.2); if (this.tm < 0) { this.ph2 = 'hit'; this.tm = .3; this.did = 0; Snd.play('swing', this.p, 1.2); this.v = V.mul(dirOf(this.yaw), 4.2); } }
    else if (this.ph2 === 'hit') { this.sw = lerp(1, .45, clamp(this.tm / .3)); this.moving = 1; if (!this.did && this.tm < .2) { this.did = 1; if (d < G.reach + .25 && lev && abs(angDiff(atan2(-(P.p[0] - this.p[0]), -(P.p[2] - this.p[2])), this.yaw)) < .9) { const r = Melee.strike(this, 14 + G.dmg * .17); if (r === 'hit') Snd.play(G.stick ? 'slash' : 'thump', null, 1); if (r === 'parry') return; } } if (this.tm < 0) { this.ph2 = 'close'; this.atk = rnd(.25, 1.1); if (rnd() < .35) this.atk = .02; } }
    else { this.stop(dt); this.throwT = clamp(1 - this.tm / .55) * .9 + .02; if (this.tm < .22 && !this.did2) { this.did2 = 1; this.spare--; const o = V.add(this.p, [0, 1.6, 0]), t = P.at(P.h * .75), l = V.dist(o, t), v = V.mul(V.norm(V.sub(t, o)), 17); v[1] += 4 * l / 17; Melee.toss(this, this.spare > 0 || this.blade === 'knife' ? 'knife' : this.blade, o, v); Game.thrown[Game.thrown.length - 1].from = this; if (this.spare < 1) this.blade = 'knife'; } if (this.tm < 0) { this.did2 = 0; this.throwT = 0; this.ph2 = 'close'; this.thrT = rnd(4, 8); } }
  }
  pose() {
    super.pose(); if (!this.blade || this.throwT || this.vault) return; const J = this.J, G = BLADES[this.blade], f = dirOf(this.aimYaw), r = [cos(this.aimYaw), 0, -sin(this.aimYaw)], s = this.side || 1, mk = (a, b, c) => V.add(V.add(V.add(J.ne, f, a), r, b), [0, c, 0]), dr = (a, b, c) => V.norm(V.add(V.add(V.mul(f, a), r, b), [0, c, 0])), run = clamp(this.speed / 5); this.gk = damp(this.gk || 0, this.blockT > 0 ? 1 : this.grd ? .75 : 0, 14, 1 / 60);
    let p = V.mix(mk(.28, .24, -.30), mk(.40, .16, -.10), this.gk), d = V.norm(V.mix(dr(.35 + .4 * run, .1, .9 - .5 * run), dr(.15, -1, .45), this.gk)); const w = this.sw || 0; if (w > 0) { const a = smooth(clamp(w / .45)), c = smooth(clamp((w - .45) / .4)); p = V.mix(V.mix(p, mk(-.02, .34 * s, .22), a), mk(.50, -.22 * s, -.18), c); d = V.norm(V.mix(V.mix(d, dr(-.45, .55 * s, .85), a), dr(.75, -.8 * s, -.30), c)); }
    this.gunP = p; this.gunD = d;[J.eR, J.hR] = ik(J.sR, p, .28, .27, [r[0], -1, r[2]]); if (G.two) [J.eL, J.hL] = ik(J.sL, V.add(p, d, w > .3 ? -.10 : .12), .28, .27, [-r[0], -1, -r[2]]); else [J.eL, J.hL] = ik(J.sL, mk(.34, -.18, -.16), .28, .27, [-r[0], -1, -r[2]]);
  }
  draw() {
    super.draw(); if (this.dead) return; const M = this.throwT ? xfLook(this.J.hR, V.norm(V.add(dirOf(this.aimYaw), [0, .9, 0]))) : xfLook(this.gunP, this.gunD, abs(this.gunD[1]) > .95 ? [1, 0, 0] : [0, 1, 0]); if (!(this.throwT && this.did2)) bladeModel(this.blade, M, SOLID);
    if (this.ph2 === 'wind' && this.tm < .22) GFX.put(BLEND, BALL, xf(...xfPt(M, [0, 0, -BLADES[this.blade].len])), [.16, .16, .16], [1, .9, .7], { m: MAT.SOFT, a: .9, e: 5, add: 1 }); // the glint: this is when to raise your guard
    for (const x of [-.13, .13]) GFX.put(SOLID, BOX, local(xfLook(V.mix(this.J.pe, this.J.ne, .62), dirOf(this.yaw), V.norm(V.sub(this.J.ne, this.J.pe))), x, .08, -.17), [.05, .30, .02], [.8, .12, .05], { m: MAT.CLOTH });
  }
}
FOES.blade = Brawler;
