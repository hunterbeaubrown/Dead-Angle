'use strict';
/* foes.js — soldiers with a trick of their own, and the gear you can take from them.
     Shield   walks at you behind a ballistic shield: flank, kick it aside, or blow it up.   -> the shield
     Wraith   cloaked, circles behind you and lunges. A flashlight betrays the shimmer.      -> the cloak
     Sapper   cannot see you? Puts a charge on the wall between you.                         -> C4
     Mech     walks through walls. Break the canopy, or shoot the vents while they glow.     -> the whole suit */

Object.assign(LINES, {
  mech: ['Walker coming through!', 'Bring the walker up!', 'Stand clear of the walker!'], plant: ['Charge going up!', 'Opening that wall!', 'Breaching!'], shield: ['Shield up front!', 'Stay behind the shield!'],
  charge: ['Charge! Get away from it!', "He's wired the place!", 'C4! Move!'], suit: ["He's in the walker!", 'He took the walker! Heavy weapons!'], wraith: ['Ghost is moving.', 'Ghost has eyes on him.'],
});
const GEAR = { shield: 'ballistic shield', cloak: 'cloaking device' };
const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1], local = (M, x, y, z) => xfMul(M, [...I3, x, y, z]);

// ---------- models ----------
function shieldModel(M, layer, k = 1) {
  const b = (m, x, y, z, sx, sy, sz, c, o) => GFX.put(layer, m, local(M, x, y, z), [sx, sy, sz], c, o), P = { m: MAT.PAINT }, c = V.mul([.085, .09, .10], .6 + .4 * k);
  b(RBOX, 0, -.14, 0, .62, .96, .035, c, P); b(RBOX, 0, .565, 0, .62, .10, .035, c, P); for (const s of [-1, 1]) { b(RBOX, s * .255, .43, 0, .11, .24, .035, c, P); b(RBOX, s * .335, 0, .03, .07, 1.2, .03, c, P); }
  GFX.put(BLEND, BOX, local(M, 0, .43, 0), [.42, .2, .015], [.35, .5, .55], { m: MAT.GLASS, a: 1 }); b(BOX, 0, .06, -.02, .5, .07, .006, [.62, .62, .58], P); for (const y of [-.5, .3]) b(BOX, 0, y, .03, .5, .03, .02, [.05, .05, .05], { m: MAT.METAL }); b(CYL, 0, -.08, .055, .03, .2, .03, [.03, .03, .03]);
}
function cloakModel(M, layer) { const b = (m, x, y, z, sx, sy, sz, c, o) => GFX.put(layer, m, local(M, x, y, z), [sx, sy, sz], c, o); b(RBOX, 0, .06, 0, .2, .1, .14, [.05, .06, .07], { m: MAT.METAL }); b(CYL, 0, .115, 0, .09, .03, .09, [.2, .55, .7], { e: 2 }); for (const s of [-1, 1]) b(CYL, s * .11, .06, 0, .04, .12, .04, [.25, .26, .28], { m: MAT.METAL }); }
function c4Model(M, layer, lit) { // a brick of putty: flat side along -Z
  const b = (m, x, y, z, sx, sy, sz, c, o) => GFX.put(layer, m, local(M, x, y, z), [sx, sy, sz], c, o); for (const s of [-1, 1]) b(RBOX, s * .052, 0, .03, .098, .17, .05, [.46, .42, .30]); for (const y of [-.05, .05]) b(BOX, 0, y, .031, .212, .022, .055, [.04, .04, .04]); b(BOX, 0, 0, .062, .075, .06, .02, [.05, .055, .06], { m: MAT.METAL }); b(BOX, -.012, .008, .0735, .035, .02, .003, lit ? [1, .12, .05] : [.2, .02, .01], { e: lit ? 5 : .4, m: MAT.PAINT });
  for (const [a, c] of [[-.02, [.5, .04, .03]], [.02, [.05, .12, .4]]]) GFX.limb(layer, xfPt(M, [a, .03, .065]), xfPt(M, [a * 2.6, .07, .045]), .0035, .0035, c); if (lit) b(BALL, 0, 0, .09, .025, .025, .025, [1, .1, .05], { e: 6 });
}
function minigun(M, layer, turn, heat = 0) { // grip end at the origin, barrels toward -Z
  const b = (m, x, y, z, sx, sy, sz, c, o, p = 0) => GFX.put(layer, m, xfMul(M, xf(x, y, z, 0, p)), [sx, sy, sz], c, o), mt = { m: MAT.METAL }, hot = V.mix([.11, .11, .12], [1, .25, .06], clamp(heat * 1.2 - .3));
  b(CYL, 0, 0, -.08, .24, .30, .24, [.07, .075, .08], mt, PI / 2); b(RBOX, 0, .02, .16, .22, .26, .26, [.15, .16, .11], { m: MAT.PAINT }); b(CYL, 0, 0, -.27, .20, .05, .20, [.16, .16, .17], mt, PI / 2); b(CYL, 0, 0, -.86, .17, .04, .17, [.16, .16, .17], mt, PI / 2);
  for (let i = 0; i < 6; i++) { const a = turn + i * PI / 3; b(CYL, cos(a) * .058, sin(a) * .058, -.60, .034, .68, .034, [.10, .10, .11], mt, PI / 2); b(CYL, cos(a) * .058, sin(a) * .058, -.90, .036, .10, .036, hot, heat > .3 ? { e: 2.5 * heat } : mt, PI / 2); }
}
function rocketPod(M, layer, left = 6) { const b = (m, x, y, z, sx, sy, sz, c, o, p = 0) => GFX.put(layer, m, xfMul(M, xf(x, y, z, 0, p)), [sx, sy, sz], c, o); b(RBOX, 0, 0, -.16, .32, .24, .62, [.15, .16, .11], { m: MAT.PAINT }); for (let i = 0; i < 6; i++) { const x = (i % 3 - 1) * .095, y = i < 3 ? .052 : -.052; b(CYL, x, y, -.47, .08, .02, .08, [.02, .02, .02], undefined, PI / 2); if (i < left) b(BALL, x, y, -.475, .05, .05, .06, [.75, .16, .05], { m: MAT.PAINT }); } b(BOX, 0, .124, -.16, .06, .004, .4, [.6, .42, .05], { m: MAT.PAINT }); }

