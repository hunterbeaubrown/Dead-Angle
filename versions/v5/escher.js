'use strict';
/* escher.js — a place where gravity is a matter of opinion. Whatever you touch becomes the floor: walk into a wall and it turns
   into the ground, walk off an edge and you go round it, and in the air the nearest surface pulls.
   Stick moves any body that has p (its feet), B (its own axes: right, up, back, in world terms) and v (speed along those axes). */
const Stick = (() => {
  const K = [['x0', 'x1'], ['y0', 'y1'], ['z0', 'z1']], ID = [1, 0, 0, 0, 1, 0, 0, 0, 1], m12 = m => [...m, 0, 0, 0], mul = (a, b) => xfMul(m12(a), m12(b)).slice(0, 9), T = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
  const w = (B, v) => [0, 1, 2].map(i => B[i] * v[0] + B[3 + i] * v[1] + B[6 + i] * v[2]), l = (B, v) => [V.dot(v, B.slice(0, 3)), V.dot(v, B.slice(3, 6)), V.dot(v, B.slice(6, 9))];
  const rot = (u, a) => { const c = cos(a), s = sin(a), t = 1 - c, [x, y, z] = u; return [t * x * x + c, t * x * y + s * z, t * x * z - s * y, t * x * y - s * z, t * y * y + c, t * y * z + s * x, t * x * z + s * y, t * y * z - s * x, t * z * z + c]; };
  const axisOf = (m, hint) => { const a = Math.acos(clamp((m[0] + m[4] + m[8] - 1) / 2, -1, 1)); if (a < 1e-4) return { u: [0, 1, 0], a: 0 }; if (a > PI - .01) return { u: hint, a }; const s = 2 * sin(a); return { u: V.norm([(m[5] - m[7]) / s, (m[6] - m[2]) / s, (m[1] - m[3]) / s]), a }; };
  const snap = m => m.map(v => Math.round(v)), up = b => b.B.slice(3, 6), ax = u => abs(u[0]) > .5 ? 0 : abs(u[1]) > .5 ? 1 : 2, big = v => { const i = abs(v[0]) >= abs(v[1]) && abs(v[0]) >= abs(v[2]) ? 0 : abs(v[1]) >= abs(v[2]) ? 1 : 2, r = [0, 0, 0]; r[i] = Math.sign(v[i]) || 1; return r; };
  const qm = b => b.q && b.q.a ? rot(b.q.u, b.q.a) : ID, frame = b => b.q && b.q.a ? mul(qm(b), b.B) : b.B; // B plus whatever is left of the last turn
  function box(p, u, r, h) { const a = ax(u), s = u[a], lo = [], hi = []; for (let i = 0; i < 3; i++) if (i === a) { lo[i] = s > 0 ? p[i] : p[i] - h; hi[i] = s > 0 ? p[i] + h : p[i]; } else { lo[i] = p[i] - r; hi[i] = p[i] + r; } return { lo, hi }; }
  const hit = (b, L, e = .002) => L.find(s => !s.gone && !s.glass && b.lo[1] < s.y1 - e && b.hi[1] > s.y0 + e && b.lo[0] < s.x1 - e && b.hi[0] > s.x0 + e && b.lo[2] < s.z1 - e && b.hi[2] > s.z0 + e);
  function turn(b, n) { // make n the new up, keeping the picture where it was for the moment
    const u = up(b), back = V.dot(u, n) < -.5, F0 = frame(b); let c; if (back) c = big(w(b.B, dirOf(b.yaw))); else c = V.norm(V.cross(u, n)); b.B = snap(mul(rot(c, back ? PI : PI / 2), b.B)); b.q = axisOf(mul(F0, T(b.B)), c); b.cold = .3; b.turned = 1;
  }
  const eyeAt = b => V.add(V.add(b.p, w(b.B, [0, b.eyeH || 1.55, 0])), b.off || [0, 0, 0]);
  function go(b, n, p) { // stand on another surface, if there is room
    if (hit(box(V.add(p, n, .004), n, b.r * .96, min(b.h, 1.7)), World.near(p[0], p[2], 2.6))) return false; const e = eyeAt(b); turn(b, n); b.p = p; b.off = V.sub(e, V.add(b.p, w(b.B, [0, b.eyeH || 1.55, 0]))); return true;
  }
  function down(p, d, len) { const h = World.ray(p, d, len); return h && h.s && h.s.x0 !== undefined ? h : null; }
  function move(b, dt) {
    b.cold = (b.cold || 0) - dt; if (b.q && b.q.a) { b.q.a *= exp(-6.5 * dt); if (b.q.a < .002) b.q.a = 0; } if (b.off) { b.off = V.mul(b.off, exp(-8 * dt)); if (V.len(b.off) < .003) b.off = null; }
    const was = b.ground; b.adrift = was ? 0 : (b.adrift || 0) + dt; if (!was) { b.v[1] += 7 * dt; const k = exp(-clamp((b.adrift - .6) * 3, 0, 6) * dt); b.v[0] *= k; b.v[2] *= k; } b.v[1] = max(b.v[1], -20); const D = w(b.B, V.mul(b.v, dt)), n = Math.ceil(V.len(D) / .22) || 1, L = World.near(b.p[0], b.p[2], 2.2 + abs(D[0]) + abs(D[2])), wish = b.wish ? w(b.B, b.wish) : [0, 0, 0]; b.ground = false; b.land = 0; b.wall = null; let head = 0;
    const u = up(b), a = ax(u), s = u[a], R = b.r, H = b.h; let p = [...b.p];
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < 3; i++) {
        if (i === a) continue; const di = D[i] / n; if (abs(di) < 1e-7) continue; const q = [...p]; q[i] += di; const o = hit(box(q, u, R, H), L); if (!o) { p = q; continue; }
        const top = s > 0 ? o[K[a][1]] : o[K[a][0]], g = (top - p[a]) * s; if ((was || b.ground) && g > 0 && g <= .46) { const t = [...q]; t[a] = top; if (!hit(box(t, u, R, H), L)) { p = t; b.lift = (b.lift || 0) + g; continue; } }
        p[i] = di > 0 ? o[K[i][0]] - R - .001 : o[K[i][1]] + R + .001; const N = [0, 0, 0]; N[i] = -Math.sign(di); b.wall = { n: N, i, g, at: di > 0 ? o[K[i][0]] : o[K[i][1]] };
      }
      const q = [...p], da = D[a] / n; q[a] += da; const o = hit(box(q, u, R * .96, H), L); if (!o) p = q; else if (da * s <= 0) { p[a] = s > 0 ? o[K[a][1]] : o[K[a][0]]; b.ground = true; if (b.v[1] < b.land) b.land = b.v[1]; b.v[1] = 0; } else { p[a] = s > 0 ? o[K[a][0]] - H - .001 : o[K[a][1]] + H + .001; b.v[1] = min(0, b.v[1]); head = { at: s > 0 ? o[K[a][0]] : o[K[a][1]] }; }
    }
    const p0 = b.p; b.p = p; if (b.wall) { const lv = w(b.B, b.v); lv[b.wall.i] = 0; b.v = l(b.B, lv); }
    // has the middle of the body left the edge? Then look a little further down, for steps
    if (was && b.v[1] <= 0) { const h = down(V.add(p, u, .2), V.mul(u, -1), .68); if (h) { if (!b.ground) { const f = V.add(V.add(p, u, .2), u, -h.t); b.lift = (b.lift || 0) - V.dot(V.sub(p, f), u); b.p = p = f; b.ground = true; b.v[1] = 0; } } else b.ground = false; }
    // a wall somebody insists on walking into is a floor; in the air, any wall is
    if (b.wall && b.cold <= 0 && (was || b.ground ? -V.dot(wish, b.wall.n) > .55 && b.wall.g > .46 : 1)) { const q = [...p]; q[b.wall.i] = b.wall.at; q[a] += s * (b.ground || was ? .34 : min(H * .5, .9)); const h = down(V.add(q, b.wall.n, .3), V.mul(b.wall.n, -1), .4); if (h && go(b, b.wall.n, q)) { b.ground = true; b.v[1] = 0; return; } }
    if (head && b.cold <= 0) { const q = [...p]; q[a] = head.at; if (go(b, V.mul(u, -1), q)) { b.ground = true; return; } }
    if (was && !b.ground && b.v[1] <= 0) { // over the edge and round the corner
      if (b.cold <= .18) { const d = V.sub(p, p0); d[a] = 0; if (V.len(d) > 1e-5) for (const i of [0, 1, 2].filter(i => i !== a).sort((i, j) => abs(d[j]) - abs(d[i]))) { const m = [0, 0, 0]; m[i] = Math.sign(d[i]); if (!m[i]) continue; const o = V.add(V.add(p, u, -.42), m, .35), h = down(o, V.mul(m, -1), 1.1); if (!h || h.t < .02) continue; if (b.crouched) break; if (go(b, m, V.add(o, m, -h.t))) { b.ground = true; b.v[1] = 0; return; } } }
      if (b.crouched) { b.p = [...p0]; b.ground = true; b.v[0] = b.v[2] = 0; return; }
    }
    if (!b.ground && b.cold <= 0 && (b.pull = (b.pull || 0) - dt) < 0) { // adrift: whatever is nearest
      b.pull = .05; const c = V.add(p, u, H / 2); let best = null, bd = 9; for (let i = 0; i < 6; i++) { const e = [0, 0, 0]; e[i >> 1] = i & 1 ? 1 : -1; const h = down(c, e, 9); if (!h) continue; const k = h.t * (V.dot(e, u) < -.5 ? .72 : 1); if (k < bd) { bd = k; best = e; } }
      if (best && V.dot(best, u) > -.5) { const N = V.mul(best, -1), v = w(b.B, b.v); if (go(b, N, V.add(c, N, -H / 2))) { b.v = l(b.B, v); b.v[1] = min(b.v[1], .5); } }
    }
  }
  return { ID, w, l, mul, T, rot, up, ax, frame, move, turn, go, box, hit, down, K, eyeAt, big };
})();

