'use strict';
/* guns.js — weapon stats, weapon models (shared by soldiers, pickups and the player) and the first-person hands. */

// dmg/cd: in the player's hands. edmg/ecd: in a soldier's. block: damage per hit to walls and furniture.
const GUNS = {
  pistol: { name: 'Pistol', dmg: 36, cd: .13, mag: 15, spread: .013, ads: .0018, reload: 1.25, kick: 1, speed: 130, snd: 'pistol', block: 1.7, hand: 1, edmg: 8, ecd: .3 },
  rifle: { name: 'Assault rifle', dmg: 27, cd: .096, mag: 30, auto: 1, spread: .020, ads: .0045, reload: 1.8, kick: .75, speed: 150, snd: 'rifle', block: 1.8, sight: .112, edmg: 9, ecd: .098 },
  smg: { name: 'Submachine gun', dmg: 18, cd: .062, mag: 35, auto: 1, spread: .030, ads: .009, reload: 1.5, kick: .45, speed: 120, snd: 'smg', block: 1.1, sight: .092, edmg: 6, ecd: .07, espread: .012 },
  minigun: { name: 'Minigun', dmg: 21, cd: .048, mag: 1, auto: 1, spread: .026, ads: .026, reload: 1, kick: .3, speed: 140, snd: 'mini', block: 5, edmg: 6, ecd: .06 },
  shotgun: { name: 'Shotgun', dmg: 15, pellets: 9, cd: .78, mag: 7, spread: .055, ads: .035, reload: 2.1, kick: 2.6, speed: 110, snd: 'shotgun', block: 2.2, sight: .072, edmg: 6, ecd: .95, espread: .045 },
  marksman: { name: 'Marksman rifle', dmg: 74, cd: .36, mag: 10, spread: .040, ads: .0004, reload: 2.2, kick: 2.2, speed: 260, snd: 'crack', block: 3, sight: .112, edmg: 30, ecd: 1.5, zoom: .30, rounds: 4 },
  launcher: { name: 'Rocket launcher', dmg: 0, cd: .6, mag: 1, spread: .012, ads: .003, reload: 2.4, kick: 3, speed: 60, snd: 'rocket', block: 1, sight: .1435, edmg: 0, ecd: 4, rocket: 1, rounds: 8, zoom: .72 },
};

// Grip at the origin, barrel toward -Z. pump: 0..1 slides the shotgun's fore-end; mag: magazine offset (null hides it)
function gunModel(k, M, layer, pump = 0, mag = 0) {
  Forge.draw(k, M, layer, { pump, mag });
}
function grenadeModel(M, layer, lit) { const b = (m, y, sx, sy, sz, c, o) => GFX.put(layer, m, xfMul(M, xf(0, y, 0)), [sx, sy, sz], c, o); b(RBOX, 0, .068, .088, .068, [.11, .14, .08], { m: MAT.PAINT }); b(CYL, .052, .03, .03, .03, [.3, .3, .3], { m: MAT.METAL }); b(BOX, .045, .016, .06, .075, [.35, .34, .3], { m: MAT.METAL }); b(CYL, .0, .071, .014, .071, [.55, .42, .08]); GFX.put(layer === VIEW ? VIEW : NOCAST, BALL, xfMul(M, xf(0, .078, 0)), [.02, .02, .02], [1, .1, .05], { e: lit ? 8 : .5 }); }

/* The left hand closes round the fore-end by itself: the palm is pressed to the lower left of it, then every joint bends until it touches.
   g: middle and half size of the fore-end seen end on, z: where along the barrel, tilt: how far round to the left the palm sits. */