// The walker, posed from a few numbers. Used for the soldier in it, the empty suit, and nothing else: the player sees the cockpit.
function mechPose(o) {
  const f = dirOf(o.yaw), r = [cos(o.yaw), 0, -sin(o.yaw)], a = clamp((o.speed || 0) / 2), c = o.crouch || 0, ph = o.ph || 0, K = { f, r }; const hip = [o.p[0], o.p[1] + 1.22 - c * .34 + abs(sin(ph)) * .05 * a, o.p[2]];
  for (const [L, s, q] of [['L', -1, 0], ['R', 1, PI]]) { const k = ph + q, ft = V.add(V.add(o.p, r, s * .40), f, sin(k) * .48 * a + s * .05); ft[1] += .17 + max(0, cos(k)) * .30 * a; const h = V.add(hip, r, s * .34), [kn, an] = ik(h, ft, .64, .62, V.mul(f, -1)); K['h' + L] = h; K['k' + L] = kn; K['f' + L] = an; }
  const T = xf(hip[0], hip[1] + .58, hip[2], o.aimYaw, -.04 - c * .12 + (o.flin || 0), sin(ph) * .035 * a); K.T = T; K.hip = hip; K.pit = xfPt(T, [0, .26, -.30]); K.ne = xfPt(T, [0, .1, 0]); K.back = xfPt(T, [0, .08, .48]);
  K.A = xfMul(T, xf(.74, .02, -.18, 0, o.pitch || 0)); K.B = xfMul(T, xf(-.74, .04, -.12, 0, o.pitch || 0)); return K;
}
function mechDraw(o, K) {
  const g = (m, M, x, y, z, sx, sy, sz, c, q, p = 0, w = 0) => GFX.put(SOLID, m, xfMul(M, xf(x, y, z, w, p)), [sx, sy, sz], c, q), P = { m: MAT.PAINT }, mt = { m: MAT.METAL }, A = [.17, .18, .125], D = [.07, .072, .07], Y = [.62, .42, .05], T = K.T, L = (a, b, r1, r2, c, q = mt) => GFX.limb(SOLID, a, b, r1, r2, c, q);
  for (const [l, s] of [['L', -1], ['R', 1]]) { // reverse-jointed legs with pistons
    const h = K['h' + l], k = K['k' + l], f = K['f' + l]; L(h, k, .13, .10, A, P); L(k, f, .10, .075, D); L(V.add(h, K.f, .10), V.add(V.mix(h, k, .75), K.f, .12), .03, .03, [.45, .46, .47]); L(V.add(k, K.f, .09), V.add(V.mix(k, f, .7), K.f, .10), .028, .028, [.45, .46, .47]);
    for (const [p, r] of [[h, .155], [k, .125]]) GFX.limb(SOLID, V.add(p, K.r, -.13), V.add(p, K.r, .13), r, r, D, mt); const F_ = xfLook([f[0], f[1] - .08, f[2]], K.f); g(RBOX, F_, 0, 0, -.06, .34, .14, .62, A, P); for (const q of [-1, 1]) g(RBOX, F_, q * .11, -.03, -.40, .11, .10, .22, D, P); g(BOX, F_, 0, .072, -.05, .2, .006, .3, Y, P);
  }
  g(RBOX, xf(...K.hip, o.yaw), 0, 0, 0, .62, .26, .44, D, mt); g(CYL, xf(...K.hip, o.yaw), 0, .2, 0, .42, .2, .42, [.05, .05, .05], mt);
  g(RBOX, T, 0, -.12, .04, .92, .52, .80, A, P); g(RBOX, T, 0, -.22, -.40, .74, .30, .16, A, P, -.35); g(RBOX, T, 0, .20, .26, .86, .40, .42, A, P); for (const s of [-1, 1]) { g(RBOX, T, s * .50, .12, .02, .20, .42, .50, A, P); g(BOX, T, s * .602, .2, .02, .004, .07, .4, Y, P); g(RBOX, T, s * .40, .16, -.34, .07, .46, .10, D, P, .3); g(CYL, T, s * .62, .04, -.04, .22, .2, .22, D, mt, 0); }
  for (let i = 0; i < 6; i++) g(BOX, T, (i - 2.5) * .12, -.2, -.489, .06, .06, .01, i & 1 ? Y : [.03, .03, .03], P, -.35); for (const s of [-1, 1]) { const on = o.pilot ? 1 : 0; g(CYL, T, s * .30, -.03, -.40, .11, .06, .11, [1, .95, .8], { e: 5 * on, m: MAT.PAINT }, PI / 2); }
  // vents glow with heat: the soft spot
  g(RBOX, T, 0, .10, .50, .66, .46, .12, D, mt); for (let i = 0; i < 4; i++) g(BOX, T, 0, -.04 + i * .09, .565, .5, .045, .012, V.mix([.05, .05, .05], [1, .30, .06], o.heat || 0), { e: 5 * (o.heat || 0), m: MAT.PAINT }, .4); for (const s of [-1, 1]) g(CYL, T, s * .26, .48, .42, .11, .28, .11, D, mt);
  // seat, pilot, canopy
  g(RBOX, T, 0, .20, .02, .42, .5, .12, [.05, .05, .05]); g(BOX, T, 0, .06, -.36, .4, .06, .12, [.04, .04, .05], mt); g(BOX, T, 0, .095, -.35, .22, .004, .07, [.2, .8, .6], { e: o.pilot ? 1.2 : .25 });
  if (o.pilot) { g(RBOX, T, 0, .12, -.10, .36, .30, .22, [.10, .10, .11], { m: MAT.CLOTH }); g(RBOX, T, 0, .37, -.14, .17, .22, .20, [.05, .05, .055]); g(BALL, T, 0, .41, -.12, .24, .22, .26, [.16, .17, .12], P); for (const s of [-1, 1]) g(RBOX, T, s * .04, .385, -.238, .06, .04, .02, [1, .34, .08], { e: 3 }); }
  const open = o.open || 0, H = xfMul(T, xf(0, .62, .16, 0, open * 1.25)); g(RBOX, H, 0, 0, -.16, .74, .07, .50, A, P); g(RBOX, H, 0, -.03, -.42, .70, .06, .06, D, P); if (o.glass === undefined || o.glass > 0) { GFX.put(BLEND, RBOX, xfMul(H, xf(0, -.24, -.44, 0, .22)), [.70, .44, .03], o.glass < 220 ? [.8, .85, .85] : [.55, .65, .6], { m: MAT.GLASS, a: 1 }); if (o.glass < 220) for (let i = 0; i < 6; i++) GFX.limb(NOCAST, xfPt(H, [.05, -.2, -.47]), xfPt(H, [.05 + cos(i * 1.1) * .26, -.2 + sin(i * 1.1) * .17, -.47]), .0015, .001, [.85, .9, .9]); }
  L(xfPt(T, [.5, .05, 0]), xfPt(K.A, [0, 0, .2]), .09, .09, D); L(xfPt(T, [-.5, .05, 0]), xfPt(K.B, [0, 0, .1]), .09, .09, D); minigun(K.A, SOLID, o.barrel || 0, o.hot || 0); rocketPod(K.B, SOLID, o.rockets);
}