// ---------- the place ----------
const Escher = {
  O: [36, 46, 36], safe: null, n: 0,
  TINT: [[.62, .30, .22], [.20, .42, .44], [.80, .74, .62], [.30, .30, .40], [.72, .52, .22], [.46, .28, .42]], // +x -x +y -y +z -z: the colour tells you which way up you are
  // Draws (and, if solid, adds) a block in a frame standing on a surface: M's y axis is that surface's up
  put(c, M, x, y, z, sx, sy, sz, col, o = {}) { const q = xfMul(M, xf(x, y, z, o.yaw || 0, o.p || 0, o.roll || 0)), a = { l: o.e ? NOCAST : SOLID, g: o.g === undefined ? BOX : o.g, M: q, s: [sx, sy, sz], col, hide: o.hide, part: o.part, o: { m: o.m || MAT.CONC, e: o.e || 0 } }; c.art.push(a); if (o.solid) { const e = [0, 1, 2].map(i => abs(q[i]) * sx / 2 + abs(q[3 + i]) * sy / 2 + abs(q[6 + i]) * sz / 2); a.s3 = { x0: q[9] - e[0], x1: q[9] + e[0], y0: q[10] - e[1], y1: q[10] + e[1], z0: q[11] - e[2], z1: q[11] + e[2], stone: 1, wall: 1 }; c.rocks.push(a.s3); } return a; },
  base(p, u, spin = 0) { const z = V.cross(abs(u[1]) > .5 ? [1, 0, 0] : [0, 1, 0], u), x = V.cross(u, z); let M = [...x, ...u, ...z, ...p]; for (let i = 0; i < spin; i++) M = [...M.slice(6, 9).map(v => -v), ...M.slice(3, 6), ...M.slice(0, 3), ...p]; return M; },
  face(n) { const i = Stick.ax(n); return this.TINT[i * 2 + (n[i] > 0 ? 0 : 1)]; },
  slab(c, p, half) { // a block whose six sides have six colours
    const I = xf(...p), [hx, hy, hz] = half, t = .06; this.put(c, I, 0, 0, 0, hx * 2 - t, hy * 2 - t, hz * 2 - t, [.4, .38, .35], { m: MAT.CONC }); const s = { x0: p[0] - hx, x1: p[0] + hx, y0: p[1] - hy, y1: p[1] + hy, z0: p[2] - hz, z1: p[2] + hz, stone: 1, wall: 1 }; c.rocks.push(s);
    for (let i = 0; i < 6; i++) { const a = i >> 1, n = i & 1 ? -1 : 1, b = (a + 1) % 3, d = (a + 2) % 3, size = [0, 0, 0], q = [0, 0, 0]; size[a] = t; size[b] = half[b] * 2 - .002; size[d] = half[d] * 2 - .002; q[a] = n * (half[a] - t / 2); this.put(c, I, ...q, ...size, this.TINT[i], { m: half[b] > 1.5 && half[d] > 1.5 ? MAT.TILE : MAT.BLOCK }); } return s;
  },
  arch(c, M, x, z, w, h, col, o = {}) { const t = .42, S = { solid: 1, ...o }, N = xfMul(M, xf(x, 0, z, o.side ? PI / 2 : 0)), r = w / 2 + t / 2, n = 9; for (const s of [-1, 1]) { this.put(c, N, s * r, h / 2, 0, t, h, t, col, S); this.put(c, N, s * r, .12, 0, t + .16, .24, t + .16, V.mul(col, .85), o); this.put(c, N, s * r, h, 0, t + .14, .14, t + .14, V.mul(col, .85), o); } for (let i = 0; i < n; i++) { const q = PI * (i + .5) / n; this.put(c, N, cos(q) * r, h + .05 + sin(q) * r, 0, t, r * PI / n * 1.12, t * .96, col, { ...o, roll: q }); } this.put(c, N, 0, h + w / 2 + t + .22, 0, w + t * 2 + .3, .3, t + .2, V.mul(col, .9), S); },
  steps(c, M, x, z, n, w, col, o = {}) { for (let i = 0; i < n; i++) this.put(c, M, x, (i + 1) * .15, z - i * .42, w, (i + 1) * .3, .42, V.mul(col, i & 1 ? 1 : .88), { solid: 1, ...o }); },
  tree(c, M, x, z, k, o = {}) { this.put(c, M, x, .3, z, .16, .6, .16, [.26, .17, .10], { g: CYL, m: MAT.WOOD, ...o }); for (let i = 0; i < 5; i++) this.put(c, M, x, .7 + i * .42 * k, z, (1.05 - i * .19) * k, .95 * k, (1.05 - i * .19) * k, [.10, .24, .17], { g: BALL, m: MAT.GRASS, ...o }); this.put(c, M, x, .9, z, .3, 1.8, .3, [0, 0, 0], { ...o, solid: 1, hide: 1 }); },
  house(c, M, x, z, col, o) { this.put(c, M, x, .9, z, 1.7, 1.8, 1.7, col, { solid: 1, ...o }); this.put(c, M, x, 1.95, z, 2.0, .3, 2.0, V.mul(col, .7), { solid: 1, ...o }); this.put(c, M, x, .62, z + .86, .62, 1.24, .04, [.16, .10, .07], { m: MAT.WOOD, ...o }); this.put(c, M, x, 1.45, z + .865, .4, .22, .03, [1, .8, .45], { e: 1.4, ...o }); for (const s of [-1, 1]) this.put(c, M, x + s * .86, 1.1, z, .03, .5, .5, [1, .78, .42], { e: 1.1, ...o }); },
  dress(c, p, n, half) { // furnish one side of a block: x and z run along it
    const M = this.base(p, n, floor(rnd(4))), col = V.mix(this.face(n), [.85, .82, .74], .45), r = half - .5, k = floor(rnd(6)), o = { part: ++this.n }, m = half - .75;
    if (k === 0) this.arch(c, M, 0, 0, 1.7, 1.9, col, o); else if (k === 1) { this.steps(c, M, -r + .45, r - .4, 5, 1.1, col, o); this.put(c, M, -r + .45, .75, r - .4 - 5 * .42 - .35, 1.1, 1.5, 1.12, col, { solid: 1, ...o }); this.tree(c, M, m, -m, .8, o); }
    else if (k === 2) { this.tree(c, M, -m, -m, 1, o); this.tree(c, M, m, m, .75, o); this.put(c, M, m, .25, -m, .9, .5, .9, col, { solid: 1, ...o }); } else if (k === 3) this.house(c, M, -m + .4, -m + .4, col, o);
    else if (k === 4) for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) this.put(c, M, s * r, .45, -r + i * 2 * r / 3, .16, .9, .16, col, o); this.put(c, M, s * r, .93, 0, .22, .1, 2 * r + .2, V.mul(col, .8), { solid: 1, ...o }); } else for (const [x, z, h] of [[-m, -m, 2.2], [m, -m, 1.5], [m, m, 2.6]]) this.put(c, M, x, h / 2, z, .6, h, .6, col, { solid: 1, ...o });
  },
  build(c) { // twenty-seven blocks, bridges between them, and no agreement about anything
    const O = this.O, S = 13, id = (i, j, k) => i + j * 3 + k * 9, N = []; let links = []; this.n = 0; c.art = []; this.lids = []; this.nodes = N;
    for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const mid = i === 1 && j === 1 && k === 1; N.push({ i, j, k, p: V.add(O, [(i - 1) * S, (j - 1) * S, (k - 1) * S]), h: mid ? 4 : pick([2.4, 2.8, 3.2]), mid, used: new Set() }); }
    const all = []; for (const n of N) for (let a = 0; a < 3; a++) { const q = [n.i, n.j, n.k]; if (++q[a] > 2) continue; const m = N[id(...q)]; if (n.mid && a > 0 || m.mid && a === 0) continue; all.push({ a, n, m }); } shuffle(all); // the sides of the middle block that stay free become its windows
    const root = N.map((_, i) => i), find = i => root[i] === i ? i : root[i] = find(root[i]); for (const e of all) { const x = find(N.indexOf(e.n)), y = find(N.indexOf(e.m)); if (x !== y) { root[x] = y; links.push(e); } else if (rnd() < .4) links.push(e); }
    for (const { a, n, m } of links) { // a bridge is a road on four sides
      const A = n.p[a] + n.h, Z = m.p[a] - m.h, w = pick([.85, 1, 1.2]), h = [w, w, w], p = [...n.p]; h[a] = (Z - A) / 2; p[a] = (A + Z) / 2; n.used.add(a * 2); m.used.add(a * 2 + 1); this.slab(c, p, h);
      const k = floor(rnd(4)), b = (a + 1 + (k & 1)) % 3, u = [0, 0, 0]; u[b] = k & 2 ? 1 : -1; const M = this.base(V.add(p, u, w), u), along = abs(M[a]) > .5, o = { part: ++this.n }, col = V.mix(this.face(u), [.85, .82, .74], .5); if (rnd() < .7) this.arch(c, M, 0, 0, w * 2 - .5, 1.9, col, { ...o, side: along }); else { const l = h[a] - .5; for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const t = -l + i * l / 2; this.put(c, M, along ? t : s * (w - .12), .4, along ? s * (w - .12) : t, .12, .8, .12, col, o); } }
    }
    for (const n of N) { if (n.mid) continue; this.slab(c, n.p, [n.h, n.h, n.h]); for (let i = 0; i < 6; i++) { if (n.used.has(i) || n === N[0] && i === 2) continue; const u = [0, 0, 0]; u[i >> 1] = i & 1 ? -1 : 1; if (rnd() < .78) this.dress(c, V.add(n.p, u, n.h), u, n.h); } }
    const n = N[13], H = 4, t = .5, g = 1.25; this.heart = n; for (let i = 0; i < 6; i++) { // the middle: hollow, shut until three marbles are in place
      const a = i >> 1, s = i & 1 ? -1 : 1, b = (a + 1) % 3, d = (a + 2) % 3, P = (u0, u1, v0, v1) => { const h = [0, 0, 0], p = [...n.p]; h[a] = t / 2; h[b] = (u1 - u0) / 2; h[d] = (v1 - v0) / 2; p[a] += s * (H - t / 2); p[b] += (u0 + u1) / 2; p[d] += (v0 + v1) / 2; return this.slab(c, p, h); }; if (n.used.has(i)) { P(-H, H, -H, H); continue; }
      P(-H, H, -H, -g); P(-H, H, g, H); P(-H, -g, -g, g); P(g, H, -g, g); const p = [...n.p], z = [0, 0, 0]; p[a] += s * (H - .25); z[a] = .3; z[b] = z[d] = g * 2; const so = { x0: p[0] - z[0] / 2, x1: p[0] + z[0] / 2, y0: p[1] - z[1] / 2, y1: p[1] + z[1] / 2, z0: p[2] - z[2] / 2, z1: p[2] + z[2] / 2, stone: 1, wall: 1 }; this.lids.push({ p, z, a, s, so, k: 0 }); c.rocks.push(so);
    }
    // far away, other houses that did not work out
    for (let i = 0; i < 26; i++) { const a = rnd(2 * PI), e = rnd(-.9, .9), R = rnd(70, 190), p = [O[0] + cos(a) * cos(e) * R, O[1] + sin(e) * R, O[2] + sin(a) * cos(e) * R], s = rnd(4, 15), M = this.base(p, pick([[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, -1, 0]]), floor(rnd(4))), col = V.mix(pick(this.TINT), [.75, .70, .66], .4); this.put(c, M, 0, 0, 0, s, s * rnd(.3, 1.4), s, col); this.put(c, M, s * .3, s * .7, 0, s * .4, s * .9, s * .4, V.mul(col, .85)); if (rnd() < .5) this.put(c, M, -s, 0, 0, s * 2, s * .16, s * .2, col); }
    c.rocks[0].look = () => { for (const a of c.art) if (!a.gone && !a.hide) GFX.put(a.l, a.g, a.M, a.s, a.col, a.o); };
  },
  // Somewhere to stand: a side of a block, any side
  spot(used = new Set()) { for (let t = 0; t < 300; t++) { const n = pick(this.nodes), i = floor(rnd(6)); if (n.mid || used.has(n) || n === this.nodes[0]) continue; const u = [0, 0, 0]; u[i >> 1] = i & 1 ? -1 : 1; const M = this.base(V.add(n.p, u, n.h), u), p = xfPt(M, [rnd(-1.6, 1.6), 0, rnd(-1.6, 1.6)]); if (Stick.hit(Stick.box(V.add(p, u, .02), u, .45, 1.9), World.near(p[0], p[2], 3))) continue; used.add(n); return { p, u, n, M }; } return null; },
  enter(P) { const n = this.nodes[0]; P.B = [...Stick.ID]; P.p = V.add(n.p, [n.h - .65, n.h + .01, n.h - .65]); P.q = P.off = null; P.v = [0, 0, 0]; P.yaw = -PI * .75; P.pitch = .1; P.ground = true; this.safe = { p: [...P.p], B: [...P.B] }; },
  // ---------- every frame, for the player ----------
  walk(P, dt) {
    Stick.move(P, dt); if (P.turned) { P.turned = 0; Snd.play('cloak', null, .22); P.slideT = 0; } if (P.ground && (this.st = (this.st || 0) + dt) > 1) { this.st = 0; this.safe = { p: [...P.p], B: [...P.B] }; }
    if (V.dist(P.p, this.O) > 62 || P.p[1] < 4) { P.p = [...this.safe.p]; P.B = [...this.safe.B]; P.q = P.off = null; P.v = [0, 0, 0]; Snd.play('dream', null, .8); Game.shake(.4); Game.note('You fell for a while, and then you had not'); Game.hurtPlayer(6, V.add(P.p, [1, 0, 0])); }
  },
  roof(P, h) { const u = Stick.up(P); return !!Stick.hit(Stick.box(V.add(P.p, u, .05), u, P.r * .9, h), World.near(P.p[0], P.p[2], 1.5)); },
  bubble(s, k) { const C_ = { med: [.3, 1, .5], ammo: [.5, .75, 1], nade: [1, .5, .15] }[k], at = V.add(s.p, s.u, .45), r = { x: at[0], z: at[2], p: at, update() { const P = Player; if (P.dead || V.dist(P.at(.8), at) > 1.5) return; if (k === 'med') { if (P.kits >= 3) return; P.kits++; Game.note('+1 health kit'); } else if (k === 'nade') { if (P.nades > 4) return; P.nades++; P.c4 = min(6, P.c4 + 1); Game.note('+1 grenade, +1 C4'); } else { const g = P.slots[1]; if (!g || g.res >= P.maxRes(g.k)) return; g.res = min(P.maxRes(g.k), g.res + GUNS[g.k].mag); Game.note(`+${GUNS[g.k].mag} rounds`); } Snd.play('pickup'); r.gone = 1; Game.later(0, () => World.dropRig(r)); r.update = null; }, draw(t) { if (r.gone) return; const M = [...s.M.slice(0, 9), ...at]; if (k === 'med') medkit(xfMul(M, xf(0, -.1, 0, t))); else if (k === 'nade') grenadeModel(xfMul(M, xf(0, 0, 0, t)), SOLID); else { GFX.put(SOLID, BOX, xfMul(M, xf(0, 0, 0, t)), [.3, .2, .18], [.22, .26, .16], { m: MAT.METAL }); GFX.put(SOLID, BOX, xfMul(M, xf(0, .02, 0, t)), [.31, .05, .19], [.6, .5, .15]); } GFX.put(BLEND, BALL, xf(...at), [.9, .9, .9], C_, { m: MAT.SOFT, a: .3 + .1 * sin(t * 3), e: .8, add: .9 }); } }; return World.addRig(r, World.cellAt(at[0], at[2])); },
  plan(S, L) {
    const c = World.cellAt(this.O[0], this.O[2]), used = new Set(), H = this.heart, crowd = this.crowd = new Crowd(); Game.squads.push(crowd); this.enter(Player);
    const far = () => { for (let i = 0; i < 20; i++) { const s = this.spot(); if (s && V.dist(s.p, Player.p) > 14) return s; } return null; }; for (let i = 0; i < 6 + S.lv * 2 + opts.diff; i++) { const s = far(); if (s) new Figure(crowd, s); } for (let i = 0; i < 3 + S.lv; i++) { const s = far(); if (s) new Roller(crowd, s); } for (const k of ['med', 'med', 'med', 'ammo', 'ammo', 'ammo', 'ammo', 'nade', 'nade']) { const s = this.spot(); if (s) this.bubble(s, k); }
    const ms = [], got = () => ms.filter(m => m.got).length; for (const col of [[1, .25, .2], [.2, .6, 1], [.3, .9, .4]]) { const s = this.spot(used), p = V.add(s.p, s.u, .42), m = { x: p[0], z: p[2], p, col, reach: 2.4, tip: '<kbd>E</kbd> Pick up the marble', use() { m.got = m.off = 1; Snd.play('chime', null, .8); Game.note(`Marble ${got()} of 3`); S.radio('wren', ['', 'It rolls uphill in my hand, if I hold the picture the right way. Whichever way that is.', 'Two. Do not look for the stairs up. There is no up.', 'Three. The block in the middle is opening. All its sides at once, naturally.'][got()]); }, draw(t) { if (m.got) return; const a = t * 1.3, q = V.add(p, Stick.w(s.M, [cos(a) * .5, 0, sin(a) * .5])); GFX.put(SOLID, BALL, xfMul([...s.M.slice(0, 9), ...q], xf(0, 0, 0, a, t * 4)), [.5, .5, .5], V.mul(col, .8), { m: MAT.METAL }); GFX.put(NOCAST, BALL, xfMul([...s.M.slice(0, 9), ...q], xf(0, 0, 0, a, t * 4)), [.2, .52, .2], col, { e: 2.2 }); GFX.put(BLEND, BALL, xf(...q), [1.5, 1.5, 1.5], col, { m: MAT.SOFT, a: .35, e: 1, add: .9 }); glow(V.add(q, s.u, .4), V.mul(col, 4), 6); } }; ms.push(World.addRig(m, World.cellAt(p[0], p[2]))); }
    World.addRig({ x: H.p[0], z: H.p[2], p: H.p, update: dt => { const on = got() === 3; for (const l of this.lids) { if (on && !l.k) { l.so.gone = 1; World.solids = World.solids.filter(s => s !== l.so); World.dirty = true; Snd.play('groan', l.p, 2); } l.k = damp(l.k, on ? 1 : 0, 2, dt); } }, draw: () => { for (const l of this.lids) { const s = 1 - l.k; if (s < .02) continue; GFX.put(SOLID, BOX, xf(...l.p), l.z.map((v, i) => i === l.a ? v : v * s), [.75, .60, .25], { m: MAT.METAL }); ms.forEach((m, i) => { const a = i * 2 * PI / 3, q = [0, 0, 0]; q[(l.a + 1) % 3] = cos(a) * .6 * s; q[(l.a + 2) % 3] = sin(a) * .6 * s; q[l.a] = l.s * .18; GFX.put(m.got ? NOCAST : SOLID, BALL, xf(...V.add(l.p, q)), [.4 * s, .4 * s, .4 * s], m.got ? m.col : [.1, .1, .1], m.got ? { e: 1.6 } : {}); }); } glow(H.p, [5, 3.8, 2], 9); } }, c);
    World.addRig({ x: 36, z: 36, p: this.O, draw: t => this.marbles(t) }, c);
    S.add({ t: 'Find three marbles', d: () => `${got()} of 3. Walk into walls and over edges, they are all floors`, at: () => ms.filter(m => !m.got).map(m => ({ p: m.p, n: 'Marble' })), ok: () => got() === 3, say: ['wren', 'She told me the trick is not to argue. Walk straight at a wall and it stops being one. Same with the edges.'] });
    const n = this.nodes[0]; S.door = Dream.door(V.add(n.p, [-n.h + .7, n.h, -n.h + .7]), PI * 1.25, { lock: 'It will not open yet', falls: 0, tall: 3 }); Mods.relic(S, L, V.add(H.p, [0, -3.5, 0]), S.T.thing, { hidden: 1, say: ['wren', 'The middle one is hollow. Jump in through any side. I do not think it matters which.'] }); Mods.escape(S, L, { own: 1 });
  },
  marbles(t) { // rolling round the houses for ever
    for (let i = 0; i < 7; i++) { const n = this.nodes[(i * 4 + 1) % 27]; if (n.mid) continue; const h = n.h + .22, a = i % 3, b = (a + 1) % 3, d = (a + 2) % 3, u = (t * .05 + i * .37) % 1 * 4, k = floor(u), f = (u - k) * 2 * h - h, q = [...n.p], e = [[h, f], [-f, h], [-h, -f], [f, -h]][k]; q[b] += e[0]; q[d] += e[1]; q[a] += n.h * .86 * (i & 1 ? 1 : -1); GFX.put(SOLID, BALL, xf(...q, t * 3, t * 4), [.44, .44, .44], this.TINT[i % 6], { m: MAT.METAL }); }
  },
  // the dream notices, and cannot decide which way to fall
  quake() {
    const P = Player, d = P.look([rnd(-.2, .4), rnd(-1.2, 1.2)]), p = V.add(P.eye(), d, rnd(8, 15)); Game.boomAt(p, rnd(.7, 1.1), 1); const c = World.cellAt(this.O[0], this.O[2]), far = shuffle([...new Set(c.art.filter(a => a.part && !a.gone && V.dist(a.M.slice(9), P.p) > 4).map(a => a.part))]).slice(0, 3); if (!far.length) return; const u = V.norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]), bits = [];
    for (const a of c.art) if (far.includes(a.part) && !a.gone) { a.gone = 1; if (a.s3) a.s3.gone = 1; if (bits.length < 90 && !a.hide) bits.push({ a, v: V.add(V.mul(u, rnd(2, 5)), [rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]), w: rnd(-2, 2) }); } World.solids = World.solids.filter(s => !s.gone); World.dirty = true; c.redraw = 1; let t = 0; const r = World.addRig({ x: 36, z: 36, p: this.O, update(dt) { if ((t += dt) > 5 && !r.gone) { r.gone = 1; Game.later(0, () => World.dropRig(r)); } }, draw() { for (const { a, v, w } of bits) GFX.put(a.l, a.g, xfMul([...a.M.slice(0, 9), ...V.add(V.add(a.M.slice(9), v, t), u, t * t * 2)], xf(0, 0, 0, w * t, w * t * .7)), a.s, a.col, a.o); } }, c); Snd.play('collapse', p, 1);
  },
};