const Grasp = (() => {
  const FORE = { rifle: { y: .034, w: .0252, h: .0262, r: .011, z: -.318, tilt: .78 }, shotgun: { y: .0105, w: .0220, h: .0255, r: .008, z: -.322, tilt: .78 }, marksman: { y: .030, w: .0215, h: .0230, r: .010, z: -.330, tilt: .78 }, launcher: { y: .066, w: .0440, h: .0440, r: .0430, z: -.215, tilt: .60 }, smartr: { y: .043, w: .0205, h: .0235, r: .007, z: -.232, tilt: .78 } }, made = {};
  const solve = k => {
    const g = FORE[k], sd = p => { const x = abs(p[0]) - g.w + g.r, y = abs(p[1] - g.y) - g.h + g.r; return hypot(max(x, 0), max(y, 0)) + min(max(x, y), 0) - g.r; }, LEN = [[.0440, .0255, .0172], [.0490, .0300, .0184], [.0450, .0280, .0180], [.0360, .0215, .0156], [.0440, .0345, .0211]], RAD = [[.0112, .0102, .0090], [.0115, .0105, .0092], [.0110, .0100, .0088], [.0098, .0089, .0078], [.0130, .0122, .0105]];
    const H0 = [-.62, 0, -.785, 0, -1, 0, -.785, 0, .62, 0, 0, 0], R = xf(0, 0, 0, 0, 0, -g.tilt), F = xfMul(R, H0), n = [-F[3], -F[4], -F[5]]; // n: out of the palm
    let W = [...F.slice(0, 9), ...V.add([0, g.y, g.z], n, -.12)]; W = [...W.slice(0, 9), ...V.add(W.slice(9), F.slice(6, 9), .052)]; const pads = [[.022, -.0115, -.044, .0140], [-.022, -.0095, -.042, .0120], [0, -.002, -.078, .0125]]; for (let i = 0; i < 200; i++) { if (pads.some(q => sd(xfPt(W, q)) < q[3] - .0015)) break; W = [...W.slice(0, 9), ...V.add(W.slice(9), n, .0007)]; }
    const p = { c: [0, 1, 2, 3].map(() => [.02, .05, .03]), sp: .25, t: [0, 0, .1, .1, 0] }, seg = (b, f, j, s) => xfPt(xfMul(W, b[2 + f * 3 + j]), [0, 0, -LEN[f][j] * s]), gap = (b, f, j) => min(...[.35, .7, 1].map(s => sd(seg(b, f, j, s)) - RAD[f][j]));
    for (let f = 0; f < 4; f++) for (let j = 0; j < 3; j++) { const top = [1.25, 1.65, 1.0][j]; while (p.c[f][j] < top && gap(Hands.bones(p, true), f, j) > -.0012) p.c[f][j] += .03; }
    let best = null, bs = 9; for (let a = -.9; a < .95; a += .3) for (let l = -.8; l < .85; l += .2) for (const m of [0, .25, .5, .8]) for (const e of [0, .3, .6]) { const q = { ...p, t: [a, l, m, e, 0] }, b = Hands.bones(q, true); let s = .004 * (abs(a) + abs(l) + m); for (let j = 0; j < 3; j++) for (const u of [.5, 1]) { const d = sd(seg(b, 4, j, u)) - RAD[4][j]; s += d < -.001 ? -d * 6 : d * (j + 1) * .5; } const tip = seg(b, 4, 2, 1); s += .25 * max(0, tip[2] - (W[11] - .05)); if (s < bs) { bs = s; best = q; } } return { W, p: best };
  };
  return k => FORE[k] && (made[k] || (made[k] = solve(k)));
})();

// halfway between two placements, straightened out
const xfMix = (a, b, t) => { const m = a.map((v, i) => lerp(v, b[i], t)), z = V.norm([m[6], m[7], m[8]]), x = V.norm(V.cross([m[3], m[4], m[5]], z)), y = V.cross(z, x); return [...x, ...y, ...z, m[9], m[10], m[11]]; };
// hand(which 0 left 1 right, wrist placement, finger pose, where the elbow is as the eye sees it)
const viewHand = (P, cam) => { const w = P.wear || 'crew'; Models.want(['fp_' + w + 0, 'fp_' + w + 1], 1); return (n, W, pz, el) => { const B = Hands.pose(pz, !n).map(m => xfMul(W, m)); B[0] = People.handFrame([W[9], W[10], W[11]], xfPt(cam.m, el), [W[3], W[4], W[5]]); GFX.model(VIEW, 'fp_' + w + n, B, { f: .1, t: [1, 1, 1] }); }; };

/* Where the elbow has to be, seen from the eye: the shoulder sits below and behind the eye and slides forward a little when the hand is far away,
   the upper arm hangs from it and the elbow points down, a little outward. The forearm then lies as it does on somebody holding that gun. */