// Anything in a walker's way: glass, furniture and walls give, more or less willingly. Returns true while something holds it back.
function bulldoze(o, dir, dt, pow) {
  const x = o.p[0] + dir[0] * .3, z = o.p[2] + dir[2] * .3, r = o.r + .06, y = o.p[1]; let hit = null; o.pound = (o.pound || 0) - dt;
  for (const s of World.near(x, z, r + .4)) {
    if (s.gone || s.suit || s.y1 <= y + .34 || s.y0 >= y + 2.42) continue; const cx = clamp(x, s.x0, s.x1), cz = clamp(z, s.z0, s.z1), dx = cx - o.p[0], dz = cz - o.p[2]; if (abs(cx - x) >= r || abs(cz - z) >= r || (dx * dir[0] + dz * dir[2] < .1 && hypot(dx, dz) > .05)) continue; const at = [cx, clamp(y + 1.2, s.y0, s.y1), cz];
    if (s.glass) Game.smash(s, V.mul(dir, 5)); else if (s.prop) { const p = s.prop; if (p.body) Phys.impulse(p.body, at, V.mul(V.add(dir, [0, .3, 0]), p.body.m * 2.5)); else { World.hurtProp(p, 26, dir, 4); if (!p.gone) Phys.fromProp(p, at, V.mul(V.add(dir, [0, .25, 0]), clamp(p.w * p.h * p.d, .3, 5) * .9)); } if (o.pound < 0) { o.pound = .2; Snd.play('crash', at, .8); } }
    else if (s.body) Phys.hurt(s.body, at, 60 * dt * 10, dir, .6); else if (s.door) { if (s.door.o < .3) hit = hit || at; } else if (s.pn) hit = at;
  }
  if (hit && o.pound <= 0) { o.pound = .4; for (const h of [.75, 1.4, 2.1]) World.blast([hit[0], y + h, hit[2]], h < 1 ? .7 : 1.15, pow, 5); Snd.play('collapse', hit, 1); Snd.play('kick', hit, 1.6); Fx.puff(hit, V.mul(dir, -1), [.5, .49, .46], 5, .3, .5, 1.5); Game.shake(clamp(.5 - V.dist(hit, Player.p) * .03)); Game.noise(hit, 20); }
  return !!hit;
}
function stompAt(o, own) {
  const p = o.p; Snd.play('stomp', own === 'player' ? null : p, 2.4); Fx.shock(V.add(p, [0, .15, 0]), 3.2, .7); Game.shake(clamp(.8 - V.dist(p, Player.p) * .07)); for (let i = 0; i < 16; i++) { const a = i * PI / 8; Fx.puff([p[0] + cos(a) * .8, p[1] + .08, p[2] + sin(a) * .8], [cos(a) * 2.4, .3, sin(a) * 2.4], [.45, .43, .40], 1, .25, .45, 1.3); }
  World.kickLoose(p, 3.2, 8); Phys.blast(V.add(p, [0, -.3, 0]), 3.2, 14, 7); for (const q of [...World.props]) if (!q.body && hypot(q.x - p[0], q.z - p[2]) < 2.6) World.hurtProp(q, 35, V.norm([q.x - p[0], .4, q.z - p[2]]), 4); Game.noise(p, 22);
  if (own === 'player') { for (const e of Game.foes()) { const d = d2(e.p, p); if (d < 3.6 && World.los([p[0], p[1] + 1, p[2]], e.J.ne)) { e.hurt(150 * (1.2 - d / 3.6), V.norm([e.p[0] - p[0], .9, e.p[2] - p[2]]), 'body', 6); Game.mark(e.dead); } } }
  else { const d = d2(Player.p, p); if (d < 3.4 && abs(Player.p[1] - p[1]) < .7) Game.hurtPlayer(30 * (1.2 - d / 3.4), p, true); }
}

// ---------- Shield ----------
class Shield extends Soldier {
  constructor(S, x, z, i) { super(S, x, z, i, 'pistol'); Object.assign(this, { kind: 'shield', hp: 120, shield: 260, stag: 0, fT: 1, pathT: 0, bashT: 0, col: [.085, .095, .13] }); this.pose(); }
  plate() { // where the shield is right now: kicked aside, or squarely in front
    const s = clamp(this.stag || 0), f = dirOf(this.yaw + s * .9), o = V.add(this.p, f, .50); o[1] += lerp(1.02, .74, this.crouch) - s * .25; return xfLook(V.add(o, [-cos(this.yaw), 0, sin(this.yaw)], .08 + s * .3), f);
  }
  hitTest(o, d, maxT) {
    const b = super.hitTest(o, d, maxT); if (!(this.shield > 0)) return b; const M = this.plate(), n = [-M[6], -M[7], -M[8]], k = V.dot(d, n); if (k > -.12) return b;
    const q = V.sub([M[9], M[10], M[11]], o), t = V.dot(q, n) / k; if (t < 0 || t > maxT || (b && b.t < t)) return b; const h = V.sub(V.mul(d, t), q), u = V.dot(h, [M[0], M[1], M[2]]), v = V.dot(h, [M[3], M[4], M[5]]); return abs(u) < .37 && abs(v) < .63 ? { t, part: 'plate' } : b;
  }
  hurt(dmg, dir, part, force = 2.5) {
    if (this.shield > 0) {
      const front = V.dot(dir, dirOf(this.yaw)) < -.25; if (part === 'plate') { this.shield -= dmg * 1.5; this.supp = min(1, this.supp + .1); if (this.shield <= 0) this.shatter(); return; }
      if (front && force === 5) { this.stag = 1.7; Snd.play('shield', this.p, 1.4); dmg = 12; } else if (front && force === 8) { this.shield -= dmg; dmg *= .35; this.stag = 1.2; if (this.shield <= 0) this.shatter(); }
    } super.hurt(dmg, dir, part, force);
  }
  shatter() { const M = this.plate(), p = [M[9], M[10], M[11]]; Snd.play('glass', p, 1.4); Snd.play('crash', p); for (let i = 0; i < 12; i++) World.chunk(xfPt(M, [rnd(-.3, .3), rnd(-.5, .5), 0]), [rnd(-2, 2), rnd(0, 3), rnd(-2, 2)], [rnd(.1, .3), rnd(.1, .3), .03], [.085, .09, .10], { metal: 1 }); this.shield = 0; this.drop(); }
  die(...a) { const s = this.shield; super.die(...a); if (s > 30) Game.putItem('shield', [this.p[0], this.p[1] + .7, this.p[2]], { hp: s }, [rnd(-.5, .5), 0, rnd(-.5, .5)]); }
  think(dt) { // no cover for this one: it is the cover
    const S = this.S, P = Player; this.stag = max(0, this.stag - dt); this.bashT -= dt; if (this.shield <= 0 || S.mode !== 'fight' || this.fleeing || Game.threat(this)) return super.think(dt); if (this.act) this.drop();
    if (this.stag > 0) { this.stop(dt); this.crouchTo = .5; this.gunTo = .2; S.release(this); return; } const lk = S.lk.p, d = d2(this.p, lk); this.gunTo = 1; this.crouchTo = d > 9 ? .2 : .5; this.aimAtTarget(dt); S.say(this, 'shield');
    if ((this.pathT -= dt) < 0) { this.pathT = .7; this.path = null; if (d > 3.4) this.goWhere((i, c) => hypot(World.cx(i) - lk[0], World.cz(i) - lk[2]) < 3 ? c : null, null, { x: lk[0], z: lk[2], r: 3, first: 1 }); } if (this.path && this.path.length) this.follow(dt, d > 9 ? 2.6 : 1.7, true); else this.stop(dt);
    if (this.sees && d < 1.7 && this.bashT < 0 && !P.dead) { this.bashT = 1.5; this.v = V.mul(dirOf(this.yaw), 5); Snd.play('shield', this.p, 1.2); if (Melee.strike(this, 16) === 'parry') this.stag = 1.6; }
    this.fT -= dt; if (this.ammo <= 0) { this.fT = 1.6; this.ammo = this.G.mag; Snd.play('reload', this.p); S.say(this, 'reload'); } if (this.sees && this.fT < 0 && this.burst <= 0 && S.token(this)) { this.burst = floor(rnd(2, 5)); this.fT = rnd(.9, 1.7); } if (this.sees && this.burst > 0) this.shoot(dt); else S.release(this);
  }
  pose() { super.pose(); if (!(this.shield > 0)) return; const J = this.J, M = this.plate(), r = [cos(this.yaw), 0, -sin(this.yaw)], g = smooth(this.gun), aim = dirOf(this.aimYaw, this.pitch), s = clamp(this.stag || 0); this.gunP = V.add(V.add(V.add(J.ne, r, .26), aim, .36 - .2 * s), [0, lerp(-.28, -.02, g) - this.kick * -.02 - s * .3, 0]); this.gunD = aim; [J.eR, J.hR] = ik(J.sR, V.add(this.gunP, [0, -.04, 0]), .28, .27, [r[0], -1, r[2]]);[J.eL, J.hL] = ik(J.sL, xfPt(M, [0, 0, .06]), .28, .27, [-r[0], -1, -r[2]]); }
  draw() { super.draw(); if (this.shield > 0 && !this.dead) shieldModel(this.plate(), SOLID, this.shield / 260); }
}