// ---------- those who live there ----------
// The part of a squad that the rest of the game asks for, without the tactics, which need a floor everybody agrees on
class Crowd {
  constructor() { Object.assign(this, { alive: [], time: 0, contact: false, lk: { p: [0, 0, 0], v: [0, 0], t: -99 }, tokens: new Set(), mode: 'search', said: {} }); }
  hear(p, r) { if (V.dist(p, Player.p) < 3) for (const e of this.alive) if (V.dist(e.p, p) < r) e.aw = max(e.aw || 0, .6); }
  token(e) { if (this.tokens.has(e)) return true; if (this.tokens.size >= 3) return false; this.tokens.add(e); return true; } release(e) { this.tokens.delete(e); } say() { } seedProb() { }
  update(dt) { this.time += dt; this.alive = this.alive.filter(e => !e.dead); this.mode = this.contact && this.time - this.lk.t < 5 ? 'fight' : 'search'; for (const e of [...this.alive]) e.update(dt); }
}
class Loner extends Soldier { // sees, gets hurt and dies by its own rules
  constructor(S, gun) { super(S, 0, 0, 0, gun || 'smg'); this.aw = 0; this.seeT = rnd(.2); this.flash = 0; S.alive.push(this); Game._actors = null; }
  think() { } drop() { } flat() { return [this.p[0], this.p[2]]; } exposed() { return false; } stagger() { }
  look(dt, range = 34) { const P = Player, t = P.at(1.1), d = V.sub(t, this.J.he), l = V.len(d); if ((this.seeT -= dt) < 0) { this.seeT = .12; this.sees = !P.dead && P.cl < .5 && l < range && World.los(this.J.he, t) ? 1 : 0; } this.aw = clamp(this.aw + dt * (this.sees ? 2.4 / (l / 14 + .5) : -.12), 0, 1); if (this.aw >= 1 && this.sees) { const S = this.S; if (!S.contact) Game.onContact(); S.contact = true; S.lk.p = [...P.p]; S.lk.t = S.time; } return { d, l, t }; }
  hurt(n, dir, part, force = 2) { if (this.dead) return; this.hp -= n; this.aw = 1; this.flash = .12; this.S.contact = true; this.S.lk.p = [...Player.p]; this.S.lk.t = this.S.time; if (this.hp <= 0) this.die(dir, force); }
  ragdoll() { }
}
const ball = (c, r, part, o, d, maxT, best) => { const q = V.sub(c, o), k = V.dot(q, d); if (k < 0 || k > maxT + r) return best; const m2 = V.dot(q, q) - k * k; if (m2 >= r * r) return best; const t = max(0, k - sqrt(r * r - m2)); return t < maxT && (!best || t < best.t) ? { t, part } : best; };
const sticky = (e, s, o) => Object.assign(e, { stick: 1, p: V.add(s.p, s.u, .02), B: s.M.slice(0, 9).map(v => Math.round(v)), v: [0, 0, 0], yaw: rnd(6), wy: rnd(6), tm: rnd(2), ph: rnd(6) }, o), stickM = e => [...Stick.mul(Stick.frame(e), xf(0, 0, 0, e.yaw).slice(0, 9)), ...V.add(e.p, e.off || [0, 0, 0], .9)];
const astray = e => { if (V.dist(e.p, Escher.O) < 60) return; const s = Escher.spot(); if (s) { e.p = V.add(s.p, s.u, .02); e.B = s.M.slice(0, 9).map(v => Math.round(v)); e.v = [0, 0, 0]; } };
class Figure extends Loner { // no face, a good suit of plaster, and a rifle
  constructor(S, s) { super(S, 'rifle'); sticky(this, s, { r: .28, h: 1.72, eyeH: 1.6, hp: 80, bt: rnd(1, 2), left: 0, gun2: 0, gp: 0, strafe: 1, col: pick([[.74, .70, .62], [.60, .57, .52], [.46, .44, .42]]) }); this.pose(); }
  pose() { if (!this.B) { this.J = { pe: this.p, ne: this.p, he: this.p }; return; } const M = this.M = stickM(this); this.J = { pe: xfPt(M, [0, .95, 0]), ne: xfPt(M, [0, 1.35, 0]), he: xfPt(M, [0, 1.6, 0]) }; }
  hitTest(o, d, maxT) { const J = this.J; let b = ball(J.he, .17, 'head', o, d, maxT, null); b = ball(J.ne, .25, 'body', o, d, maxT, b); b = ball(J.pe, .24, 'body', o, d, maxT, b); return ball(xfPt(this.M, [0, .45, 0]), .2, 'leg', o, d, maxT, b); }
  die(dir) { if (this.dead) return; this.dead = 1; this.S.release(this); Game.onKill(this); Snd.play('glass', this.p, 1.3); Snd.play('rubble', this.p, .8); const M = this.M; this.bits = [[0, 1.6, 0, .24], [0, 1.3, 0, .34], [0, 1.0, 0, .3], [-.25, 1.1, 0, .18], [.25, 1.1, 0, .18], [-.1, .6, 0, .2], [.1, .6, 0, .2], [-.1, .2, 0, .16], [.1, .2, 0, .16]].map(([x, y, z, s]) => ({ p: xfPt(M, [x, y, z]), v: V.add(V.mul(dir || [0, 0, 0], rnd(1, 4)), [rnd(-1.5, 1.5), rnd(-1.5, 1.5), rnd(-1.5, 1.5)]), s, r: rnd(6) })); this.deadT = 0; Fx.puff(this.J.ne, Stick.up(this), [.7, .67, .6], 6, .3, .4); }
  ragdoll(dt) { if (!this.bits || (this.deadT += dt) > 6) return; const u = Stick.up(this); for (const b of this.bits) { if (b.still) continue; b.v = V.add(b.v, u, -7 * dt); const l = V.len(b.v) * dt, d = V.norm(b.v), h = World.ray(b.p, d, l + b.s * .4); if (h) { b.v = V.mul(V.add(b.v, h.n, -1.35 * V.dot(b.v, h.n)), .5); if (V.len(b.v) < .6) b.still = 1; } else b.p = V.add(b.p, b.v, dt); } }
  update(dt) {
    const { d, l } = this.look(dt), S = this.S, on = S.contact && (this.aw > .5 || l < 22), q = Stick.l(this.B, d), flat = hypot(q[0], q[2]); this.flash -= dt; this.tm -= dt; let go = 0, dir = this.yaw;
    if (on) { const face = atan2(-q[0], -q[2]); if (this.tm < 0) { this.tm = rnd(1, 2.6); this.strafe = pick([-1, 1, 0]); this.wy = !this.sees && rnd() < .5 ? rnd(6) : null; } const side = this.sees ? l > 17 ? 0 : l < 6 ? PI : this.strafe * 1.5 : 0; dir = this.wy !== null && !this.sees ? this.wy : face + side; go = this.sees ? (this.left > 0 ? .6 : 1.9) : 3.2; this.yaw += clamp(angDiff(this.sees ? face : dir, this.yaw), -5 * dt, 5 * dt); this.gp = damp(this.gp, this.sees ? atan2(q[1], flat) : 0, 8, dt); }
    else { if (this.tm < 0) { this.tm = rnd(2, 5); this.wy = rnd(6); this.rest = rnd() < .35; } dir = this.wy || 0; this.yaw += clamp(angDiff(dir, this.yaw), -3 * dt, 3 * dt); go = this.rest ? 0 : 1.25; this.gp = damp(this.gp, 0, 5, dt); }
    this.gun2 = damp(this.gun2, on && this.sees ? 1 : 0, 6, dt); const f = dirOf(dir); this.wish = go ? f : null; this.v[0] = damp(this.v[0], f[0] * go, 8, dt); this.v[2] = damp(this.v[2], f[2] * go, 8, dt); this.v[1] -= 16.5 * dt; Stick.move(this, dt); this.ph += hypot(this.v[0], this.v[2]) * dt * 2.6; astray(this); this.pose();
    if (on && this.sees && this.gun2 > .8 && !Player.dead) { this.bt -= dt; if (this.bt < 0 && this.left <= 0 && S.token(this)) { this.left = 4; this.shotT = 0; } if (this.left > 0 && (this.shotT -= dt) < 0) { this.shotT = .13; if (--this.left <= 0) { this.bt = rnd(1.1, 2.2); S.release(this); } const o = xfPt(this.M, [.16, 1.38 + sin(this.gp) * .7, -.8 * cos(this.gp)]), s = .028 * [1.5, 1, .75][opts.diff], t = Player.at(rnd(.7, 1.4)); Game.fire(this, o, V.norm(V.add(V.norm(V.sub(t, o)), [rnd(-s, s), rnd(-s, s), rnd(-s, s)])), 62, 8); } } else if (this.left > 0) { this.left = 0; S.release(this); }
  }
  draw() {
    const m = { m: MAT.CHUNK }, col = this.flash > 0 ? [1, .9, .8] : this.col; if (this.bits) { for (const b of this.bits) GFX.put(SOLID, SHARD, xf(...b.p, b.r, b.r * 2), [b.s * 1.2, b.s, b.s], col, m); return; } const M = this.M, w = min(1, hypot(this.v[0], this.v[2]) / 2), s0 = sin(this.ph) * .5 * w, L = (a, b, r1, r2) => GFX.limb(SOLID, xfPt(M, a), xfPt(M, b), r1, r2, col, m), B = (x, y, z, sx, sy, sz) => GFX.put(SOLID, BALL, xfMul(M, xf(x, y, z)), [sx, sy, sz], col, m);
    B(0, 1.62, 0, .2, .27, .22); L([0, 1.42, 0], [0, 1.53, 0], .05, .05); B(0, 1.3, 0, .4, .34, .24); B(0, 1.08, 0, .28, .34, .2); B(0, .93, 0, .3, .2, .22);
    for (const s of [-1, 1]) { const a = s * s0, k = [s * .1, .5, -sin(a) * .34 - .04], f = [s * .1, .06 + max(0, -s * cos(this.ph)) * .12 * w, -sin(a) * .62]; L([s * .09, .92, 0], k, .08, .058); B(...k, .12, .12, .12); L(k, f, .055, .035); B(f[0], f[1], f[2] - .07, .09, .09, .24); }
    const g = this.gun2, pt = this.gp, gy = 1.36; for (const s of [-1, 1]) { const sh = [s * .22, 1.4, 0], h = V.mix([s * .27, .86, sin(s * s0) * .25], [s > 0 ? .16 : .05, gy - .05 + sin(pt) * (s > 0 ? .28 : .5), (s > 0 ? -.3 : -.5) * cos(pt)], g), e = V.add(V.mix(sh, h, .5), [s * .09, -.08 * g, .05]); B(...sh, .13, .13, .13); L(sh, e, .052, .042); B(...e, .085, .085, .085); L(e, h, .04, .03); B(...h, .08, .08, .08); }
    gunModel('rifle', xfMul(M, g > .3 ? xf(.14, gy, -.28, 0, pt) : xf(.27, .86, 0, 0, -1.1)), SOLID);
  }
}
class Roller extends Loner { // curls up into a wheel and comes for you
  constructor(S, s) { super(S, 'smg'); sticky(this, s, { r: .3, h: .85, eyeH: .5, hp: 65, curl: 0, sp: 0, bite: 0 }); this.pose(); }
  pose() { if (!this.B) { this.J = { pe: this.p, ne: this.p, he: this.p }; return; } const c = xfPt(this.M = stickM(this), [0, .45, 0]); this.J = { pe: c, ne: c, he: c }; }
  hitTest(o, d, maxT) { return ball(this.J.ne, .46, 'body', o, d, maxT, null); }
  die() { if (this.dead) return; this.dead = 1; Game.onKill(this); Snd.play('crash', this.p, 1); Fx.chips(this.J.ne, Stick.up(this), [.35, .30, .22], 26, .09, 6); Fx.sparks(this.J.ne, Stick.up(this), 12, 5); }
  update(dt) {
    const { d } = this.look(dt, 26), on = this.aw > .5 && (this.S.contact || this.sees), q = Stick.l(this.B, d); this.tm -= dt; this.bite -= dt; this.flash -= dt; if (this.tm < 0) { this.tm = rnd(1.5, 4); this.wy = rnd(6); } const above = q[1] > 2 && hypot(q[0], q[2]) < 2.5, to = on && !above ? atan2(-q[0], -q[2]) : this.wy; this.yaw += clamp(angDiff(to, this.yaw), -3.4 * dt, 3.4 * dt); this.curl = damp(this.curl, on ? 1 : 0, 4, dt); const go = this.bite > .9 ? -3 : on ? (this.curl > .8 ? 7.4 : .5) : 1, f = dirOf(this.yaw); this.wish = f;
    this.v[0] = damp(this.v[0], f[0] * go, 4, dt); this.v[2] = damp(this.v[2], f[2] * go, 4, dt); this.v[1] -= 16.5 * dt; Stick.move(this, dt); this.sp += hypot(this.v[0], this.v[2]) * dt / .43; this.ph += dt * 9; if (this.curl > .8 && (this.rt = (this.rt || 0) - dt) < 0) { this.rt = .28; Snd.play('clatter', this.p, .8); } astray(this); this.pose();
    if (on && this.bite < 0 && V.dist(this.J.ne, Player.at(.8)) < 1.25) { this.bite = 1.5; Game.hurtPlayer(16, this.p); Snd.play('crash', this.p, .8); Player.v[0] += rnd(-3, 3); Player.v[1] = max(Player.v[1], 3); }
  }
  draw() {
    if (this.dead) return; const M = this.M, k = smooth(this.curl), n = 9, dark = this.flash > 0 ? [1, .8, .6] : [.30, .26, .20], m = { m: MAT.METAL }, pts = []; for (let i = 0; i <= n; i++) { const a = -this.sp * k + i / n * 2 * PI * .94, r = .40; pts.push(V.mix([0, .30 + .05 * sin(i + this.ph * .3), (i / n - .5) * 1.5], [0, .45 + cos(a) * r, sin(a) * r], k)); }
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[i + 1], c = V.mix(a, b, .5), q = V.sub(b, a); GFX.put(SOLID, RBOX, xfMul(M, xf(...c, 0, atan2(q[1], -q[2]))), [.42 - .1 * abs(i / n - .5), .11, V.len(q) * 1.12], i & 1 ? V.mul(dark, 1.25) : dark, m); if (k < .6 && i % 3 === 1) for (const s of [-1, 1]) { const w = sin(this.ph + i + s) * .12, e = xfPt(M, V.add(c, [s * .38, .06, w * .5])); GFX.limb(SOLID, xfPt(M, V.add(c, [s * .16, 0, 0])), e, .035, .03, dark, m); GFX.limb(SOLID, e, xfPt(M, [c[0] + s * .42, .02, c[2] + w]), .03, .05, dark, m); } }
    const h = pts[0]; for (const s of [-1, 1]) GFX.put(NOCAST, BALL, xfMul(M, xf(h[0] + s * .13, h[1] + .08, h[2])), [.09, .09, .09], this.aw > .5 ? [1, .25, .1] : [1, .8, .3], { e: 3 });
  }
}
const blank = (B, name = '') => { const { c } = B, L = World.level; Object.assign(c, { name, h: 400, open: 1, field: 1, two: 0, style: WALLS.plaster(), floor: { mat: MAT.PAINT, col: [.3, .3, .3] }, amb: L.sky.amb, fog: L.fog, wild: 1 }); return c; };
AREAS.empty = B => { blank(B); B.spot('in', 12, 12); };
AREAS.relativity = B => { Escher.build(blank(B)); B.spot('in', 12, 12); };
SKIES.relativity = { zen: [.24, .20, .34], hor: [.86, .62, .48], gnd: [.50, .37, .40], dir: [.46, .62, -.5], sun: [1, .74, .5], sun2: [.92, .78, .60], amb: [.34, .32, .38], clouds: .5, stars: .25, moon: .75, moonAt: [-.62, .25, .6] };

