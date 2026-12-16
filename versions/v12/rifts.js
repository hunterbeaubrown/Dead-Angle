'use strict';
/* rifts.js — doors between dreams. Several dreams lie side by side in one map (World.zones); a rift is a door that stands in two of
   them at once. Open, it shows the other side as if it were simply there, and people, bullets and everything thrown go through.
   Each end has its own frame of reference: +z points out of the door, towards whoever is looking at it. */
const Rifts = {
  ends: [], list: [],
  // ---------- maps ----------
  // Put smaller dreams into the spare corner of a larger grid
  join(L, pockets) {
    if (!pockets || !pockets.length) return L; const n = L.n, m = max(...pockets.map(p => p.n)), zones = [{ I: 0, J: 0, n, L }], at = [];
    for (let J = 0; J + m <= n + m; J += m) at.push([n, J]); for (let I = 0; I + m <= n; I += m) at.push([I, n]); pockets.forEach((p, i) => zones.push({ I: at[i][0], J: at[i][1], n: p.n, L: p })); return { ...L, n: n + m, zones };
  },
  pocket(k) {
    if (k === 'hotel' || k === 'office') return { ...floors(k === 'hotel' ? ['hotel', 'library', 'hotel', 'hotel'] : ['office', 'office', 'lab', 'office'], { n: 2 }), kind: k };
    if (k === 'city' || k === 'flats') { const s = pick([[2, 1], [1, 2], [1, 0], [0, 1]]), is = (I, J, q) => I === q[0] && J === q[1]; return { n: 3, kind: k, field: 1, theme: 'city', sky: SKIES[k === 'flats' ? 'limbo' : 'city'], fog: k === 'flats' ? FOG.dusk : FOG.city, ground: GROUND.city, hills: .001, at: (I, J) => is(I, J, s) ? pick(['house', 'ruin']) : is(I, J, [1, 1]) ? 'plaza' : 'wild', flat: () => true, far: 300, shadow: 70 }; }
    const f = { desert: ['ruin', 'camp'], snow: ['house', 'ruin'], garden: ['ruin', 'grove'] }[k], mid = pick(f), side = pick([[2, 1], [1, 2], [1, 0], [0, 1]]), is = (I, J, q) => I === q[0] && J === q[1]; return { n: 3, kind: k, field: 1, theme: k, sky: SKIES[k], fog: FOG[k], ground: GROUND[k], hills: k === 'desert' ? 7 : 4, at: (I, J) => is(I, J, side) ? mid : 'wild', flat: (I, J) => is(I, J, [1, 1]) || is(I, J, side), far: 340, shadow: 80 };
  },
  // ---------- placing ----------
  cells(z) { return [...World.cells.values()].filter(c => c.zone === z); },
  // A bare stretch of wall, as wide and as high as a door, with room in front of it
  wall(c) {
    const W = World; for (let t = 0; t < 500; t++) {
      const x = c.x + rnd(1.5, 22.5), z = c.z + rnd(1.5, 22.5), d = pick([[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]), k = W.ci(x, z, .2); if (W.walk[k] || W.cy(k) > .1 || W.roof({ p: [x, 0, z], r: .3, h: 1.75 }, 2.45)) continue; const h = W.ray([x, 1.2, z], d, 5, { glass: 1 }); if (!h || !(h.s.pn || h.s.wall) || h.s.glass) continue;
      const w = [x + d[0] * h.t, 0, z + d[2] * h.t], s = [-d[2], 0, d[0]], a = d[0] ? w[2] - c.z : w[0] - c.x, e = d[0] ? w[0] - c.x : w[2] - c.z; if ((e < .6 || e > 23.4) && SLOTS.some(q => abs(a - q) < 2.1) || a < 1.3 || a > 22.7) continue; let ok = 1;
      for (const u of [-.95, -.5, 0, .5, .95]) for (const y of [.25, 1.2, 2.3]) if (ok) { const q = W.ray([w[0] - d[0] + s[0] * u, y, w[2] - d[2] + s[2] * u], d, 1.2, { glass: 1 }); if (!q || abs(q.t - 1) > .04 || q.s.prop || q.s.glass || q.s.door) ok = 0; }
      for (let v = .8; v < (t < 350 ? 3.5 : 2.7) && ok; v += .45) for (const u of [-.7, 0, .7]) if (W.walk[W.ci(w[0] - d[0] * v + s[0] * u, w[2] - d[2] * v + s[2] * u, .2)]) ok = 0;
      if (ok) return { p: [w[0] - d[0] * .5, 0, w[2] - d[2] * .5], yaw: atan2(-d[0], -d[2]), c, wall: 1 };
    } return null;
  },
  open(c, far) { // a level, empty spot in open country, facing the middle of it
    const W = World; let best = null; for (let t = 0; t < 400; t++) { const a = rnd(2 * PI), r = rnd(6, far ? 11 : 10), x = c.x + 12 + cos(a) * r, z = c.z + 12 + sin(a) * r, y = W.floor(x, z); let bad = 0, k = 0; for (let i = -3; i < 4 && k < 99; i++) for (let j = -3; j < 4; j++) { const n = W.ci(x + i * .5, z + j * .5, y + .2), dy = abs(W.cy(n) - y); if (W.walk[n]) { k = 99; break; } if (abs(i) < 3 && abs(j) < 3) bad = max(bad, dy); } if (k > 98 || bad > .4) continue; let f = null, fl = 0; for (const q of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { let l = 0; while (l < 6 && !W.walk[W.ci(x + q[0] * l, z + q[1] * l, y + .2)] && W.los([x, y + 1.2, z], [x + q[0] * l, W.floor(x + q[0] * l, z + q[1] * l) + 1.2, z + q[1] * l])) l += .5; l += .5 * Math.sign(q[0] * (c.x + 12 - x) + q[1] * (c.z + 12 - z)); if (l > fl) { fl = l; f = q; } } if (fl < 3.6) continue; // room to walk up to it
      const s = bad * 4 + rnd(.3) - min(fl, 5) * .1; if (!best || s < best.s) best = { s, p: [x, y - bad * .5, z], yaw: atan2(f[0], f[1]), c }; } return best;
  },
  spot(z, avoid) {
    const L = z.L, ok = c => !avoid.some(q => hypot(q[0] - c.x - 12, q[2] - c.z - 12) < (L.n > 3 ? 14 : 1)); let cs = shuffle(this.cells(z)); if (z.id === 0) cs = [...cs.filter(c => ok(c) && c !== World.home0), ...cs.filter(c => !ok(c))];
    if (L.field && z.id) cs = cs.filter(c => c.I === z.I + 1 && c.J === z.J + 1); if (L.field) { cs = cs.filter(c => (z.id || !c.wild && !c.rim && c.field) && L.flat(c.I - z.I, c.J - z.J) && !['tower', 'pad', 'maze'].includes(c.type)); for (const c of cs) { const s = this.open(c, z.id); if (s) return s; } return null; } cs = cs.filter(c => !['vault', 'void', 'courtyard', 'loft'].includes(c.type)).sort((a, b) => ['office', 'hotel', 'library', 'lab'].includes(b.type) - ['office', 'hotel', 'library', 'lab'].includes(a.type)).concat(cs); for (const c of cs) { const s = this.wall(c); if (s) return s; } return null;
  },
  end(z, s) { const M = xf(...s.p, s.yaw); return { z, c: s.c, p: s.p, yaw: s.yaw, M, X: M.slice(0, 3), Z: M.slice(6, 9), wall: s.wall }; },
  build(S, L) {
    this.ends = []; this.list = []; this.told = {}; this.near0 = 0; if (!World.zones || L.own) return; World.beyond = P => { const E = this.facing(P); return E && { zone: E.f.z, cell: E.f.c }; }; World.home0 = L.home; const Z = World.zones.filter(z => !z.L.deep && !z.L.onward), used = [center(L.home), ...(S.door ? [S.door.p] : [])];
    const chain = Z.map((z, i) => [z, Z[i + 1]]).filter(q => q[1]); if (Z.length > 2) chain.push([Z[Z.length - 1], Z[0]]);
    for (const [a, b] of chain) { const s = this.spot(a, used), t = s && this.spot(b, used); if (!t) continue; used.push(center(s.c), t.p); this.hang(this.end(a, s), this.end(b, t)); }
    for (let n = L.field ? 3 : 2; n > 0; n--) { const s = this.spot(Z[0], used), t = s && this.spot(Z[0], [...used, center(s.c)]); if (!t || V.dist(s.p, t.p) < 30) continue; used.push(center(s.c), center(t.c)); this.hang(this.end(Z[0], s), this.end(Z[0], t)); } // doors that lead somewhere else in the same place
    for (const z of Z.slice(1)) this.furnish(S, z);
  },
  hang(A, B) {
    A.f = B; B.f = A; const r = { a: A, b: B, k: 0, want: 0 }, I = this; this.list.push(r); for (const E of [A, B]) {
      E.r = r; this.ends.push(E); const box = (x0, x1, y0, y1, z0, z1, o) => { const a = xfPt(E.M, [x0, y0, z0]), b = xfPt(E.M, [x1, y1, z1]); return { x0: min(a[0], b[0]), x1: max(a[0], b[0]), y0: a[1], y1: b[1], z0: min(a[2], b[2]), z1: max(a[2], b[2]), rift: 1, ...o }; }, d = E.wall ? -.5 : -.15, e = E.wall ? 0 : .15;
      E.leaf = box(-.65, .65, 0, 2.2, -.06, .02); const rig = { x: E.p[0], z: E.p[2], p: E.p, any: 0, reach: 2.2, solids: [box(-.86, -.65, -.4, 2.42, d, e), box(.65, .86, -.4, 2.42, d, e), box(-.86, .86, 2.2, 2.42, d, e), E.leaf], tip: () => `<kbd>E</kbd> ${r.want ? 'Close' : 'Open'} the door`, use: () => I.swing(r, !r.want), draw: () => I.draw(E) }; E.rig = World.addRig(rig, E.c);
    } return r;
  },
  swing(r, on) { r.want = on ? 1 : 0; Snd.play(on ? 'groan' : 'doorShut', Player.p, on ? .7 : 1); if (on) Snd.play('door', null, 1); for (const E of [r.a, r.b]) { const s = E.leaf; if (on) { s.y0 -= 200; s.y1 -= 200; } else if (s.y1 < -50) { s.y0 += 200; s.y1 += 200; } } World.dirty = true; this.link(); if (on) Game.noise(Player.p, 7); },
  link() { const g = World.gates = new Map(), node = E => { const p = xfPt(E.M, [0, .2, .55]); return World.ci(...[p[0], p[2], p[1]]); }; for (const r of this.list) if (r.want) { const a = node(r.a), b = node(r.b); g.set(a, { k: b, end: r.a }); g.set(b, { k: a, end: r.b }); } if (!g.size) World.gates = null; },
  // ---------- going through ----------
  loc(E, p) { const q = V.sub(p, E.p); return [V.dot(q, E.X), q[1], V.dot(q, E.Z)]; },
  map(E, p) { const l = this.loc(E, p); return xfPt(E.f.M, [-l[0], l[1], -l[2]]); },
  dir(E, d) { const x = -V.dot(d, E.X), z = -V.dot(d, E.Z), F = E.f; return [F.X[0] * x + F.Z[0] * z, d[1], F.X[2] * x + F.Z[2] * z]; },
  turn: E => E.f.yaw + PI - E.yaw,
  // Where a straight line enters an open door
  meet(p, d, len) { let b = null; for (const E of this.ends) { if (E.r.k < .5) continue; const l = this.loc(E, p); if (l[2] <= 0 || l[2] > len) continue; const v = V.dot(d, E.Z); if (v >= 0) continue; const t = -l[2] / v; if (t > len || b && t > b.t) continue; const x = l[0] + V.dot(d, E.X) * t, y = l[1] + d[1] * t; if (abs(x) < .65 && y > -.05 && y < 2.2) b = { t, E }; } return b; },
  through(o) { // has this thing moved through a door since the last time?
    const a = o.rp, p = o.p; o.rp = [...p]; if (!a) return null; const d = V.sub(p, a), l = V.len(d); if (l < 1e-6 || l > 4) return null; const m = this.meet(V.add(a, [0, .05, 0]), V.mul(d, 1 / l), l); if (!m) return null; o.p = this.map(m.E, p); o.rp = [...o.p]; return m.E;
  },
  hop(E, e) { // somebody walks through
    e.p = this.map(E, e.p); e.v = this.dir(E, e.v); const a = this.turn(E); e.yaw += a; if (e.aimYaw !== undefined) e.aimYaw += a; e.rp = [...e.p];
  },
  // The open door the player could see through right now
  facing(P) { if (!this.ends.length) return null; let b = null, bd = 60; const eye = P.eye ? P.eye() : P.p, z = World.zone; for (const E of this.ends) { if (E.z !== z || E.r.k < .02) continue; const l = this.loc(E, eye), d = V.len(l); if (l[2] < -.13 || d > bd || (!z.L.field && d > 6 && E.c !== World.cell && !World.los(eye, V.add(E.p, [E.Z[0] * .3, 1.4, E.Z[2] * .3])))) continue; b = E; bd = d; } return b; },
  cam: (E, m) => [...Rifts.dir(E, m.slice(0, 3)), ...Rifts.dir(E, m.slice(3, 6)), ...Rifts.dir(E, m.slice(6, 9)), ...Rifts.map(E, m.slice(9, 12))],
  cut: E => { const F = E.f, n = F.Z; return [n[0], n[1], n[2], -V.dot(n, F.p)]; },
  quad: E => [[-.66, 0], [.66, 0], [.66, 2.21], [-.66, 2.21]].map(([x, y]) => xfPt(E.M, [x, y, -.14])),
  // ---------- every frame, right after the player has moved ----------
  update(P, dt) {
    if (!this.ends.length) return; for (const r of this.list) { r.k = damp(r.k, r.want, r.want ? 4 : 9, dt); if (abs(r.k - r.want) < .004) r.k = r.want; if (r.want && !r.keep && !(r.netT > Game.real) && min(V.dist(P.p, r.a.p), V.dist(P.p, r.b.p)) > 16 && !(Wander.co && Wander.rival && min(V.dist(Wander.rival.p, r.a.p), V.dist(Wander.rival.p, r.b.p)) < 16) && !Game.foes().some(e => V.dist(e.p, r.a.p) < 3 || V.dist(e.p, r.b.p) < 3)) this.swing(r, 0); }
    if (!P.veh && !P.dead) { const E = this.through(P); if (E) this.passed(E, P); } else P.rp = null;
    const go = (l, k) => { for (const o of l) { const E = this.through(o); if (!E) continue; o[k] = this.dir(E, o[k]); if (o.near) o.near.clear(); } }; go(Game.grenades, 'v'); go(Game.thrown, 'v'); go(Game.charges.filter(c => !c.stuck), 'v'); go(Game.rockets, 'd'); if (World.ver !== this.ver) { this.ver = World.ver; if (World.gates) this.link(); } Onward.tick(dt);
  },
  passed(E, P) {
    P.v = this.dir(E, P.v); P.yaw += this.turn(E); P.slip = [0, 0]; if (P.slideD) { const d = this.dir(E, [P.slideD[0], 0, P.slideD[1]]); P.slideD = [d[0], d[2]]; } const F = E.f, L = F.z.L, k = L.kind || 'main'; Game.fog = [...F.c.fog]; Snd.play('wraith', null, .35); Story.mood(L);
    for (const s of Game.squads) if (s.contact && s.time - s.lk.t < 3) { s.lk.p = [...P.p]; s.lk.v = [0, 0]; s.lk.t = s.time - .5; s.visAt = 0; s.visKey = ''; } // they saw you go
    this.told[k] = 1;
  },
  noise(p, r, loud) { for (const E of this.ends) if (E.r.k > .5) { const d = V.dist(p, E.p); if (d < r * .8) for (const s of Game.squads) s.hear(E.f.p, r - d, loud); } },
  // The way to somewhere in another dream: the next door that leads there
  route(q) {
    const Z = World.zones; if (!Z) return q; const t = World.zoneAt(q.p[0], q.p[2]), z = World.zone; if (!t || t === z) return q; if (z.L.deep || t.L.deep) return Depths.route(q, t); const seen = new Set([z]), todo = this.ends.filter(E => E.z === z).map(E => [E, E]); while (todo.length) { const [E, first] = todo.shift(), n = E.f.z; if (n === t) return { p: V.add(first.p, [0, 2.75, 0]), n: `${q.n}, through the door` }; if (seen.has(n)) continue; seen.add(n); for (const G of this.ends) if (G.z === n) todo.push([G, first]); } return q;
  },
  marks() { const P = Player; return Depths.marks().concat(this.ends.filter(E => E.z === World.zone && !this.told[E.f.z.L.kind || 'main'] && V.dist(E.p, P.p) < 45).slice(0, 1).map(E => ({ p: V.add(E.p, [0, 2.75, 0]), n: 'A door that should not be here' }))); },
  // ---------- what is over there ----------
  furnish(S, z) {
    const c = (z.L.field ? World.cellAt(z.x0 + 36, z.z0 + 36) : this.cells(z)[0]), k = z.L.kind, cs = this.cells(z).filter(q => !z.L.field || q === c || z.L.flat(q.I - z.I, q.J - z.J)), put = (kind, q, o) => { const a = Game.free(q, 200, 0); if (a) Game.putItem(kind, [a[0], a[2] + .05, a[1]], o || {}); }, who = { desert: 'pilot', snow: 'keeper', garden: 'gardener', hotel: 'porter', office: 'porter' }[k], d = this.ends.find(E => E.z === z);
    for (let t = 0; t < 60; t++) { const a = Game.free(c, 60, 0); if (!a) break; const p = [a[0], a[2], a[1]]; if (d && (V.dist(p, d.p) < 3.5 || V.dist(p, d.p) > 16) && t < 50) continue; const q = d ? d.p : center(c); z.who = Dream.npc(who, p, atan2(-(q[0] - p[0]), -(q[2] - p[2]))); break; }
    for (const q of cs) { put('med', q); if (rnd() < .6) put('c4', q, { n: 2 }); if (rnd() < .6) put('nade', q); } const g = pick(['shotgun', 'smg', ...blades.slice(1)]); put(g, c, BLADES[g] ? { ammo: 1, res: 0 } : { ammo: GUNS[g].mag, res: GUNS[g].mag * 2 }); if (cs.length > 1) { const q = cs.find(q => !d || q !== d.c) || cs[1]; Game.band(freeAt(q, 0), crew(S.lv), 6); }
  },
  draw(E) {
    const r = E.r, b = (l, m, x, y, z, sx, sy, sz, c, q) => GFX.put(l, m, xfMul(E.M, xf(x, y, z)), [sx, sy, sz], c, q), W = { m: MAT.WOOD }, f = [.30, .17, .09], f2 = [.22, .12, .06], dp = E.wall ? .5 : .3, zc = E.wall ? -.25 : 0;
    for (const s of [-1, 1]) { b(SOLID, BOX, s * .755, 1.0, zc, .21, 2.84, dp, f, W); b(SOLID, BOX, s * .755, 1.1, zc + dp / 2 + .012, .15, 2.2, .03, f2, W); } b(SOLID, BOX, 0, 2.31, zc, 1.72, .22, dp, f, W); b(SOLID, BOX, 0, 2.46, zc + (E.wall ? .06 : 0), 1.86, .09, dp + .12, f2, W); b(SOLID, BOX, 0, -.18, zc, 1.3, .375, dp, f2, W); if (!E.wall) for (const s of [-1, 1]) b(SOLID, BOX, s * .755, 1.1, -dp / 2 - .012, .15, 2.2, .03, f2, W);
    const leaf = (M, side) => { const p = (m, x, y, z, sx, sy, sz, c, q) => GFX.put(SOLID, m, xfMul(M, xf(x, y, z)), [sx, sy, sz], c, q); p(BOX, 0, 1.1, 0, 1.29, 2.19, .05, [.20, .30, .27], W); for (const [y, h] of [[.58, .8], [1.62, .9]]) for (const x of [-.3, .3]) for (const s of [-1, 1]) p(BOX, x, y, s * .027, .42, h, .012, [.15, .23, .21], W); for (const s of [-1, 1]) { p(BALL, .52 * side, 1.02, s * .075, .07, .07, .07, [.75, .58, .22], { m: MAT.METAL }); p(CYL, .52 * side, 1.02, s * .035, .03, .03, .06, [.6, .45, .2], { m: MAT.METAL }); } };
    if (r.k < .01) leaf(xfMul(E.M, xf(0, 0, -.03)), E === r.a ? 1 : -1); else {
      if (E === r.b) { const a = r.k * 1.8; leaf(xfMul(xfMul(E.M, xf(.64, 0, 0, a)), xf(-.645, 0, 0)), -1); } const on = this.live === E, w = E.f.z.L; GFX.put(NOCAST, BOX, xfMul(E.M, xf(0, 1.1, -.145)), [1.32, 2.21, .01], on ? [0, 0, 0] : V.mul(w.field ? w.sky.hor : [.5, .4, .26], .9), { m: MAT.RIFT, a: on ? 1 : 0 });
      const g = w.field ? V.mul(w.sky.sun2, 2.2 * r.k) : [1.8 * r.k, 1.4 * r.k, .9 * r.k]; glow(V.add(xfPt(E.M, [0, 1.5, .9]), [0, 0, 0]), g, 5.5);
    }
  },
};
/* ---------- Onward: the missions are joined by doors ----------
   Every mission also loads a small piece of the next mission's place, and of the last one's. When the work is done, a door opens near you
   onto the next place; walk through and you are there. At the start of a mission, the door you came through stands behind you, still open. */
const SEEN = { city: 'city', hotel: 'hotel', desert: 'desert', snow: 'snow', limbo: 'flats', kick: 'office', mail: 'desert', march: 'snow', plum: 'garden', night: 'office', giant: 'city' };
const Onward = {
  pockets(S, y) {
    this.r = null; this.back = null; this.waitT = 0; const i = S.mi, nx = MISSIONS[i + 1], pv = MISSIONS[i - 1], out = []; if (y.id === 'night' || y.stages) return out;
    if (nx && !y.last && !S.replay && nx.part === y.part) out.push({ ...Rifts.pocket(SEEN[nx.id]), onward: 'ahead', to: nx });
    if (pv && pv.id !== 'night' && pv.part === y.part && !S.replay && S.came) out.push({ ...Rifts.pocket(SEEN[pv.id]), onward: 'behind' });
    return out;
  },
  zone: k => (World.zones || []).find(z => z.L.onward === k),
  // somewhere near p for a door: on open ground outdoors, against a wall indoors
  near(p, used = []) {
    const c0 = World.cellAt(p[0], p[2]); if (!c0) return null; const z = c0.zone, cs = Rifts.cells(z).filter(c => !['vault', 'void', 'courtyard', 'loft', 'tower', 'pad', 'maze', 'mesa', 'wreck'].includes(c.type)).sort((a, b) => hypot(a.x - c0.x, a.z - c0.z) - hypot(b.x - c0.x, b.z - c0.z));
    for (const c of cs.slice(0, 6)) for (let t = 0; t < 3; t++) { const s = World.level.field && c.field ? Rifts.open(c) : Rifts.wall(c); if (s && !used.some(u => V.dist(u, s.p) < 6) && V.dist(s.p, p) > 2.5) return s; } return null;
  },
  into(z) { // the matching end, in the middle of the pocket
    const c = z.L.field ? World.cellAt(z.x0 + 36, z.z0 + 36) : null; if (c) return Rifts.open(c); for (const q of shuffle(Rifts.cells(z))) { const s = Rifts.wall(q); if (s) return s; } return null;
  },
  // at the start: the door you came through, open behind you
  arrive(S) {
    const z = this.zone('behind'); if (!z) return; const P = Player, s = this.near(V.add(P.p, dirOf(P.yaw), -2.5)), t = s && this.into(z); if (!t) return;
    const r = this.back = Rifts.hang(Rifts.end(World.zones[0], s), Rifts.end(z, t)); Rifts.swing(r, 1); r.k = 1; const q = ground(V.add(s.p, r.a.Z, 2.2)); if (!World.walk[World.ci(q[0], q[2], q[1] + .2)]) { P.p = q; P.rp = null; P.yaw = r.a.yaw + PI; }
  },
  // when the last step is done: a door opens onto the next place
  open(S) {
    const z = this.zone('ahead'); if (!z || this.r) return !!this.r; const P = Player, s = this.near(V.add(P.p, dirOf(P.yaw), 3), Rifts.ends.map(E => E.p)), t = s && this.into(z); if (!t) return false;
    const r = this.r = Rifts.hang(Rifts.end(World.zones[0], s), Rifts.end(z, t)); r.keep = 1e9; Rifts.swing(r, 1); const n = z.L.to, name = S.t(n.title);
    Game.msg('A door has opened', 3.5, `On the other side: ${name}`); Snd.play('dream', null, 1.2);
    S.steps.splice(S.si + 1, 0, { t: 'Go through the door', d: () => name, at: () => [{ p: V.add(r.a.p, [0, 2.7, 0]), n: 'Door' }], ok: () => false }); if (S.steps[S.si] && S.steps[S.si] !== S.steps[S.si + 1]) { S.si++; S.drawn = ''; }
    return true;
  },
  tick(dt) { // walked through: the next mission loads around you
    if (!this.r || !Game.story || Story.going) return; const z = this.zone('ahead'); if (World.zone !== z) { this.waitT = 0; return; } if ((this.waitT += dt) > .9) { Story.came = 1; Game.fade(1, '', ''); this.r = null; Story.deeper(1); }
  },
};