// ---------- Wraith ----------
class Wraith extends Soldier {
  constructor(S, x, z, i) { super(S, x, z, i, 'smg'); Object.assign(this, { kind: 'wraith', noGun: 1, hp: 80, nades: 0, cl: 1, ph2: 'stalk', tm: 0, lungeT: rnd(1, 3), flick: 0, pathT: 0, col: [.05, .055, .07] }); }
  hurt(d, dir, part, f) { this.flick = 1.1; super.hurt(d, dir, part, f); if (!this.dead && this.ph2 !== 'lunge') { this.ph2 = 'flee'; this.tm = 2.2; this.path = null; } }
  die(...a) { this.cl = 0; super.die(...a); Game.putItem('cloak', [this.p[0], this.p[1] + .7, this.p[2]], { ch: 1 }, [rnd(-.5, .5), 0, rnd(-.5, .5)]); Snd.play('cloak', this.p, 1); }
  think(dt) {
    const S = this.S, P = Player; this.gunTo = .1; if (S.mode !== 'fight' && !(S.contact && S.time - S.lk.t < 12) || Game.threat(this) || this.fleeing) return super.think(dt); if (this.act) this.drop(); const lk = S.lk.p, d = d2(this.p, P.p); this.tm -= dt; this.lungeT -= dt; this.crouchTo = .25; this.aimAtTarget(dt, true);
    const far = (i, x = World.cx(i), z = World.cz(i)) => abs(angDiff(atan2(-(x - lk[0]), -(z - lk[2])), P.yaw));
    if (this.ph2 === 'stalk') {
      if ((this.pathT -= dt) < 0 || !this.path) { this.pathT = 1.1; this.goWhere((i, c) => { const l = hypot(World.cx(i) - lk[0], World.cz(i) - lk[2]); return l < 2.6 || l > 7 ? null : c * .6 + abs(l - 4) + (far(i) < 1.3 ? 7 : 0); }, i => far(i) < .8 ? .8 : 0, { x: lk[0], z: lk[2], r: 7 }); } if (this.path && this.path.length) this.follow(dt, 4.4, true); else this.stop(dt); if (rnd() < dt * .2) Snd.play('wraith', this.p, .5);
      if (this.sees && this.lungeT < 0 && d < 5.6 && d > 1 && World.los([this.p[0], this.p[1] + .9, this.p[2]], [P.p[0], P.p[1] + .9, P.p[2]])) { this.ph2 = 'wind'; this.tm = [.62, .46, .34][opts.diff]; Snd.play('wraith', this.p, 1.8); }
    } else if (this.ph2 === 'wind') { this.crouchTo = .7; this.stop(dt); this.pushT = 0; if (this.tm < 0) { this.ph2 = 'lunge'; this.tm = .5; this.hit = 0; const q = V.norm([P.p[0] - this.p[0], 0, P.p[2] - this.p[2]]); this.ld = q; Snd.play('scrape', this.p, .8); } }
    else if (this.ph2 === 'lunge') { this.v = V.mul(this.ld, 11); this.moving = 1; this.meleeT = clamp(1 - this.tm / .5); if (!this.hit && d < 1.35 && abs(P.p[1] - this.p[1]) < 1.3) { this.hit = 1; const r = Melee.strike(this, 30); if (r === 'parry') return; if (r === 'hit') Snd.play('flesh', this.p, 1.4); } if (this.tm < 0 || this.hit) { this.meleeT = 0; this.ph2 = 'flee'; this.tm = rnd(1.6, 2.6); this.lungeT = rnd(2.2, 4); this.path = null; } }
    else { if (!this.path) this.goWhere((i, c) => hypot(World.cx(i) - P.p[0], World.cz(i) - P.p[2]) > 6 ? c + (World.vis[i] & 1 ? 5 : 0) : null); if (!this.path || this.follow(dt, 6) || this.tm < 0) { this.ph2 = 'stalk'; this.path = null; } }
  }
  update(dt) { super.update(dt); this.flick = max(0, this.flick - dt); const show = this.ph2 === 'wind' || this.ph2 === 'lunge' || (this.flick > 0 && sin(Game.time * 60) > -.4); if (show && this.cl > .9) Snd.play('cloak', this.p, .8); this.cl = damp(this.cl, show ? 0 : 1, show ? 14 : 3, dt); }
  draw() {
    const P = Player, see = this.cl > .12 && !this.dead; if (see) { const q = V.sub(this.J.ne, P.eye()), l = V.len(q), beam = P.flash && l < 16 && V.dot(q, dirOf(P.yaw, P.pitch)) / l > .9 ? .55 : 0; GFX.ghost = max(lerp(1, .035, this.cl), beam) + .006 * this.speed; } super.draw();
    if (!this.dead) for (const q of 'LR') { const h = this.J['h' + q], e = this.J['e' + q], d = V.norm(V.add(V.norm(V.sub(h, e)), dirOf(this.aimYaw), .8)), M = xfLook(h, d); GFX.put(SOLID, BOX, local(M, 0, 0, -.24), [.008, .045, .46], [.55, .57, .6], { m: MAT.METAL }); GFX.put(SOLID, BOX, local(M, 0, -.022, -.24), [.004, .004, .46], [.4, .8, 1], { e: 2 }); }
    GFX.ghost = 0;
  }
}