// ---------- whose dream it is ----------
CAST.magda = { name: 'Magda Roos', voice: { f: 1, pitch: .95, rate: .93 }, look: { id: 30, skin: [.60, .43, .33], hair: [.62, .60, .56], style: 'short', coat: [.16, .19, .24], shirt: [.70, .66, .55], leg: [.20, .18, .16], glasses: 1, old: 1, scarf: [.70, .52, .16] } };
SCRIPT.magda = () => {
  const d = Story.save.done.magda; return [d ? 'after' : 'a', {
    a: [['I build houses. Built. Forty years, and every one of them level to the width of a pencil line. Except the first.', 'In the dream I am in that one. It has a great many stairs, and I cannot get any two of them to agree on which way is down.'], [['What was wrong with the first one?', 'first'], ['How do I get around in there?', 'how'], ['I am ready.', 'go']]],
    first: [['Two degrees. I was twenty-six. My father lent me his spirit level for it, and I was too proud to say that I had read it wrong.', 'He came to see it when it was finished. He walked from one end of the hall to the other and looked at the floor. And then I wake up.'], [['How do I get around in there?', 'how'], ['I am ready.', 'go']]],
    how: [['You stop arguing with it. Walk at a wall as if it were a floor, and it will be polite and become one. Walk off an edge and you will find another side.', 'If you jump, whatever is nearest will have you. And if you would rather not go over an edge, crouch.'], [['What was wrong with the first one?', 'first'], ['I am ready.', 'go']]],
    go: [['The people in there have no faces. I never could draw faces. Do not let that make you sentimental, they shoot.'], [['Lie down.', () => Story.begin('magda')], ['Not yet.', null]]],
    after: [d === 'give' ? ['He put a marble on the floor. It rolled the whole length of the hall, and he laughed until he had to sit down on the stairs.', 'He did not say it was crooked. He said it was the best floor for marbles in the country. I had forgotten he said anything at all.'] : ['I dreamed of a room. Four walls, a floor, a ceiling, all of them where one expects.', 'It is very restful. I did look for the marble, but I could not tell you why.'], [['Back into the house.', () => Story.begin('magda')], ['Sleep well.', null]]],
  }];
};
THINGS.magda = { thing: 'spirit level', name: 'A spirit level. The bubble will not settle', give: 'Let her see where it comes to rest.', take: 'Keep it. Let the house be straight.', said: ['Somewhere a marble starts to roll, and somebody laughs.', 'Every staircase in the place goes down, politely, in the same direction.'] };
DREAMS.magda = () => [{ make: () => ({ n: 3, field: 1, own: 'escher', sky: SKIES.relativity, fog: [.52, .40, .40, .0032], far: 420, shadow: 80, at: (I, J) => I === 1 && J === 1 ? 'relativity' : 'empty', start: [1, 1], title: 'The First House', sub: 'Two degrees out. It has had forty years to get worse.' }), plan: (S, L) => Escher.plan(S, L) }];
