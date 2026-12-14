'use strict';
/* bodies.js — rigid bodies: slabs of broken building, and any furniture that gets thrown about.
   A body is a set of boxes with a mass, an inertia and sample points on its surface. Points that end up inside the
   floor or a solid push back with an impulse plus friction. Hard landings crack a slab along Voronoi cells into
   smaller bodies; what comes to rest turns into ordinary solids, so rubble piles up, blocks bullets and can be climbed. */

const Phys = (() => {
  const B = [], DENS = { drywall: .35, wood: .45, brick: .9, concrete: 1, steel: .9, ash: .6 }, CRACK = { drywall: 2.6, wood: 5, brick: 3.6, concrete: 4.4, steel: 14, ash: 3 }, G = 13, I9 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const out = (R, v) => [R[0] * v[0] + R[3] * v[1] + R[6] * v[2], R[1] * v[0] + R[4] * v[1] + R[7] * v[2], R[2] * v[0] + R[5] * v[1] + R[8] * v[2]], into = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
  function spin(R, w, h) {
    const l = V.len(w), a = l * h; if (a < 1e-6) return R; const k = V.mul(w, 1 / l), s = sin(a), c = cos(a), rot = v => { const x = V.cross(k, v), d = V.dot(k, v) * (1 - c); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; };
    const X = V.norm(rot([R[0], R[1], R[2]])), Y0 = rot([R[3], R[4], R[5]]), Z = V.norm(V.cross(X, Y0)), Y = V.cross(Z, X); return [...X, ...Y, ...Z];
  }
  function finish(b) { // mass properties and contact points from the boxes
    let m = 0, ix = 0, iy = 0, iz = 0, rad = 0; const pts = [];
    for (const q of b.bx) {
      const [x, y, z] = q.s, [a, e, f] = q.o; m += q.m; ix += q.m * ((y * y + z * z) / 12 + e * e + f * f); iy += q.m * ((x * x + z * z) / 12 + a * a + f * f); iz += q.m * ((x * x + y * y) / 12 + a * a + e * e);
      const st = max(.6, x / 4, y / 4, z / 4), n = q.s.map(l => max(1, Math.ceil(l / st - .2))); for (let i = 0; i <= n[0]; i++) for (let j = 0; j <= n[1]; j++) for (let k = 0; k <= n[2]; k++) if (i % n[0] === 0 || j % n[1] === 0 || k % n[2] === 0) pts.push([a + (i / n[0] - .5) * x, e + (j / n[1] - .5) * y, f + (k / n[2] - .5) * z]);
    }
    while (pts.length > 56) pts.splice(floor(rnd(pts.length)), 1); for (const p of pts) rad = max(rad, V.len(p)); m = max(m, .004);
    Object.assign(b, { m, inv: [1 / max(ix, m * .004), 1 / max(iy, m * .004), 1 / max(iz, m * .004)], pts, rad, t: 0, still: 0, asleep: 0, solids: [], hurtAt: 0 }); B.push(b); return b;
  }
  // group: Map(panel -> Set(block index)); base: the body it broke off, if any
  function fromGroup(group, base) {
    const bx = []; let m = 0, c = [0, 0, 0], n = 0, stuff = 'concrete';
    for (const [p, set] of group) { n += set.size; stuff = p.stuff; for (const r of World.merge(p, i => set.has(i) ? 1 : 0)) { const s = [r[3] - r[0], r[4] - r[1], r[5] - r[2]], q = [(r[0] + r[3]) / 2, (r[1] + r[4]) / 2, (r[2] + r[5]) / 2], k = s[0] * s[1] * s[2] * (DENS[p.stuff] || 1); bx.push({ c: q, s, p, m: k }); c = V.add(c, q, k); m += k; } }
    if (!m) return null; c = V.mul(c, 1 / m); for (const q of bx) q.o = V.sub(q.c, c); const R = base ? base.R : I9, d = base ? out(R, V.sub(c, base.c0)) : null;
    const b = finish({ group, n, c0: c, stuff, R: [...R], p: base ? V.add(base.p, d) : c, v: base ? V.add(base.v, V.cross(base.w, d)) : [rnd(-.15, .15), 0, rnd(-.15, .15)], w: base ? [...base.w] : [rnd(-.25, .25), rnd(-.1, .1), rnd(-.25, .25)], bx, hp: 4 + n * (STUFF[stuff].hp || 5) * .5 });
    // a few ragged lumps along the broken outline
    b.rag = []; for (const q of bx) for (let i = 0; i < min(5, 1 + n / 6); i++) { const s = q.s, e = floor(rnd(3)), u = [rnd(-.5, .5) * s[0], rnd(-.5, .5) * s[1], rnd(-.5, .5) * s[2]]; if (s[e] < .45) continue; u[e] = (rnd() < .5 ? -.5 : .5) * s[e]; const t = min(...s) * .95; b.rag.push({ M: xf(...V.add(q.o, u), rnd(6), rnd(6)), s: [t * rnd(.8, 1.3), t * rnd(.7, 1.1), t * rnd(.8, 1.3)], p: q.p, k: rnd(.75, 1.1) }); }
    return b;
  }
  function voronoi(group, at, k) { // carve a set of blocks into k pieces around random seeds
    const all = []; for (const [p, set] of group) for (const i of set) { const b = World.box(p, i); all.push([p, i, [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2]]); } if (all.length < 2) return null;
    const seeds = [at ? all.reduce((a, b) => V.dist(a[2], at) < V.dist(b[2], at) ? a : b) : pick(all)]; for (let t = 0; seeds.length < min(k, all.length) && t < 30; t++) { const q = pick(all); if (!seeds.includes(q)) seeds.push(q); }
    const parts = seeds.map(() => new Map()); for (const [p, i, c] of all) { let b = 0, bd = 1e9; seeds.forEach((s, j) => { const d = V.dist(s[2], c) + rnd(.35); if (d < bd) { bd = d; b = j; } }); const g = parts[b]; g.has(p) ? g.get(p).add(i) : g.set(p, new Set([i])); } return parts.filter(g => g.size);
  }
  function collapse(group) { // blocks that lost their support start to fall, already cracked if there are many
    let n = 0; for (const s of group.values()) n += s.size; const parts = n > 26 ? voronoi(group, null, clamp(Math.ceil(n / 20), 2, 14)) : [group]; let m = 0, c = [0, 0, 0]; for (const g of parts) { const b = fromGroup(g); if (b) { m += b.m; c = V.add(c, b.p, b.m); } } if (m) Fx.groan(V.mul(c, 1 / m), m);
  }
  const drop = b => { const i = B.indexOf(b); if (i >= 0) B.splice(i, 1); unsolid(b); b.gone = 1; };
  function unsolid(b) { if (!b.solids.length) return; for (const s of b.solids) s.gone = 1; World.solids = World.solids.filter(s => !s.gone); b.solids = []; World.dirty = true; }
  function wake(b) { b.asleep = 0; b.still = 0; b.t = min(b.t, 4); unsolid(b); }
  function wakeNear(p, r) { for (const b of B) if (b.asleep && V.dist(b.p, p) < r + b.rad) wake(b); }
  function crumble(b, push = [0, 0, 0]) { // too small to crack any further
    for (const q of b.bx) { const c = V.add(b.p, out(b.R, q.o)), k = clamp(Math.round(q.s[0] * q.s[1] * q.s[2] * 70), 3, 12); for (let i = 0; i < k; i++) { const s = rnd(.07, .2); World.chunk(V.add(c, out(b.R, [rnd(-.5, .5) * q.s[0], rnd(-.5, .5) * q.s[1], rnd(-.5, .5) * q.s[2]])), V.add(V.add(b.v, push), [rnd(-1, 1), rnd(0, 1.6), rnd(-1, 1)]), [s * rnd(.8, 1.6), s, s * rnd(.8, 1.4)], q.p.S.raw); } } drop(b);
  }
  function crack(b, at, push) {
    if (b.prop) return false; const parts = b.n > 1 ? voronoi(b.group, V.add(b.c0, into(b.R, V.sub(at, b.p))), clamp(Math.ceil(b.n / 7), 2, 5)) : null; if (!parts || parts.length < 2) return false;
    drop(b); for (const g of parts) { const q = fromGroup(g, b); if (!q) continue; const d = V.norm(V.add(V.sub(q.p, at), [0, .3, 0])); q.v = V.add(q.v, d, rnd(.2, 1)); if (push) q.v = V.add(q.v, push, rnd(.4, 1)); q.w = V.add(q.w, [rnd(-1.2, 1.2), rnd(-.8, .8), rnd(-1.2, 1.2)]); }
    for (let i = 0; i < min(9, b.n); i++) { const s = rnd(.06, .17); World.chunk(V.add(at, [rnd(-.5, .5), rnd(0, .4), rnd(-.5, .5)]), [rnd(-2, 2), rnd(.5, 2.6), rnd(-2, 2)], [s * 1.4, s, s], STUFF[b.stuff].raw); } return true;
  }
  const Iw = (b, a) => { const q = into(b.R, a); return out(b.R, [q[0] * b.inv[0], q[1] * b.inv[1], q[2] * b.inv[2]]); };
  function impulse(b, at, J) { wake(b); b.v = V.add(b.v, J, 1 / b.m); const w = Iw(b, V.cross(V.sub(at, b.p), J)), l = V.len(w); b.w = V.add(b.w, w, l > 9 ? 9 / l : 1); }

  function step(b, h, near) {
    b.v[1] -= G * h; b.p = V.add(b.p, b.v, h); b.R = spin(b.R, b.w, h); const C = [], reach = b.rad;
    for (const o of b.pts) {
      const r = out(b.R, o), x = b.p[0] + r[0], y = b.p[1] + r[1], z = b.p[2] + r[2], fl = y < .4 || World.hm ? World.floor(x, z) : -9; if (y < fl) { C.push({ r, n: [0, 1, 0], d: fl - y, j: 0 }); continue; }
      for (const s of near) {
        if (s.gone || x <= s.x0 || x >= s.x1 || z <= s.z0 || z >= s.z1 || y <= s.y0 || y >= s.y1) continue; if (s.glass) { Game.smash(s, b.v); continue; }
        const f = [x - s.x0, s.x1 - x, z - s.z0, s.z1 - z, (s.y1 - y) * .7, y - s.y0 + .15]; let k = 0; for (let i = 1; i < 6; i++) if (f[i] < f[k]) k = i; C.push({ r, n: [[-1, 0, 0], [1, 0, 0], [0, 0, -1], [0, 0, 1], [0, 1, 0], [0, -1, 0]][k], d: min(f[k], .25), j: 0, s }); break;
      }
    }
    let hit = 0, at = null, hs = null; if (C.length) {
      for (const c of C) { const vn = V.dot(V.add(b.v, V.cross(b.w, c.r)), c.n); c.e = vn < -2 ? -vn * .12 : 0; if (-vn > hit) { hit = -vn; at = V.add(b.p, c.r); hs = c.s; } const a = V.cross(c.r, c.n); c.K = 1 / b.m + V.dot(V.cross(Iw(b, a), c.r), c.n); }
      for (let it = 0; it < 5; it++) for (const c of C) {
        let u = V.add(b.v, V.cross(b.w, c.r)); const vn = V.dot(u, c.n), j = max(-c.j, (c.e - vn) / c.K); c.j += j; b.v = V.add(b.v, c.n, j / b.m); b.w = V.add(b.w, Iw(b, V.cross(c.r, c.n)), j);
        u = V.add(b.v, V.cross(b.w, c.r)); const t = V.add(u, c.n, -V.dot(u, c.n)), l = V.len(t); if (l < 1e-4) continue; const T = V.mul(t, -1 / l), jt = min(.62 * c.j, l / c.K); b.v = V.add(b.v, T, jt / b.m); b.w = V.add(b.w, Iw(b, V.cross(c.r, T)), jt);
      }
      const dp = [0, 0, 0]; for (const c of C) for (let i = 0; i < 3; i++) { const q = c.n[i] * max(0, c.d - .008); if (abs(q) > abs(dp[i])) dp[i] = q; } b.p = V.add(b.p, dp, .45);
    }
    const k = exp(-(C.length ? 2.2 : .15) * h); b.w = V.mul(b.w, k); b.v = V.mul(b.v, exp(-(C.length ? .8 : .05) * h)); const wl = V.len(b.w); if (wl > 14) b.w = V.mul(b.w, 14 / wl); const vl = V.len(b.v); if (vl > 22) b.v = V.mul(b.v, 22 / vl);
    const e = V.dot(b.v, b.v) + V.dot(b.w, b.w) * .12; b.still = C.length && e < .09 ? b.still + h : 0; return hit > 1.2 ? { v: hit, at, s: hs } : null;
  }
  function crush(b) { // people in the way
    const sp = V.len(b.v); if (sp < 2.4 || Game.time < b.hurtAt) return; for (const a of Game.actors()) {
      if (a.dead || abs(a.p[0] - b.p[0]) > b.rad + .6 || abs(a.p[2] - b.p[2]) > b.rad + .6) continue; for (const y of [.4, 1, a.mech ? 2.3 : 1.6]) { if (a === Player && y > a.h) continue; const l = into(b.R, V.sub([a.p[0], a.p[1] + y, a.p[2]], b.p)); if (!b.bx.some(q => abs(l[0] - q.o[0]) < q.s[0] / 2 + .24 && abs(l[1] - q.o[1]) < q.s[1] / 2 + .2 && abs(l[2] - q.o[2]) < q.s[2] / 2 + .24)) continue; const dmg = min(220, sp * sp * b.m * 11); b.hurtAt = Game.time + .4; if (dmg < 3) break; if (a === Player) Game.hurtPlayer(min(70, dmg * .5), b.p); else { a.hurt(dmg, V.norm(b.v), 'body', min(6, sp * .7)); Snd.play('flesh', a.p, 1.2); } break; }
    }
  }
  function rest(b) { // settle down: become ground, cover and obstacle for everybody else
    if (b.m < .012 && !b.prop) { b.asleep = 1; return; } const S = [], act = Game.actors();
    for (const q of [...b.bx].sort((x, y) => y.m - x.m).slice(0, 8)) {
      const c = V.add(b.p, out(b.R, q.o)), R = b.R, e = [0, 1, 2].map(i => (abs(R[i]) * q.s[0] + abs(R[3 + i]) * q.s[1] + abs(R[6 + i]) * q.s[2]) / 2), vol = e[0] * e[1] * e[2] * 8 / (q.s[0] * q.s[1] * q.s[2]), k = vol > 1.5 ? .78 : .98;
      const s = { x0: c[0] - e[0] * k, x1: c[0] + e[0] * k, y0: max(0, c[1] - e[1]), y1: c[1] + e[1] * (vol > 1.5 ? .8 : 1), z0: c[2] - e[2] * k, z1: c[2] + e[2] * k, body: b }; if (s.y1 < .12) continue; if (b.prop) s.prop = b.prop; if (act.some(a => !a.dead && a.p[0] > s.x0 - .3 && a.p[0] < s.x1 + .3 && a.p[2] > s.z0 - .3 && a.p[2] < s.z1 + .3 && a.p[1] < s.y1 - .3 && a.p[1] + 1.7 > s.y0)) { b.still = -.4; return; } S.push(s);
    }
    b.asleep = 1; b.v = [0, 0, 0]; b.w = [0, 0, 0]; b.solids = S; for (const s of S) World.solids.push(s); if (S.length) World.dirty = true;
    if (b.prop) { const p = b.prop; p.x = b.p[0]; p.z = b.p[2]; p.cell = World.cellAt(p.x, p.z) || p.cell; if (S[0]) p.box = S[0]; }
  }
  function update(dt) {
    if (dt <= 0) return; const n = dt > .011 ? 2 : 1, h = dt / n;
    for (const b of [...B]) {
      if (b.asleep || b.gone) continue; const near = World.near(b.p[0], b.p[2], b.rad + .4); b.t += dt; let imp = null; for (let i = 0; i < n; i++) { const r = step(b, h, near); if (r && (!imp || r.v > imp.v)) imp = r; } crush(b);
      if (!isFinite(b.p[0] + b.p[1] + b.p[2]) || b.p[1] < -3 || !World.cellAt(b.p[0], b.p[2])) { if (b.prop) World.breakProp(b.prop); else drop(b); continue; }
      if (imp && imp.v > 2 && Game.time > (b.snd || 0)) { b.snd = Game.time + .16; Game.slam(b, imp.at, imp.v); }
      if (imp && imp.s && imp.v > 3.2) { const s = imp.s, e = min(60, imp.v * imp.v * b.m * 3.2); if (s.pn) World.hitBlock(s, imp.at, [0, 0, 0], e, V.norm(b.v)); else if (s.body && s.body !== b && !s.body.gone) { if (s.prop) World.hurtProp(s.prop, e * .8, V.norm(b.v), 2); else hurt(s.body, imp.at, e * .5, [0, 0, 0]); } else if (s.prop) World.hurtProp(s.prop, e * .8, V.norm(b.v), 2); }
      if (imp && !b.gone) { if (b.prop) { if (imp.v > 5) World.hurtProp(b.prop, (imp.v - 4) * 5, V.norm(b.v), 2); } else if (imp.v > CRACK[b.stuff] * rnd(.85, 1.2)) { if (!crack(b, imp.at) && imp.v > CRACK[b.stuff] * 1.7 && b.stuff !== 'steel') crumble(b); } }
      if (!b.gone && (b.still > .3 || b.t > 11)) rest(b);
    }
    if (B.length > 150) { const b = B.find(b => b.asleep && !b.prop && b.m < .08) || B.find(b => b.asleep && !b.prop); if (b) drop(b); }
  }
  function hurt(b, at, dmg, dir, push = 0) { if (b.gone) return; b.hp -= dmg; if (b.hp <= 0) { if (!crack(b, at, V.mul(dir, 2))) crumble(b, V.mul(dir, 2)); Fx.crumble(at, STUFF[b.stuff].raw); } else if (push) impulse(b, at, V.mul(dir, push)); }
  function blast(p, r, power, push) {
    for (const b of [...B]) {
      if (b.gone) continue; const d = V.sub(b.p, p), l = max(0, V.len(d) - b.rad * .5); if (l > r) { if (l < r + 2.5 && b.asleep) wake(b); continue; } const k = 1 - l / r, dir = V.norm(V.add(d, [0, .5 + .2 * b.rad, 0])); impulse(b, V.add(b.p, [rnd(-.4, .4) * b.rad, rnd(-.4, .1) * b.rad, rnd(-.4, .4) * b.rad]), V.mul(dir, min(b.m * 11, push * .42 * k * sqrt(b.m))));
      if (!b.prop) hurt(b, V.add(b.p, dir, -b.rad * .4), power * k * 1.2, dir);
    }
  }
  function fromProp(p, at, J) { // furniture leaves the floor plan and becomes a thing that can fly
    if (p.gone) return null; if (p.body) { impulse(p.body, at, J); return p.body; } const b0 = p.box, K = KIND[p.k], w = b0.x1 - b0.x0, d = b0.z1 - b0.z0, m = clamp(p.w * p.h * p.d * (K.dens || (K.metal ? .22 : .16)), .02, 1.6), M = World.propXf(p); p.box.gone = 1; World.solids = World.solids.filter(s => !s.gone); World.dirty = true; p.cell.redraw = 1;
    for (const l of World.loose) if (l.on === p) { l.on = null; l.v = [rnd(-2, 2), rnd(1, 4), rnd(-2, 2)]; l.w = [rnd(-8, 8), rnd(-8, 8), rnd(-8, 8)]; }
    const b = finish({ prop: p, R: M.slice(0, 9), p: xfPt(M, [0, p.h / 2, 0]), v: [0, 0, 0], w: [0, 0, 0], stuff: 'wood', n: 1, bx: [{ o: [0, 0, 0], s: [p.w, p.h, p.d], m }], hp: 1e9 }); p.body = b; p.state = 2; impulse(b, at, J); return b;
  }
  const propM = b => [...b.R, ...V.add(b.p, out(b.R, [0, -b.prop.h / 2, 0]))];
  function draw(vis) {
    for (const b of B) {
      if (b.prop || !vis(b.p[0], b.p[2])) continue; const M = [...b.R, ...b.p], one = b.n === 1; for (const q of b.bx) { const raw = q.p.S.raw, st = q.p.style || { mat: MAT.CONC, col: raw }, steel = q.p.stuff === 'steel'; GFX.put(SOLID, one && !steel ? SHARD : BOX, xfMul(M, [...I9, ...q.o]), one && !steel ? V.mul(q.s, 1.12) : q.s, V.mix(st.col, raw, steel ? .1 : .4), { m: steel ? MAT.METAL : MAT.CHUNK }); }
      if (!one && b.stuff !== 'steel') for (const g of b.rag) GFX.put(SOLID, SHARD, xfMul(M, g.M), g.s, V.mul(g.p.S.raw, g.k), { m: MAT.CHUNK });
    }
  }
  const clear = c => { for (const b of [...B]) if (!c || World.within(c, b.p[0], b.p[2]) || (b.prop && b.prop.cell === c)) { drop(b); if (b.prop) b.prop.gone = 1; } };
  return { B, collapse, update, draw, blast, hurt, impulse, fromProp, propM, clear, drop, wakeNear, get busy() { return B.filter(b => !b.asleep).length; } };
})();