// ---------- Sapper ----------
const PLANT = {
  name: 'plantCharge', pre: 0, add: 0, start(e) { e.s = { t: 0 }; if (!e.goTo(e.brk.x, e.brk.z)) return false; e.S.say(e, 'plant', true); return true; },
  run(e, dt) {
    const s = e.s, b = e.brk; if (s.away) return e.follow(dt, 5) ? true : undefined; if (!s.at) { if (e.follow(dt, 4.4)) s.at = 1; return; } e.stop(dt); s.t += dt; e.crouchTo = .35; e.face(atan2(b.n[0], b.n[2]), dt, 12); e.pushT = s.t / 1.1;
    if (s.t > 1) { e.pushT = 0; if (d2(e.p, b.at) < 1.8) { e.charges--; Game.charge(b.at, b.n, e, 2.5); } s.away = 1; if (!e.goWhere((i, c) => { const l = hypot(World.cx(i) - b.at[0], World.cz(i) - b.at[2]); return l > 6.5 ? c : null; })) return true; }
  }, stop(e) { e.pushT = 0; },
};
class Sapper extends Soldier {
  constructor(S, x, z, i) { super(S, x, z, i, 'shotgun'); Object.assign(this, { kind: 'sapper', hp: 120, charges: 3, nextB: 0, col: [.20, .13, .07] }); }
  breach() { // the wall between us, if it is one worth opening
    const S = this.S, o = [this.p[0], this.p[1] + 1.2, this.p[2]], t = [S.lk.p[0], S.lk.p[1] + 1.2, S.lk.p[2]], d = V.sub(t, o), l = V.len(d); if (l < 3 || l > 18) return null; const h = World.ray(o, V.mul(d, 1 / l), l); if (!h || !h.s.pn || abs(h.n[1]) > .5) return null;
    const at = V.add(o, d, h.t / l), n = h.n, k = World.nearestFree(at[0] + n[0] * .65, at[2] + n[2] * .65, this.p[1]), x = World.cx(k), z = World.cz(k); return hypot(x - at[0], z - at[2]) < 1.4 ? { at, n, x, z } : null;
  }
  think(dt) { const S = this.S; if (this.charges > 0 && S.contact && S.time > this.nextB && !this.sees && S.time - S.lk.t > .8 && S.time - S.lk.t < 14 && !this.fleeing && !this.vault && this.act !== PLANT) { this.nextB = S.time + 2.5; const b = this.breach(); if (b) { this.brk = b; this.nextB = S.time + 9; this.drop(); this.plan = [PLANT]; } } super.think(dt); }
  die(...a) { const n = this.charges; super.die(...a); Game.putItem('c4', [this.p[0], this.p[1] + .7, this.p[2]], { n: max(1, n) }, [rnd(-.5, .5), 0, rnd(-.5, .5)]); }
  draw() { super.draw(); if (this.dead) return; const J = this.J, M = xfLook(V.mix(J.pe, J.ne, .62), dirOf(this.yaw), V.norm(V.sub(J.ne, J.pe))); for (let i = 0; i < this.charges; i++) c4Model(xfMul(M, xf((i - 1) * .13, .02, .27, 0, 0, PI / 2 * 0)), SOLID, sin(Game.time * 6 + i) > .6); for (const s of [-1, 1]) GFX.put(SOLID, BOX, local(M, s * .13, .06, -.17), [.05, .34, .02], [.75, .30, .03], { m: MAT.CLOTH }); }
}