const viewElbow = (n, W, cam, out = .34) => {
  const c = cam.m, d = [W[9] - c[9], W[10] - c[10], W[11] - c[11]], h = [0, 3, 6].map(i => d[0] * c[i] + d[1] * c[i + 1] + d[2] * c[i + 2]), s = n ? 1 : -1, sh = [s * .185, -.27, .06], l = V.dist(sh, h), far = max(0, l - .50); const a = V.add(sh, V.norm(V.sub(h, sh)), min(far, .30));
  const e = ik(a, h, .30, .27, [s * out, -1, .10])[0]; return V.add(h, V.norm(V.sub(e, h)), .5);
};

function drawViewGun(P, cam, dt) {
  if (P.dead || P.ads > .86 && GUNS[P.gun.k].zoom && !GUNS[P.gun.k].rocket) return; if (P.mech) { P.toss = 0; P.sway = [0, 0]; return Suit.cockpit(P, cam, dt); } GFX.ghost = P.cl > .25 ? .9 : 0; const w = P.gun, k = w.k, G = GUNS[k], blade = G.melee, long = !G.hand && !blade, sw = opts.sway; // sway is an option now, and much gentler
  P.sway = [damp(P.sway[0] || 0, clamp((mouse.sx || 0) * .0009, -.04, .04) * sw, 16, dt), damp(P.sway[1] || 0, clamp((mouse.sy || 0) * .0009, -.03, .03) * sw, 16, dt)]; P.run = damp(P.run || 0, P.sprint && P.ground ? 1 : 0, 9, dt); P.sl = damp(P.sl || 0, P.slideT > 0 ? 1 : 0, 10, dt); P.draw = damp(P.draw === undefined ? 1 : P.draw, 0, 9, dt); P.toss = max(0, (P.toss || 0) - dt * 2.2);
  const a = P.ads, b = P.bob * (1 - a * .9) * lerp(.35, 1, min(1, sw)), q = P.reloadT > 0 ? 1 - P.reloadT / G.reload : 0, R = P.reloadT > 0 ? sin(PI * clamp(q) ** .8) : 0, r = P.run, t = Game.real, cl = P.climb ? sin(PI * clamp(P.climb.u * 1.05)) : 0, down = P.draw * .3 + cl * (long ? .24 : .16) + (P.cook ? .07 : 0) + .35 * sin(PI * clamp(P.kitT / 1.2)) ** .5 * (P.kitT > 0);
  const M = blade ? Melee.pose(P, cam, dt) : xfMul(cam.m, xf(lerp(long ? .120 : .145, 0, a) + sin(P.bobT) * .011 * b - P.sway[0] * .4 - r * .04, lerp(long ? -.158 : -.135, -(G.sight || .0525), a) - abs(cos(P.bobT)) * .012 * b + P.sway[1] * .3 - r * .05 + R * .03 - down, lerp(long ? -.40 : -.46, long ? -.27 : -.40, a) + P.kickZ * .045 * G.kick, P.sway[0] * .8 + r * .55 + R * (long ? .22 : .35), P.kickZ * (long ? .05 : .17) * G.kick * (1 - a * .5) - r * .35 + R * (long ? .18 : .32) - P.sway[1] * .7 - down, P.sl * .35 + R * -.4 + P.sway[0] * .5));
  const hand = viewHand(P, cam), H = People.HOLD, poly = { m: MAT.POLY }, st = { m: MAT.GUN }, PZ = Hands.POSES, T = cam.m, at = (y, z) => long ? (k === 'smg' ? H.v(y, z) : H.l(y, z)) : H.v(y, z);
  const pump = k === 'shotgun' ? (P.cool > .1 ? sin(PI * clamp((P.cool - .1) / .5)) : q ? abs(sin(q * 14)) * .4 : 0) : 0, pull = P.cool > 0 && mouse.fire ? 1 : clamp(P.kickZ * 2), fist = (x, y, z) => xfMul(T, [0, 1, 0, -1, 0, 0, 0, 0, 1, x, y, z]);
  if (blade) { bladeModel(k, xfMul(M, xf(0, -.045, .03, 0, PI / 2)), VIEW); Melee.trail(P, M); const W = xfMul(M, H.r); hand(1, W, PZ.fist, V.mix([.36, -.58, -.10], viewElbow(1, W, cam, .6), .5)); }
  else {
    const out = smooth(q / .22), ins = smooth((q - .45) / .22), off = q ? (q < .40 ? -.32 * out : -.32 * (1 - ins)) : 0;
    Forge.draw(k, M, VIEW, { pump, mag: q > .34 && q < .42 ? null : off, slide: long ? 0 : w.ammo <= 0 && P.reloadT < .1 ? .032 : P.slideBack * .034, trig: pull, g: 2 });
    const W = xfMul(M, H.r); hand(1, W, Hands.mix(PZ.straight, PZ.trigger, mouse.fire || pull ? 1 : .55), viewElbow(1, W, cam, long ? .75 : .55));
  }
  const busy = P.climb || P.kitT > 0 || P.detT > 0 || P.cook || P.toss > 0 || (P.gear && P.gear.k === 'shield' && P.gear.on);
  if (P.climb) { // the left hand on the edge
    const c = P.climb, y = clamp(c.t + .04 - T[10], -.62, .16), z = -lerp(.62, .22, clamp(c.u * 1.2)), e = smooth(c.u * 6) * smooth((1 - c.u) * 4), h = [-.20, lerp(-.75, y, e), z]; hand(0, xfMul(T, xfMul(xf(...h, .25, -P.pitch * .6 - .12, .1), xf(0, 0, 0))), Hands.mix(PZ.cup, PZ.rest, .6), [h[0] - .16, h[1] - .36, h[2] + .30]);
  } else if (P.kitT > 0) { // an injector into the forearm, or close enough
    const u = 1 - P.kitT / 1.2, e = smooth(u * 4) * smooth((1 - u) * 5), h = [-.10 + .06 * e, -.42 + .26 * e, -.40], jb = smooth((u - .3) * 8); hand(0, fist(h[0] - .05, h[1], h[2] + .06), PZ.fist, [h[0] - .22, h[1] - .26, h[2] + .34]); const a = [h[0] - .005, h[1] + .08 - .05 * jb, h[2] - .015]; for (const [y, r, l, c, o] of [[.02, .02, .09, [.75, .77, .74], poly], [.075, .012, .05, [.3, .3, .3], st], [.10, .024, .008, [.8, .06, .05], poly], [-.04, .003, .05, [.6, .6, .6], st]]) GFX.put(VIEW, CYL, xfMul(T, xf(a[0], a[1] + y, a[2])), [r * 2, l, r * 2], c, o); GFX.put(VIEW, CYL, xfMul(T, xf(a[0], a[1] + .02, a[2])), [.041, .05 * (1 - jb) + .004, .041], [.2, 1, .45], { e: 1.5 });
  } else if (P.detT > 0) { const e = smooth(min(P.detT * 5, (.6 - P.detT) * 8)), h = [-.16, -.40 + .24 * e, -.40]; hand(0, fist(h[0] - .05, h[1], h[2] + .06), PZ.fist, [h[0] - .16, h[1] - .26, h[2] + .34]); GFX.put(VIEW, RBOX, xfMul(T, xf(h[0], h[1] + .04, h[2] - .015, 0, -.2)), [.045, .12, .03], [.05, .05, .055], poly); GFX.put(VIEW, BOX, xfMul(T, xf(h[0], h[1] + .09, h[2] + .003, 0, -.2)), [.02, .012, .006], [1, .12, .05], { e: 4 }); GFX.limb(VIEW, xfPt(T, [h[0], h[1] + .10, h[2] - .02]), xfPt(T, [h[0], h[1] + .23, h[2] - .05]), .003, .002, [.1, .1, .1], st); }
  else if (P.cook || P.toss > 0) { const u = P.toss > 0 ? 1 - P.toss : 0, h = P.cook ? [-.17, -.12, -.42] : [-.17 + u * .1, -.12 + sin(u * PI) * .16 - u * .2, -.42 - sin(u * PI) * .25]; if (P.cook) grenadeModel(xfMul(T, xf(h[0] + .010, h[1] - .012, h[2] - .015)), VIEW, sin(t * 20) > 0); hand(0, fist(h[0] - .05, h[1], h[2] + .06), P.cook ? Hands.mix(PZ.cup, PZ.fist, .35) : PZ.rest, [h[0] - .18, h[1] - .26, h[2] + .34]); }
  else if (busy) { const s = P.guard || 0, M2 = xfMul(T, xf(lerp(-.52, -.27, s), lerp(-.60, -.21, s) - P.sway[1], lerp(-.40, -.60, s) + (P.plateKick || 0) * .07, .10 + .5 * (1 - s), .02, .04)); P.plateKick = damp(P.plateKick || 0, 0, 12, dt); shieldModel(xfMul(M2, [.5, 0, 0, 0, .5, 0, 0, 0, .5, 0, 0, 0]), VIEW, P.gear.hp / 260); hand(0, xfMul(M2, [0, 1, 0, -1, 0, 0, 0, 0, 1, -.05, -.05, .11]), PZ.fist, [-.40, -.48, .06]); }
  else if (!blade) {
    const a0 = H.at[k] || H.at.rifle, gr = Grasp(k), home = gr ? [...gr.W.slice(0, 11), gr.W[11] + pump * .09] : at(a0[0], a0[1] + pump * .09), magAt = k === 'shotgun' ? H.l(-.030, -.10) : long ? H.v(-.135, -.115) : [0, .75, -.66, -1, 0, 0, 0, .66, .75, -.030, -.135, .105]; let h = home, pz = gr ? gr.p : long ? (k === 'smg' ? PZ.grip : PZ.cup) : PZ.support;
    if (q) { const off = q < .40 ? -.32 * smooth(q / .22) : -.32 * (1 - smooth((q - .45) / .22)), i = min(smooth(q / .12), smooth((1 - q) / .25)); const m = [...magAt]; m[10] += off; m[9] -= .05 * clamp(-off * 4); h = xfMix(home, m, i); pz = Hands.mix(pz, PZ.magazine, i); }
    const W = xfMul(M, h); hand(0, W, pz, viewElbow(0, W, cam, long ? .22 : .55));
  }
  if (P.bootT > 0) { const u = 1 - P.bootT / .42, e = sin(PI * clamp(u * 1.15)), T = cam.m, f = [.02, -.42 + e * .22, -.2 - e * .62], kn = [.06, -.42 + e * .08, .02 - e * .12]; GFX.limb(VIEW, xfPt(T, [.1, -.6, .3]), xfPt(T, kn), .1, .08, [.10, .11, .12], { m: MAT.CLOTH }); GFX.limb(VIEW, xfPt(T, kn), xfPt(T, f), .075, .055, [.10, .11, .12], { m: MAT.CLOTH }); GFX.put(VIEW, RBOX, xfMul(T, xf(f[0], f[1] + .04, f[2] - .03, 0, 1.25)), [.11, .12, .30], [.04, .04, .04], poly); }
  if (a > .6 && G.sight && k !== 'shotgun' && !G.zoom && P.reloadT <= 0) { const e = [cam.m[9], cam.m[10], cam.m[11]]; GFX.put(BLEND, BALL, xf(...V.add(e, V.norm([-cam.m[6], -cam.m[7], -cam.m[8]]), 1.2)), [.011, .011, .011], k === 'smg' ? [.3, 1, .35] : G.smart ? [.35, .85, 1] : [1, .12, .08], { m: MAT.SOFT, a: (a - .6) * 2.4, e: 9, add: 1 }); }
  if (Game.flashT > 0) { const s = rnd(.8, 1.2) * (k === 'shotgun' ? 1.6 : 1), o = { m: MAT.SOFT, a: .95, e: 9, add: 1 }, z = { pistol: -.16, smartp: -.18, smg: -.42, smartr: -.50, marksman: -.86, launcher: .42 }[k] || -.69, f = (z, r) => GFX.put(BLEND, BALL, xfMul(M, xf(0, .035, z)), [r * s, r * s, r * s * 1.5], [1, .66, .28], o); f(z, .07); f(z - .06, .05); f(z + .01, .16); } GFX.ghost = 0;
}