// ---------- Mech ----------
class Mech extends Soldier {
  constructor(S, x, z, i) { super(S, x, z, i, 'smg'); Object.assign(this, { mech: 1, kind: 'mech', G: GUNS.minigun, hp: 520, pilot: 120, glass: 400, r: .6, ammo: 1e9, nades: 0, barrel: 0, heat: 0, venting: 0, spin: 0, fireT: 0, rockT: 5, lock: 0, stompT: 2, waitT: 1, rockets: 6, flin: 0 }); this.pose(); }
  eye() { return this.J.he; }
  hitTest(o, d, maxT) {
    const K = this.K; let best = null; const s = (c, r, part) => { const q = V.sub(c, o), k = V.dot(q, d); if (k < 0 || k > maxT + r) return; const m2 = V.dot(q, q) - k * k; if (m2 < r * r) { const t = k - sqrt(r * r - m2); if (t < maxT && (!best || t < best.t)) best = { t, part }; } };
    s(K.pit, .30, 'glass'); s(K.ne, .52, 'armor'); s(K.back, .36, 'vent'); s(K.hip, .36, 'armor'); for (const l of 'LR') { s(K['k' + l], .17, 'armor'); s(K['f' + l], .22, 'armor'); s(V.mix(K['h' + l], K['k' + l], .5), .16, 'armor'); } s([K.A[9], K.A[10], K.A[11]], .24, 'armor'); s([K.B[9], K.B[10], K.B[11]], .24, 'armor');
    if (best && best.part !== 'vent' && V.dot(d, dirOf(this.aimYaw)) > .55 && V.len(V.cross(V.sub(K.back, o), d)) < .42) best.part = 'vent'; return best;
  }
  hurt(dmg, dir, part, force = 2.5) {
    if (this.dead) return; this.aware = 1; this.S.alert = true; this.flin = clamp(this.flin + dmg * .0012, -.2, .2); if (!this.S.contact || this.S.time - this.S.lk.t > 3) { this.S.seedProb(Player.p); this.aimYaw += clamp(angDiff(atan2(dir[0], dir[2]), this.aimYaw), -.6, .6); }
    if (part === 'glass') { if (this.glass > 0) { this.glass -= dmg * 1.5; if (this.glass <= 0) { Snd.play('glass', this.J.he, 2); for (let i = 0; i < 30; i++) Fx.part(this.J.he, [rnd(-3, 3), rnd(0, 3), rnd(-3, 3)], rnd(1, 2), rnd(.02, .06), [.7, .8, .8], { chip: 1, g: 11, r: rnd(6) }); } } else this.pilot -= dmg * 1.6; }
    else if (part === 'vent') this.hp -= dmg * (this.venting > 0 ? 2.8 : 1.5); else if (part === 'armor') this.hp -= dmg * .42; else if (force >= 8) { this.hp -= dmg * 1.15; this.glass -= dmg * .5; this.pilot -= dmg * .12; } else this.hp -= dmg * .12;
    if (this.hp <= 0 || this.pilot <= 0) this.die(dir, part, force);
  }
  die(dir) { // the pilot leaves; the suit stays
    if (this.dead) return; this.dead = 1; this.S.release(this); const K = this.K, s = new Soldier(this.S, this.p[0], this.p[2], this.id, 'smg'), f = dirOf(this.aimYaw); s.p = V.add([this.p[0], this.p[1] + .9, this.p[2]], f, .75); s.yaw = s.aimYaw = this.aimYaw; s.col = [.16, .17, .12]; s.pose(); s.v = [f[0] * 1.5, 1, f[2] * 1.5]; s.die(V.norm([f[0], .5, f[2]]), 'body', 2);
    Snd.play('mechDown', this.p, 2); Fx.sparks(K.back, V.mul(f, -1), 40, 6); Fx.puff(K.back, [0, 1, 0], [.2, .2, .2], 8, .4, .6, 1.4); Fx.light(K.back, [12, 7, 3], 7, .3); Game.putSuit({ p: [...this.p], yaw: this.yaw, aimYaw: this.aimYaw, armor: clamp(160 + 260 * this.hp / 520, 160, 420), glass: this.glass, rockets: max(4, this.rockets) }); Game.shake(.3); Game.note('The walker is empty. Press E to take it');
  }
  walk(x, z, sp, dt) { const dx = x - this.p[0], dz = z - this.p[2], l = hypot(dx, dz); if (l < .3) return this.halt(dt), true; const dir = [dx / l, 0, dz / l], held = bulldoze(this, dir, dt, 46), y = atan2(-dx, -dz); this.yaw += clamp(angDiff(y, this.yaw), -2 * dt, 2 * dt); const k = held ? 0 : sp * clamp(cos(angDiff(y, this.yaw)), .15, 1); this.v[0] = damp(this.v[0], dir[0] * k, 5, dt); this.v[2] = damp(this.v[2], dir[2] * k, 5, dt); return false; }
  halt(dt) { this.v[0] = damp(this.v[0], 0, 6, dt); this.v[2] = damp(this.v[2], 0, 6, dt); }
  update(dt) {
    const S = this.S, P = Player, lk = S.lk.p, since = S.time - S.lk.t, fight = S.contact && since < 15; this.sense(dt); this.flin = damp(this.flin, 0, 5, dt); this.rockT -= dt; this.stompT -= dt; const d = d2(this.p, lk); this.plan = [{ name: this.venting > 0 ? 'cooling' : this.lock > 0 ? 'rocket' : fight ? 'advance' : 'patrol' }];
    if (this.venting > 0) { this.venting -= dt; this.heat = clamp(this.venting / 2.8); this.halt(dt); if (rnd() < dt * 14) Fx.puff(this.K.back, V.mul(dirOf(this.aimYaw), -1.5), [.8, .8, .8], 1, .2, .3, 1.3); }
    else if (fight) { S.say(this, 'mech'); const hold = this.sees ? 6 : 1.2; if (d > hold) this.walk(lk[0], lk[2], this.fireT > 0 ? 1.1 : 2.3, dt); else { this.halt(dt); this.yaw += clamp(angDiff(this.aimYaw, this.yaw), -1.2 * dt, 1.2 * dt); } if (d < 3 && this.sees && this.stompT < 0) { this.stompT = 2.6; stompAt(this, this); } }
    else if (this.path && this.path.length) { const w = this.path[0]; if (this.walk(w.x, w.z, 1.5, dt) || hypot(w.x - this.p[0], w.z - this.p[2]) < .5) this.path.shift(); this.aimYaw += clamp(angDiff(this.yaw, this.aimYaw), -1.2 * dt, 1.2 * dt); if (!this.path.length) this.waitT = rnd(1.5, 4); } else { this.halt(dt); this.aimYaw += sin(S.time * .8) * .4 * dt; if ((this.waitT -= dt) < 0) { const t = S.searchTarget(this); if (t) this.goTo(t[0], t[1], 0, t[2]); this.waitT = 3; } }
    let shooting = false; if (fight && this.venting <= 0) {
      const t = this.sees ? P.at(P.h * .65) : V.add(lk, [0, 1, 0]), q = V.sub(t, this.K.ne), y = atan2(-q[0], -q[2]); this.aimYaw += clamp(angDiff(y, this.aimYaw), -1.9 * dt, 1.9 * dt); this.pitch = damp(this.pitch, atan2(q[1], hypot(q[0], q[2])), 6, dt); const on = abs(angDiff(y, this.aimYaw)) < .25;
      if (this.lock > 0) { if ((this.lock -= dt) <= 0 && this.rockets > 0) { this.rockets--; const o = xfPt(this.K.B, [0, 0, -.6]); Game.rocket(this, o, V.norm(V.sub(V.add(t, [0, -.5, 0]), o))); this.rockT = rnd(6, 9); } } else if (this.rockT < 0 && this.rockets > 0 && d > 6 && on && World.los(this.K.ne, t)) { this.lock = .85; Snd.play('lock', this.p, 2); }
      else if (on && (this.sees || since < 4) && d < 24) { shooting = true; if (this.spin < .2) Snd.play('spin', this.p, 1.6); }
    } this.spin = clamp(this.spin + (shooting ? dt / .85 : -dt / 1.2)); this.barrel += this.spin * 26 * dt;
    if (shooting && this.spin >= 1) { this.fireT += dt; this.heat = clamp(this.fireT / 3.4); if ((this.shotT -= dt) <= 0) { this.shotT = this.G.ecd; const o = xfPt(this.K.A, [0, 0, -1]), t = this.sees ? P.at(P.h * rnd(.45, .85)) : V.add(lk, [rnd(-.5, .5), rnd(.5, 1.4), rnd(-.5, .5)]), sp = .042 * [1.4, 1, .8][opts.diff] + hypot(P.v[0], P.v[2]) * .006, dr = V.norm(V.sub(t, o)); Game.fire(this, o, V.norm(V.add(dr, [rnd(-sp, sp), rnd(-sp, sp) * .7, rnd(-sp, sp)])), 80, this.G.edmg, null, 0, 2.6); } if (this.fireT > 3.4) { this.venting = 2.8; this.fireT = 0; Snd.play('vent', this.p, 1.6); } } else if (this.venting <= 0) { this.fireT = max(0, this.fireT - dt * .7); this.heat = this.fireT / 3.4; }
    { const dx = P.p[0] - this.p[0], dz = P.p[2] - this.p[2], l = hypot(dx, dz), R = this.r + P.r + .1; if (l < R && l > .01 && P.p[1] < 2.2) { P.v[0] += dx / l * 30 * dt; P.v[2] += dz / l * 30 * dt; this.v[0] *= .8; this.v[2] *= .8; } }
    for (const a of 'xz') { const i = a === 'x' ? 0 : 2, q = [...this.p]; q[i] += this.v[i] * dt; let ok = !!World.cellAt(q[0], q[2]); if (ok) for (const s of World.near(q[0], q[2], this.r)) if (!s.glass && !s.body && !s.prop && s.y1 > .4 && s.y0 < 2.4 && hypot(clamp(q[0], s.x0, s.x1) - q[0], clamp(q[2], s.z0, s.z1) - q[2]) < this.r - .04 && hypot(clamp(this.p[0], s.x0, s.x1) - this.p[0], clamp(this.p[2], s.z0, s.z1) - this.p[2]) > hypot(clamp(q[0], s.x0, s.x1) - q[0], clamp(q[2], s.z0, s.z1) - q[2])) { ok = false; break; } if (ok) this.p[i] = q[i]; else this.v[i] = 0; } this.p[1] = damp(this.p[1], World.floor(this.p[0], this.p[2]), 8, dt);
    this.speed = hypot(this.v[0], this.v[2]); const ph = this.ph; this.ph += this.speed * dt * 1.75; if (floor(ph / PI) !== floor(this.ph / PI) && this.speed > .3) { Snd.play('stomp', this.p, 1.3); Game.shake(clamp(.22 - V.dist(this.p, P.p) * .014)); World.kickLoose(this.p, 1.2, 3); Fx.puff([this.p[0], this.p[1] + .06, this.p[2]], [0, .3, 0], [.45, .43, .4], 2, .2, .3); } this.pose();
  }
  pose() { const o = this; o.K = mechPose({ p: o.p, yaw: o.yaw, aimYaw: o.aimYaw || 0, pitch: o.pitch, ph: o.ph, speed: o.speed, crouch: o.venting > 0 ? .5 : 0, flin: o.flin }); o.J = { pe: o.K.hip, ne: o.K.ne, he: o.K.pit }; o.gunP = [o.K.A[9], o.K.A[10], o.K.A[11]]; o.gunD = dirOf(o.aimYaw || 0); }
  draw() { if (this.dead) return; mechDraw({ yaw: this.yaw, barrel: this.barrel, heat: this.heat, hot: this.heat, pilot: 1, glass: this.glass, rockets: this.rockets }, this.K); const f = dirOf(this.aimYaw), at = V.add(this.K.ne, f, 1.9); Fx.lights.push({ p: at, c: [1.6, 1.4, 1], r: 8, life: .001, max: 1 }); if (this.lock > 0) { const p = xfPt(this.K.B, [0, 0, -.6]), h = World.ray(p, f, 30); GFX.limb(BLEND, p, V.add(p, dirOf(this.aimYaw, this.pitch), h ? h.t : 30), .004, .004, [1, .1, .05], { e: 4, add: 1, a: .7 }); } if (this.venting > 0) Fx.lights.push({ p: V.add(this.K.back, f, -.4), c: [5 * this.heat, 1.8 * this.heat, .5], r: 5, life: .001, max: 1 }); }
}
const FOES = { shield: Shield, wraith: Wraith, sapper: Sapper, mech: Mech };

// ---------- the suit, with you in it ----------
const MINI = { k: 'minigun', ammo: Infinity, res: Infinity };
const Suit = {
  enter(P, s) {
    Game.suits.splice(Game.suits.indexOf(s), 1); s.solid.gone = 1; World.solids = World.solids.filter(q => !q.gone); World.dirty = true; P.p = [...s.p]; P.mech = { armor: s.armor, rockets: s.rockets, heat: 0, hot: 0, spin: 0, barrel: 0, rt: 0, boot: 1, field: 0, fe: s.fe === undefined ? 1 : s.fe, cloak: 0, ce: 1, fhit: 0, hits: [], fdown: 0 }; Game.later(1.3, () => P.mech && Game.note('{gear} raises the force field, {cloak} cloaks the walker')); P.mech.max = max(420, s.armor); P.r = .58; P.h = 2.4; P.slideT = 0; P.reloadT = 0; P.cook = 0; P.kitT = 0; P.v = [0, 0, 0]; P.ads = 0; mouse.fire = mouse.held = mouse.aim = false; if (P.gear) P.gear.on = 0; Snd.play('mechUp', null, 1.4); Game.shake(.2);
    const q = Game.squads.find(s => s.mode === 'fight' && s.alive.length); if (q) Game.later(1.5, () => q.alive[0] && q.say(q.alive[0], 'suit', true));
  },
  leave(P, wreck) {
    const m = P.mech, at = [...P.p]; P.mech = null; P.r = .3; P.h = 1.75; P.cool = .3; P.draw = 1; mouse.fire = mouse.held = mouse.aim = false;
    if (wreck) { P.grace = .7; P.v = [-dirOf(P.yaw)[0] * 5, 5, -dirOf(P.yaw)[2] * 5]; for (let i = 0; i < 22; i++) World.chunk(V.add(at, [rnd(-.6, .6), rnd(.3, 2), rnd(-.6, .6)]), [rnd(-6, 6), rnd(1, 7), rnd(-6, 6)], [rnd(.1, .5), rnd(.08, .3), rnd(.1, .4)], pick([[.17, .18, .125], [.07, .072, .07], [.62, .42, .05]]), { metal: 1 }); Game.boomAt(V.add(at, [0, .6, 0]), .8, 40); Game.note('The walker is gone'); return; }
    let spot = null; for (const r of [1.25, 1.6, 2.1]) for (let i = 0; i < 12 && !spot; i++) { const a = P.yaw + PI + (i & 1 ? 1 : -1) * Math.ceil(i / 2) * PI / 6, x = at[0] - sin(a) * r, z = at[2] - cos(a) * r; if (!World.walk[World.ci(x, z, at[1])] && World.los([at[0], at[1] + 1.2, at[2]], [x, at[1] + 1.2, z])) spot = [x, World.floorAt(x, z, at[1] + .3), z]; } P.p = spot || [...at]; P.v = [0, 0, 0]; Game.putSuit({ p: at, yaw: P.yaw, aimYaw: P.yaw, armor: m.armor, glass: 1e3, rockets: m.rockets, fe: m.fe, taken: 1 }); Snd.play('mechDown', null, .8);
  },
  update(P, dt, sp) {
    const m = P.mech; m.rt -= dt; m.boot = max(0, m.boot - dt * 1.2); if (m.hot > 0 && (m.hot -= dt) <= 0) m.heat = 0; const want = mouse.held && m.hot <= 0 && m.boot <= 0; if (want && m.spin < .05) Snd.play('spin', null, .8); m.spin = clamp(m.spin + (want ? dt / .4 : -dt)); m.barrel += m.spin * 30 * dt;
    // Force field: soaks 300 damage, then needs a rest. Cloak: ten seconds, dropped for a moment by every shot.
    m.fhit = damp(m.fhit, 0, 5, dt); m.fdown -= dt; for (const h of m.hits) h.t -= dt * 2.2; m.hits = m.hits.filter(h => h.t > 0); m.fe = clamp(m.fe + (m.field ? -dt / 45 : m.fdown > 0 ? 0 : dt / 11)); if (m.field && m.fe <= 0) { m.field = 0; m.fdown = 2; } m.fs = damp(m.fs || 0, m.field ? 1 : 0, 9, dt);
    if (m.cloak) { m.ce -= dt / 10; if (m.ce <= 0) { m.ce = 0; m.cloak = 0; Snd.play('cloak', null, .9); Game.note('Cloak spent'); } } else m.ce = min(1, m.ce + dt / 16);
    if (want && m.spin >= 1) { if (P.cool <= 0) { P.shoot(); m.heat += .011; if (m.heat >= 1) { m.hot = 2.2; Snd.play('vent', null, 1); } } } else if (m.hot <= 0) m.heat = max(0, m.heat - dt * .32); else m.heat = clamp(m.hot / 2.2);
    if (mouse.aim && !m.held && m.rockets > 0 && m.rt <= 0 && m.boot <= 0) { m.rt = .55; m.rockets--; const o = xfPt(Game.cam.m, [-.5, -.3, -.9]), h = World.ray(P.eye(), dirOf(P.yaw, P.pitch), 50), t = V.add(P.eye(), dirOf(P.yaw, P.pitch), h ? max(h.t, 3) : 50); Game.rocket('player', o, V.norm(V.sub(t, o))); Game.shake(.25); P.kickZ = 1; } m.held = mouse.aim;
    if (P.wish) bulldoze(P, P.wish, dt, P.sprint ? 80 : 46);
  },
  cockpit(P, cam, dt) { // what the pilot sees of it
    const T = cam.m, m = P.mech, g = (b, x, y, z, sx, sy, sz, c, o, p = 0, w = 0, r = 0) => GFX.put(VIEW, b, xfMul(T, xf(x, y, z, w, p, r)), [sx, sy, sz], c, o), A = [.15, .16, .115], D = [.05, .052, .055], Pn = { m: MAT.PAINT }, mt = { m: MAT.METAL }, b = P.bob, up = -m.boot * .5, sx = sin(P.bobT * .5) * .02 * b, sy = -abs(cos(P.bobT * .5)) * .025 * b, asp = innerWidth / innerHeight, W = .262 * asp;
    for (const s of [-1, 1]) { g(RBOX, s * (W + .02), .05, -.52, .07, 1.1, .08, A, Pn, 0, 0, s * .16); g(RBOX, s * (W - .015), .05, -.50, .012, 1.1, .03, D, mt, 0, 0, s * .16); for (const y of [-.2, .1, .3]) g(CYL, s * (W - .012), y, -.478, .016, .01, .016, [.3, .3, .3], mt, PI / 2); } g(RBOX, 0, .297, -.52, W * 2.4, .05, .10, A, Pn); g(RBOX, 0, -.29, -.52, W * 2.4, .12, .16, D, mt, .35); g(BOX, 0, .268, -.50, .2, .008, .03, [.6, .42, .05], Pn);
    for (const [x, k, c] of [[-.12, m.armor / m.max, m.armor < 130 ? [1, .15, .08] : [.25, .9, .6]], [.12, m.heat, m.hot > 0 ? [1, .15, .05] : [1, .6, .15]]]) { g(BOX, x, -.208, -.445, .16, .022, .004, [.02, .025, .03], undefined, -.4); g(BOX, x - .075 * (1 - clamp(k)), -.207, -.442, max(.002, .15 * clamp(k)), .012, .004, c, { e: 1.5 }, -.4); } for (let i = 0; i < 6; i++) g(CYL, (i - 2.5) * .012, -.208, -.442, .009, .006, .009, i < m.rockets ? [1, .4, .1] : [.08, .04, .03], { e: i < m.rockets ? 1.6 : 0 }, 1.2);
    for (const [x, k, c, on] of [[-.235, m.fe, [.3, .7, 1], m.field], [.235, m.ce, [.75, .4, 1], m.cloak]]) { g(BOX, x, -.208, -.445, .055, .022, .004, [.02, .025, .03], undefined, -.4); g(BOX, x - .0245 * (1 - k), -.207, -.442, max(.002, .049 * k), .012, .004, c, { e: on ? 3 : .7 }, -.4); }
    if (m.fs > .02) { const o = [T[9], T[10] - .7, T[11]]; GFX.put(BLEND, BALL, xf(...o, 0), [5.2, 5.2, 5.2], [.25, .6, 1], { m: MAT.FIELD, a: m.fs * (.55 + .9 * m.fhit), e: .4 + 2 * m.fhit }); for (const h of m.hits) { const q = V.add(o, h.d, 2.45), s = (1.1 - h.t) * 1.8 + .2; GFX.put(BLEND, BALL, [...xfLook(q, h.d, abs(h.d[1]) > .9 ? [1, 0, 0] : [0, 1, 0]).slice(0, 9), ...q], [s, s, .06], [.45, .8, 1], { m: MAT.SOFT, a: h.t * .8, e: 2, add: 1 }); } }
    if (P.cl > .05) GFX.ghost = P.cl;
    const M = xfMul(T, xf(W * .80 + sx, -.275 + sy + up, -.50 + P.kickZ * .02 * (m.spin >= 1 ? 1 : 0), .05, .02)), N = xfMul(T, xf(-W * .80 + sx, -.30 + sy + up, -.56 + max(0, m.rt) * .12, -.05, .02)); minigun(M, VIEW, m.barrel, m.heat); rocketPod(N, VIEW, m.rockets); GFX.ghost = 0;
    if (Game.flashT > 0) { const s = rnd(.8, 1.3); for (const [z, r] of [[-1.0, .16], [-1.1, .10], [-.98, .34]]) GFX.put(BLEND, BALL, local(M, 0, 0, z), [r * s, r * s, r * s * 1.4], [1, .66, .28], { m: MAT.SOFT, a: .9, e: 8, add: 1 }); }
  },
};
