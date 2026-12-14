'use strict';
/* models.js — people, hands and guns, sculpted in code when the game loads.
   Bodies are solid shapes melted together (distance fields), covered with a mesh and bound to bones; guns are cut from bevelled plates and turned parts.
   Units are metres. Forward is -Z. See GFX.defModel / GFX.model for how they are drawn. */

const Sculpt = (() => {
  const ab = Math.abs, sq = Math.sqrt, hy = (a, b) => sq(a * a + b * b);
  // cheap smooth 3D noise, -1..1
  const PERM = new Float32Array(4096); { let s = 7; for (let i = 0; i < 4096; i++) { s = (s * 16807) % 2147483647; PERM[i] = s / 1073741823.5 - 1; } }
  const at = (x, y, z) => PERM[(x * 73 + y * 1471 + z * 337) & 4095];
  function noise(x, y, z) {
    const i = floor(x), j = floor(y), k = floor(z); x -= i; y -= j; z -= k; x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y); z = z * z * (3 - 2 * z);
    const a = at(i, j, k), b = at(i + 1, j, k), c = at(i, j + 1, k), d = at(i + 1, j + 1, k), e = at(i, j, k + 1), f = at(i + 1, j, k + 1), g = at(i, j + 1, k + 1), h = at(i + 1, j + 1, k + 1);
    const p = a + (b - a) * x, q = c + (d - c) * x, r = e + (f - e) * x, s = g + (h - g) * x, u = p + (q - p) * y, v = r + (s - r) * y; return u + (v - u) * z;
  }
  const ridge = v => { v = 1 - ab(v) * 2; return v > 0 ? v * v : 0; };

  // ---------- solid shapes. Each: d(x,y,z) distance, o {k: how softly it melts in, sub: cut away, c: colour, m: material, b: bones it may follow, disp: surface detail} ----------
  const prim = (d, c, r, o) => ({ d, c, r, k: 0, m: MAT.PAINT, col: [.5, .5, .5], b: [0], ...o });
  function cap(a, b, r1, r2, o) {
    const ax = a[0], ay = a[1], az = a[2], dx = b[0] - ax, dy = b[1] - ay, dz = b[2] - az, l2 = dx * dx + dy * dy + dz * dz || 1e-9, dr = r2 - r1;
    return prim((x, y, z) => { x -= ax; y -= ay; z -= az; let t = (x * dx + y * dy + z * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; x -= dx * t; y -= dy * t; z -= dz * t; return sq(x * x + y * y + z * z) - r1 - dr * t; }, V.mix(a, b, .5), sq(l2) / 2 + max(r1, r2), o);
  }
  const turned = (c, rot) => { if (!rot) return null; const m = xf(0, 0, 0, ...rot); return m; };
  function ell(c, r, o = {}) {
    const m = turned(c, o.rot), [cx, cy, cz] = c, a = 1 / r[0], b = 1 / r[1], e = 1 / r[2], mn = min(...r);
    return prim((x, y, z) => { x -= cx; y -= cy; z -= cz; if (m) { const u = x * m[0] + y * m[1] + z * m[2], v = x * m[3] + y * m[4] + z * m[5], w = x * m[6] + y * m[7] + z * m[8]; x = u; y = v; z = w; } x *= a; y *= b; z *= e; const k0 = sq(x * x + y * y + z * z); if (k0 < 1e-4) return -mn; x *= a; y *= b; z *= e; return k0 * (k0 - 1) / sq(x * x + y * y + z * z); }, c, max(...r), o);
  }
  function box(c, h, rd, o = {}) {
    const m = turned(c, o.rot), [cx, cy, cz] = c, a = h[0] - rd, b = h[1] - rd, e = h[2] - rd;
    return prim((x, y, z) => { x -= cx; y -= cy; z -= cz; if (m) { const u = x * m[0] + y * m[1] + z * m[2], v = x * m[3] + y * m[4] + z * m[5], w = x * m[6] + y * m[7] + z * m[8]; x = u; y = v; z = w; } x = ab(x) - a; y = ab(y) - b; z = ab(z) - e; const i = max(x, y, z); x = x > 0 ? x : 0; y = y > 0 ? y : 0; z = z > 0 ? z : 0; return sq(x * x + y * y + z * z) + (i < 0 ? i : 0) - rd; }, c, hypot(...h), o);
  }
  // A limb or a torso: cross-sections along a line. rows: [position 0..1, half width, half depth, sideways shift, depth shift, squareness 2..5]
  function loft(a, b, back, rows, o = {}) {
    const ax = V.sub(b, a), L = V.len(ax), Y = V.mul(ax, 1 / L), X = V.norm(V.cross(Y, back)), Z = V.cross(X, Y), N = 48, T = new Float32Array((N + 1) * 5);
    const n = rows.length, g = (i, j) => { const r = rows[clamp(i, 0, n - 1)]; return r[j] === undefined ? (j === 5 ? 2 : 0) : r[j]; };
    for (let s = 0; s <= N; s++) { const t = s / N; let i = 0; while (i < n - 2 && t > rows[i + 1][0]) i++; const t0 = g(i, 0), t1 = g(i + 1, 0), h = t1 - t0 || 1, u = clamp((t - t0) / h); for (let j = 1; j < 6; j++) { const p0 = g(i, j), p1 = g(i + 1, j), m0 = i > 0 ? (p1 - g(i - 1, j)) / (t1 - g(i - 1, 0) || 1) * h : (p1 - p0), m1 = i < n - 2 ? (g(i + 2, j) - p0) / (g(i + 2, 0) - t0 || 1) * h : (p1 - p0), u2 = u * u, u3 = u2 * u; T[s * 5 + j - 1] = (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * p1 + (u3 - u2) * m1; } }
    const rd = o.round || 0; let R = 0; for (const r of rows) R = max(R, hypot((r[1] || 0) + ab(r[3] || 0), (r[2] || 0) + ab(r[4] || 0)));
    const d = (x, y, z) => {
      x -= a[0]; y -= a[1]; z -= a[2]; const h = x * Y[0] + y * Y[1] + z * Y[2]; let u = x * X[0] + y * X[1] + z * X[2], w = x * Z[0] + y * Z[1] + z * Z[2]; let s = h / L * N; s = s < 0 ? 0 : s > N ? N : s; let i = s | 0; if (i === N) i--; const f = s - i, k = i * 5, e = 1 - f;
      const rx = T[k] * e + T[k + 5] * f, rz = T[k + 1] * e + T[k + 6] * f; u -= T[k + 2] * e + T[k + 7] * f; w -= T[k + 3] * e + T[k + 8] * f; const q = T[k + 4] * e + T[k + 9] * f, l = hy(u, w); let v;
      if (l < 1e-5) v = -min(rx, rz); else { const p = ab(u) / rx, r = ab(w) / rz, F = q < 2.02 ? hy(p, r) : (p ** q + r ** q) ** (1 / q); v = l * (1 - 1 / F); v *= .82 + .18 * min(1, F); } const dy = h < 0 ? -h : h > L ? h - L : h < L / 2 ? -h : h - L;
      if (dy > -rd) { const g = dy + rd, n = v + rd; return (g > 0 && n > 0 ? hy(g, n) : max(g, n)) - rd; } return max(v, dy);
    };
    return prim(d, V.mix(a, b, .5), L / 2 + R, o);
  }
  const smin = (a, b, k) => { if (k <= 0) return a < b ? a : b; const h = k - ab(a - b); return (a < b ? a : b) - (h > 0 ? h * h / k * .25 : 0); };
  let near = null;
  function field(L, x, y, z) {
    let d = 1e3, nd = 1e3; near = null;
    for (let i = 0; i < L.length; i++) { const p = L[i]; let v = p.d(x, y, z); if (p.disp && v < .03 && v > -.03) v += p.disp(x, y, z); const k = p.kf ? p.kf(x, y, z) : p.k; if (p.sub) { d = -smin(-d, v, k); if (p.mark && v < p.mark && v < nd + .001) { near = p; } } else { if (v < nd) { nd = v; near = p; } d = smin(d, v, k); } }
    return d;
  }

  // ---------- from solid to mesh ----------
  const BK = 5;
  function surface(G, scale, out) { // G: {cell, prims, paint, skin, s}
    const P = G.prims, c = G.cell * scale, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let K = 0; for (const p of P) { K = max(K, p.k || 0, p.kf ? .012 : 0); if (!p.sub) for (let j = 0; j < 3; j++) { lo[j] = min(lo[j], p.c[j] - p.r); hi[j] = max(hi[j], p.c[j] + p.r); } }
    if (G.lo) for (let j = 0; j < 3; j++) { lo[j] = max(lo[j], G.lo[j]); hi[j] = min(hi[j], G.hi[j]); }
    const pad = c * 2 + .006, o = lo.map(v => v - pad), n = [0, 1, 2].map(j => Math.ceil((hi[j] + pad - o[j]) / c / BK) * BK), [nx, ny, nz] = n, sx = 1, sy = nx, sz = nx * ny, F = new Float32Array(nx * ny * nz), bn = n.map(v => v / BK), lists = [];
    const R = c * BK * .87 + c, mg = 1.35;
    for (let bz = 0, bi = 0; bz < bn[2]; bz++) for (let by = 0; by < bn[1]; by++) for (let bx = 0; bx < bn[0]; bx++, bi++) {
      const x0 = bx * BK, y0 = by * BK, z0 = bz * BK, mx = o[0] + (x0 + BK / 2) * c, my = o[1] + (y0 + BK / 2) * c, mz = o[2] + (z0 + BK / 2) * c; let dm = 1e3; const vs = P.map(p => { const v = p.d(mx, my, mz); if (!p.sub) dm = min(dm, v); return v; });
      let fill = 0, L = null; if (dm > R * mg + K + .012) fill = 1; else { L = P.filter((p, i) => p.sub ? vs[i] < R * mg + K + .012 + (p.mark || 0) : vs[i] < dm + 2 * R * mg + K + .012); const d = field(L, mx, my, mz); if (d < -(R * mg + .012)) { fill = -1; L = null; } else if (d > R * mg + .012 + K) { fill = 1; L = null; } } lists.push(L);
      for (let k = 0; k < BK; k++) for (let j = 0; j < BK; j++) { let q = (z0 + k) * sz + (y0 + j) * sy + x0; const y = o[1] + (y0 + j) * c, z = o[2] + (z0 + k) * c; for (let i = 0; i < BK; i++, q++) F[q] = L ? field(L, o[0] + (x0 + i) * c, y, z) : fill; }
    }
    const id = new Int32Array(nx * ny * nz).fill(-1), base = out.p.length / 3, e = min(c * .6, G.eps || 9), col = [0, 0, 0]; let nv = 0;
    const CO = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz], ED = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], f8 = new Float32Array(8);
    for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
      const q = z * sz + y * sy + x; let m = 0; for (let i = 0; i < 8; i++) if ((f8[i] = F[q + CO[i]]) < 0) m |= 1 << i; if (m === 0 || m === 255) continue;
      let a = 0, b = 0, d = 0, s = 0; for (const [i, j] of ED) if ((f8[i] < 0) !== (f8[j] < 0)) { const t = f8[i] / (f8[i] - f8[j]); a += (i & 1) + ((j & 1) - (i & 1)) * t; b += (i >> 1 & 1) + ((j >> 1 & 1) - (i >> 1 & 1)) * t; d += (i >> 2) + ((j >> 2) - (i >> 2)) * t; s++; }
      let X = o[0] + (x + a / s) * c, Y = o[1] + (y + b / s) * c, Z = o[2] + (z + d / s) * c, L = lists[((z / BK | 0) * bn[1] + (y / BK | 0)) * bn[0] + (x / BK | 0)] || P, nxx = 0, nyy = 0, nzz = 0;
      for (let it = 0; it < 2; it++) { // pull the point onto the true surface and read the slope there
        const h = it < 1 ? c * .3 : e, A = field(L, X + h, Y - h, Z - h), B = field(L, X - h, Y - h, Z + h), C = field(L, X - h, Y + h, Z - h), D = field(L, X + h, Y + h, Z + h); nxx = A - B - C + D; nyy = -A - B + C + D; nzz = -A + B - C + D; const l = sq(nxx * nxx + nyy * nyy + nzz * nzz) || 1; nxx /= l; nyy /= l; nzz /= l;
        if (it < 1) { let v = field(L, X, Y, Z) * .9; v = v > c * .5 ? c * .5 : v < -c * .5 ? -c * .5 : v; X -= nxx * v; Y -= nyy * v; Z -= nzz * v; }
      }
      field(L, X, Y, Z); const p = near || P[0]; col[0] = p.col[0]; col[1] = p.col[1]; col[2] = p.col[2]; let mt = p.m; if (p.tone) p.tone(X, Y, Z, col); if (G.paint) { const r = G.paint(X, Y, Z, col, nyy, nzz, mt); if (r !== undefined) mt = r; }
      id[q] = nv++; out.p.push(X, Y, Z); out.n.push(nxx, nyy, nzz); for (let j = 0; j < 3; j++) out.c.push(Math.round(sq(clamp(col[j])) * 255)); out.c.push(mt); weigh(G.weights ? G.weights(X, Y, Z, p) : null, p.b, X, Y, Z, G.s || .02, G.bones, out);
    }
    const quad = (a, b, c2, d, fl) => { a = id[a]; b = id[b]; c2 = id[c2]; d = id[d]; if (a < 0 || b < 0 || c2 < 0 || d < 0) return; a += base; b += base; c2 += base; d += base; fl ? out.i.push(a, c2, b, a, d, c2) : out.i.push(a, b, c2, a, c2, d); };
    for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const q = z * sz + y * sy + x, v = F[q] < 0; if (v !== F[q + sx] < 0) quad(q, q - sy, q - sy - sz, q - sz, v); if (v !== F[q + sy] < 0) quad(q, q - sz, q - sx - sz, q - sx, v); if (v !== F[q + sz] < 0) quad(q, q - sx, q - sx - sy, q - sy, v); }
  }
  // How strongly each bone pulls a point: the closest wins, with a soft handover near the joints
  function weigh(w, bs, x, y, z, s, bones, out) {
    if (!w) { if (bs.length === 1) w = [[bs[0], 1]]; else { const d = bs.map(i => { const [a, b, r] = bones[i], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; let t = ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1e-9); t = clamp(t); return hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - (r || 0); }), m = min(...d); w = bs.map((b, i) => [b, exp(-(d[i] - m) / s)]); } }
    w = w.filter(q => q[1] > .02).sort((a, b) => b[1] - a[1]).slice(0, 4); let t = 0; for (const q of w) t += q[1]; let left = 255; const W = w.map(q => { const v = Math.round(q[1] / t * 255); left -= v; return v; }); W[0] += left; for (let i = 0; i < 4; i++) { out.bi.push(w[i] ? w[i][0] : 0); out.bw.push(W[i] || 0); }
  }
  const blank = () => ({ p: [], n: [], c: [], bi: [], bw: [], i: [] });
  // groups: separate solids that only overlap. Coarser copies are used further away
  function build(groups, scales = [1, 1.9, 3.4, 6]) { return scales.map((s, l) => { const o = blank(); for (const g of groups) if (!g.upTo || l < g.upTo) surface(g, g.even ? 1 + (s - 1) * g.even : s, o); return o; }); }
  // Freeze a bent mesh into a new rest shape that follows one bone, or several through a map
  function bake(lods, B, bone, M) { return lods.map(d => { const o = blank(), n = d.p.length / 3; for (let i = 0; i < n; i++) { const p = [0, 0, 0], q = [0, 0, 0], a = [d.p[i * 3], d.p[i * 3 + 1], d.p[i * 3 + 2]], b = [d.n[i * 3], d.n[i * 3 + 1], d.n[i * 3 + 2]]; for (let j = 0; j < 4; j++) { const w = d.bw[i * 4 + j] / 255; if (!w) continue; const m = B[d.bi[i * 4 + j]], r = xfPt(m, a); for (let k = 0; k < 3; k++) { p[k] += r[k] * w; q[k] += (m[k] * b[0] + m[3 + k] * b[1] + m[6 + k] * b[2]) * w; } } const P = M ? xfPt(M, p) : p, Q = V.norm(M ? V.sub(xfPt(M, q), [M[9], M[10], M[11]]) : q); o.p.push(...P); o.n.push(...Q); } o.c = d.c; o.i = d.i; o.bi = new Uint8Array(n * 4).fill(bone); o.bw = new Uint8Array(n * 4).map((_, i) => i % 4 ? 0 : 255); return o; }); }
  const join = (...L) => L[0].map((_, l) => { const o = blank(); for (const M of L) { const d = M[min(l, M.length - 1)], b = o.p.length / 3; for (const k of ['p', 'n', 'c', 'bi', 'bw']) for (let i = 0; i < d[k].length; i++) o[k].push(d[k][i]); for (let i = 0; i < d.i.length; i++) o.i.push(d.i[i] + b); } return o; });
  // ready for the graphics card
  function pack(d) { const N = d.p.length / 3, buf = new ArrayBuffer(N * 36), F = new Float32Array(buf), U = new Uint8Array(buf); for (let i = 0; i < N; i++) { const k = i * 9, q = i * 36; for (let j = 0; j < 3; j++) { F[k + j] = d.p[i * 3 + j]; F[k + 3 + j] = d.n[i * 3 + j]; } for (let j = 0; j < 4; j++) { U[q + 24 + j] = d.c[i * 4 + j]; U[q + 28 + j] = d.bi[i * 4 + j]; U[q + 32 + j] = d.bw[i * 4 + j]; } } return { buf, N, i: N < 65536 ? new Uint16Array(d.i) : new Uint32Array(d.i) }; }
  const tris = L => L.map(d => [d.p.length / 3, d.i.length / 3]);
  return { noise, ridge, cap, ell, box, loft, build, bake, join, tris, blank, pack, surface };
})();

// undo a transform that only turns and moves
const xfInv = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8], -(m[0] * m[9] + m[1] * m[10] + m[2] * m[11]), -(m[3] * m[9] + m[4] * m[10] + m[5] * m[11]), -(m[6] * m[9] + m[7] * m[10] + m[8] * m[11])];

// ---------- people ----------
const JOBS = {}, LOOKS = {}; // how to make each model, by name; and how named people look
const People = (() => {
  const { noise, ridge, cap, ell, box, loft, build, bake, join } = Sculpt, sg = [-1, 1], M = MAT;
  // Bones: 0 pelvis 1 chest 2 neck 3 head 4 jaw 5/6 upper arms 7/8 forearms 9/10 hands 11/12 thighs 13/14 shins 15/16 feet 17 lids (left, then right)
  const HE = [0, 1.63, -.035], PE = [0, .94, 0], NE = [0, 1.44, 0], q7 = Math.SQRT1_2, side = s => ({ s: [s * .185, 1.385, .005], e: [s * (.185 + .28 * q7), 1.385 - .28 * q7, .005], h: [s * (.185 + .55 * q7), 1.385 - .55 * q7, .005], i: [s * .095, .93, 0], k: [s * .10, .50, -.005], f: [s * .105, .05, .012] }), J0 = [side(-1), side(1)];
  const SEG = { 0: [[-.07, .92, 0], [.07, .92, 0], .10], 1: [[0, 1.16, .0], [0, 1.40, 0], .13], 2: [[0, 1.46, .01], [0, 1.54, -.01], .05], 3: [[0, 1.60, -.01], [0, 1.70, 0], .06] };
  J0.forEach((j, n) => { SEG[5 + n] = [j.s, j.e, .05]; SEG[7 + n] = [j.e, j.h, .04]; SEG[9 + n] = [j.h, V.add(j.h, V.norm(V.sub(j.h, j.e)), .1), .035]; SEG[11 + n] = [j.i, j.k, .075]; SEG[13 + n] = [j.k, j.f, .05]; SEG[15 + n] = [[j.f[0], .03, .0], [j.f[0], .03, -.12], .04]; });

  // ----- heads -----
  const EX = .0318, EZ = -.0745, ER = .0122;
  function head(F) {
    if (!F.skin) F = { ...F, skin: [.5, .34, .26] };     const o = HE, A = (x, y, z) => [x, y + o[1], z + o[2]], S = { m: M.SKIN, col: F.skin, b: [3] }, w = F.w || 1, f = F.fem || 0, jw = (F.jaw || 1) * (1 - .09 * f), nl = F.nose || 1, lp = F.lip || 1, age = F.age || 0, fat = F.fat || 0, mask = F.mask, br = (F.brow === undefined ? 1 : F.brow) * (1 - .75 * f), P = [];
    P.push(ell(A(0, .034, .010), [.0755 * w, .083, .096], S));
    const FL = [[0, .017 * jw, .012, 0, -.066], [.10, .0320 * jw, .021, 0, -.064], [.24, .0470 * jw, .033, 0, -.052], [.40, .0545 * jw + fat * .004, .042, 0, -.044], [.58, .0600 * w + fat * .004, .0445, 0, -.0405], [.76, .0655 * w, .044, 0, -.040], [1, .069 * w, .046, 0, -.042]]; // chin to forehead
    P.push(loft(A(0, -.112, 0), A(0, .045, 0), [0, 0, 1], FL.map(r => [...r, 2.25]), { ...S, k: .022, round: .012 }));
    for (const s of sg) {
      P.push(ell(A(s * .049 * w, -.016, -.056), [.019, .0125, .022], { ...S, k: .020, rot: [s * -.5, 0, 0] })); // cheekbones
      P.push(ell(A(s * (.037 + fat * .004), -.047, -.062), [.016 + fat * .008, .020 + fat * .006, .016 + fat * .004], { ...S, k: .022 })); // cheeks
      P.push(cap(A(s * .0545 * jw, -.052, -.010), A(s * .022 * jw, -.099, -.070), .0105, .0105, { ...S, k: .022 })); // jaw line
      P.push(cap(A(s * .010, .0165, -.0835 - .002 * br), A(s * .046 * w, .0165, -.0665), .0065 + .0022 * br, .006, { ...S, k: .014 })); // brow
    }
    P.push(ell(A(0, -.094, -.080), [.019 * (1 - .25 * f), .013, .0125 * (F.chin || 1)], { ...S, k: .018 })); P.push(ell(A(0, -.060, -.073), [.030, .024, .0225], { ...S, k: .020 }));
    if (!mask || mask === 'eyes') {
      for (const s of sg) P.push(ell(A(s * EX, .0005, -.092), [.0172, .0112, .0140], { sub: 1, k: .013, b: [3] })); // sockets
      for (const s of sg) {
        P.push(ell(A(s * EX, 0, EZ), [.0143, .0137, .0137], { ...S, k: .0035, b: [3] })); // lids
        P.push({ d: (x, y, z) => { const X = (x - s * EX) / .0150, Y = y - o[1] + .0008, h = X * X < 1 ? (Y > 0 ? .0047 - .0006 * age : .0035) * (1 - X * X) ** .8 + .0002 : 0; const d = ab2(Y) - h; return max(d, (z - o[2]) - EZ + .0035, ab2(X) > 1 ? (ab2(X) - 1) * .015 : -1, hypot(x - s * EX, y - o[1], z - o[2] - EZ) - .0149); }, c: A(s * EX, 0, -.09), r: .02, sub: 1, k: .0006, b: [3] });
      }
      // nose
      P.push(cap(A(0, .008, -.0845), A(0, -.030, -.1045 - .004 * (nl - 1)), .0062, .0078 * (F.nw || 1), { ...S, k: .011 })); P.push(ell(A(0, -.0345, -.1065 - .006 * (nl - 1)), [.0098 * (F.nw || 1) * (1 - .12 * f), .0085, .0095], { ...S, k: .011 }));
      for (const s of sg) P.push(ell(A(s * .0122 * (F.nw || 1), -.0395, -.0960), [.0062, .0065, .0088], { ...S, k: .0055 }));
      for (const s of sg) P.push(ell(A(s * .0058 * (F.nw || 1), -.0455, -.1010), [.0030, .0036, .0048], { sub: 1, k: .002, b: [3], mark: .0008, m: M.SKIN, col: V.mul(F.skin, .12) }));
    } else P.push(cap(A(0, .008, -.084), A(0, -.034, -.104), .009, .0125, { ...S, k: .014 }));
    if (!mask) {
      const lc = F.lips || [F.skin[0] * .86, F.skin[1] * .66, F.skin[2] * .64], LP = { ...S, col: lc, k: .0032 }, my = -.0640;
      for (const s of sg) { P.push(cap(A(s * .0038, my + .0034, -.0958), A(s * .0235, my + .0002, -.0856), .0040 * lp, .0018, LP)); P.push(cap(A(0, my - .0048, -.0945), A(s * .0200, my - .0012, -.0866), .0054 * lp, .0022, { ...LP, b: [3, 4] })); }
      P.push(cap(A(0, my + .0030, -.0955), A(0, my + .0031, -.0954), .0033 * lp, .0033 * lp, LP));
      for (const s of sg) P.push(cap(A(0, my - .0002, -.1010), A(s * .0255, my - .0008, -.0872), .0010, .0007, { sub: 1, k: .0016, b: [3], mark: .0009, m: M.SKIN, col: V.mul(lc, .16) }));
      P.push(cap(A(0, -.0475, -.0990), A(0, -.0565, -.0985), .0020, .0026, { sub: 1, k: .006, b: [3] })); // philtrum
      P.push(ell(A(0, -.0785, -.0985), [.018, .0052, .0065], { sub: 1, k: .010, b: [3] })); // under the lip
      if (age > .3) for (const s of sg) P.push(cap(A(s * .0185, -.042, -.0935), A(s * .0305, -.066, -.0835), .0012 + .0008 * age, .0010, { sub: 1, k: .007, b: [3] })); // folds beside the mouth
    }
    for (const s of sg) { // ears
      const e = { ...S, rot: [s * .35, -.18, s * -.10] }; if (F.noEars) break; P.push(ell(A(s * .0775 * w, -.003, .016), [.0085, .0305, .0180], { ...e, k: .004 })); P.push(ell(A(s * .0865 * w, .004, .013), [.0085, .0225, .0120], { ...e, sub: 1, k: .003 })); P.push(ell(A(s * .0745 * w, -.004, .002), [.004, .006, .004], { ...S, k: .005 }));
    }
    // neck
    const nk = (mask ? .058 : .052) * (1 - .14 * f) + fat * .004; P.push(loft(A(0, -.235, .046), A(0, -.030, .018), [0, 0, 1], [[0, nk * 1.45, nk * 1.15], [.22, nk * 1.12, nk * 1.05], [.5, nk, nk * 1.0], [.8, nk * 1.0, nk * 1.08], [1, nk * .98, nk * 1.05]], { ...S, k: .022, b: [1, 2, 3] }));
    for (const s of sg) P.push(cap(A(s * .056, -.050, .022), A(s * .014, -.205, -.006), .0085, .0075, { ...S, k: .020, b: [1, 2, 3] })); if (!f) P.push(ell(A(0, -.142, -.016), [.008, .013, .007], { ...S, k: .014, b: [2, 3] }));
    // colour of the skin, brows, beard, and what a mask covers
    const bc = F.browCol || V.mul(F.hairCol || [.08, .06, .05], .8), red = [1.10, .80, .76];
    const paint = (x, y, z, c, ny, nz, m) => {
      const X = x, Y = y - o[1], Z = z - o[2], ax = ab2(X);
      if (mask) { const open = mask === 'eyes' && Y > -.020 && Y < .027 && Z < -.030 + ax * .1; if (!open) { c[0] = F.cloth[0]; c[1] = F.cloth[1]; c[2] = F.cloth[2]; return M.WEB; } }
      if (c[0] < F.skin[0] * .5) return; const nzs = noise(X * 60, Y * 60, Z * 60);
      const bl = exp(-((ax - .042) ** 2 + (Y + .030) ** 2) / .00032) * .55 + exp(-((X) ** 2 + (Y + .036) ** 2 + (Z + .108) ** 2) / .00016) * .5 + (ax > .070 && Y < .03 ? .35 : 0); for (let i = 0; i < 3; i++) c[i] *= 1 + (red[i] - 1) * bl * (F.blush === undefined ? 1 : F.blush) + nzs * .03;
      if (Z < -.05 && ax < .052 && ax > .012) { const e = hypot((ax - EX) / .022, (Y + .009) / .009); if (e < 1) { const k = (1 - e) * (.10 + .16 * age); c[0] *= 1 - k; c[1] *= 1 - k * 1.2; c[2] *= 1 - k * .9; } }
      if (Z < -.055 && Y > 0 && Y < .035) { const t = (ax - .010) / .040, yb = .0185 + .0055 * sin(clamp(t) * 2.2) - .006 * t * t, hh = (.0042 - .0022 * t) * (F.browW || 1); if (t > -.05 && t < 1.02) { const d = ab2(Y - yb) / hh, st = noise(X * 420, Y * 160, 3) * .35; const k = clamp((1.15 - d + st) * 1.4) * .88; for (let i = 0; i < 3; i++) c[i] = lerp(c[i], bc[i], k); } }
      if (Z < -.066) { const dx = (ax - EX) / .0158, dy = Y - .0052 * (1 - dx * dx); if (dx * dx < 1 && ab2(dy) < .0016) { const k = .75 * (1 - ab2(dy) / .0016); c[0] *= 1 - k; c[1] *= 1 - k; c[2] *= 1 - k; } }
      const sb = F.stubble || 0; if (sb > 0 && (m === M.SKIN)) { const reg = clamp((-.030 - Y + (Z + .06) * .35) / .012) * clamp((.02 - Z) / .015) * clamp((Y + .150) / .03) * (1 - clamp((.013 - hypot(ax * .55, Y + .064)) / .003)) * clamp(1.6 - hypot(ax - .036, Y + .030) / .012 * -1 - 1.4); if (reg > 0) { const g = sb * reg * (.72 + .5 * noise(X * 500, Y * 500, Z * 500)), h = F.beardCol || V.mul(F.hairCol || [.08, .06, .05], .9); for (let i = 0; i < 3; i++) c[i] = lerp(c[i], h[i], clamp(g)); } }
    };
    const weights = (x, y, z, p) => {
      const X = ab2(x), Y = y - o[1], Z = z - o[2]; if (Y < -.112 || (p.b.length === 3)) { const t = smooth((Y + .235) / .05), u = smooth((Y + .18) / .12); return [[1, 1 - t], [2, t * (1 - u)], [3, t * u]]; }
      const ex = X - EX, ey = Y, ez = Z - EZ, r = hypot(ex, ey, ez); if (!mask && r < .0172 && ez < .002 && ey > -.0008) { const a = atan2(ey, -ez), k = clamp((1.15 - a) / .75) * clamp((.0172 - r) / .0022); if (k > .02) return [[17, k], [3, 1 - k]]; }
      const jw2 = smooth((-.0640 - Y) / .0012) * smooth((.015 - Z) / .04) * (Y < -.0640 ? smooth((-.0600 - Y) / .012 * (X > .024 ? .8 : 1) + (X < .024 ? .5 : 0)) : 0); return jw2 > .02 ? [[4, jw2], [3, 1 - jw2]] : [[3, 1]];
    };
    return { cell: mask ? .0048 : .0027, eps: .0012, prims: P, paint, weights, bones: SEG, lo: A(-.2, -.225, -.2), hi: A(.2, .2, .2) };
  }
  const ab2 = Math.abs;
  // Eyeballs: white, iris and pupil as rings, with a clear bulge
  function eyes(F) {
    const ic = F.eye || [.13, .08, .04], mk = seg => { const o = Sculpt.blank(); for (const s of sg) { const b = o.p.length / 3, rings = [[0, [.004, .004, .004]], [.155, [.004, .004, .004]], [.175, V.mul(ic, .7)], [.28, V.mul(ic, 1.25)], [.40, V.mul(ic, .75)], [.455, V.mul(ic, .22)], [.50, [.36, .33, .31]], [.85, [.42, .38, .36]], [1.25, [.50, .36, .33]], [1.7, [.4, .2, .18]]];
      for (const [a, c] of rings) for (let i = 0; i < seg; i++) { const t = i / seg * 2 * PI, n = [sin(a) * cos(t), sin(a) * sin(t), -cos(a)], r = ER * (a < .46 ? 1.035 : 1), j = a > .18 && a < .44 ? .8 + .4 * ((i * 7 % 5) / 5) : 1; o.p.push(s * EX + n[0] * r + HE[0], n[1] * r + HE[1], EZ + n[2] * r + HE[2]); o.n.push(...n); for (const v of c) o.c.push(Math.round(sq2(v * j) * 255)); o.c.push(M.EYE); o.bi.push(18 + (s > 0 ? 1 : 0), 0, 0, 0); o.bw.push(255, 0, 0, 0); }
      for (let q = 0; q < rings.length - 1; q++) for (let i = 0; i < seg; i++) { const k = (i + 1) % seg, A = b + q * seg + i, B = b + q * seg + k, C = A + seg, D = B + seg; o.i.push(A, C, B, B, C, D); } } return o; }; return [mk(24), mk(12), mk(8), Sculpt.blank()];
  }
  const sq2 = v => sqrt(clamp(v));
  // ----- hair -----
  function hair(F) {
    const st = F.hair, o = HE, A = (x, y, z) => [x, y + o[1], z + o[2]], c = F.hairCol || [.08, .06, .05], S = { m: M.HAIR, col: c, b: [3] }, P = [], w = F.w || 1; if (!st || st === 'bald') return null;
    const t = { buzz: .0030, short: .0085, side: .013, bun: .0075, bob: .014, long: .014, curly: .020, slick: .009, pony: .0075 }[st] || .009, strand = (a, f, q = 1) => (x, y, z) => { const an = atan2(x, -(z - o[2]) + .02) * .09; return a * (noise(an * f * 2.2 * q, (y - o[1]) * f * .35, z * f * .3) + .6 * noise(an * f * 5 * q, (y - o[1]) * f * .6, z * f * .5 + 9)); };
    const cut = (x, y, z) => { const Y = y - o[1], Z = z - o[2], X = ab2(x); const hl = .072 - .10 * max(0, X - .030) - (F.fem ? .004 : 0) + .05 * max(0, -.02 - 0), side2 = Z < -.012 ? max(hl - Y, 0) : 0; const back = -.045 - Y, front = Z < -.030 ? hl - Y : Z < .004 ? lerp(.012, hl, clamp((.004 - Z) / .034)) - Y - .006 * (Z > -.02) : Z < .030 ? lerp(.012, .026, (Z - .004) / .026) - Y : lerp(.010, -.052, clamp((Z - .030) / .012)) - Y; return -front * .8; };
    const scalp = ell(A(0, .034, .010), [.0755 * w + t * .85, .083 + t, .096 + t], { ...S, disp: st === 'buzz' ? (x, y, z) => .0006 * noise(x * 700, y * 700, z * 700) : st === 'curly' ? (x, y, z) => .006 * noise(x * 75, y * 75, z * 75) + .003 * noise(x * 170, y * 170, z * 170) : strand(st === 'slick' ? .0018 : .0030, 95) }); P.push(scalp);
    P.push({ d: cut, c: A(0, 0, 0), r: .3, sub: 1, k: st === 'buzz' ? .003 : .010, b: [3] });
    const ls = strand(.0035, 80);
    if (st === 'side' || st === 'short') { const h = st === 'side' ? .011 : .006; P.push(cap(A(-.040, .096, -.066), A(.034, .104, -.070), .012 + h * .5, .014 + h * .5, { ...S, k: .022, disp: strand(.004, 110) })); P.push(cap(A(.030, .108, -.060), A(.020, .118, .030), .012 + h * .4, .012, { ...S, k: .03, disp: strand(.004, 110) })); }
    if (st === 'bun' || st === 'pony') P.push(ell(A(0, st === 'bun' ? .050 : .062, .122), st === 'bun' ? [.034, .031, .028] : [.020, .020, .020], { ...S, k: .012, disp: (x, y, z) => .003 * noise(atan2(x, y - o[1] - .05) * 5 + z * 60, z * 40, 2) })); if (st === 'pony') P.push(loft(A(0, .060, .126), A(0, -.130, .150), [0, 0, 1], [[0, .012, .012], [.3, .023, .020], [.7, .018, .016], [1, .006, .006]], { ...S, k: .01, disp: ls, b: [3] }));
    if (st === 'bob' || st === 'long') { const L = st === 'bob' ? -.085 : -.185; for (const s of sg) P.push(loft(A(s * .052, .085, -.020), A(s * (st === 'bob' ? .076 : .070), L, st === 'bob' ? .000 : .020), [0, 0, 1], [[0, .020, .038], [.35, .022, .050], [.75, .019, .044], [1, .010, .028]], { ...S, k: .016, disp: ls, round: .006 })); P.push(loft(A(0, .060, .070), A(0, L - .01, .078), [0, 0, 1], [[0, .062, .034], [.4, .070, .036], [.85, .066, .028], [1, .050, .014]], { ...S, k: .02, disp: ls, round: .006 })); P.push(cap(A(-.012, .112, -.040), A(.052, .070, -.074), .013, .010, { ...S, k: .018, disp: ls })); P.push(cap(A(-.014, .112, -.040), A(-.052, .060, -.070), .012, .009, { ...S, k: .018, disp: ls })); }
    return { cell: st === 'buzz' ? .0036 : .0034, eps: .0011, prims: P, bones: SEG };
  }
  function beard(F) { if (!F.beard) return null; const o = HE, A = (x, y, z) => [x, y + o[1], z + o[2]], c = F.beardCol || F.hairCol, S = { m: M.HAIR, col: c, b: [4], k: .012, disp: (x, y, z) => .0022 * noise(x * 240, (y - o[1]) * 90, z * 160) }, P = [], l = F.beard; for (const s of sg) { P.push(cap(A(s * .0600, -.022, -.022), A(s * .0530, -.060, -.034), .007, .012, S)); P.push(cap(A(s * .0530, -.060, -.034), A(s * .020, -.098 - .012 * l, -.076), .012, .0145, S)); P.push(cap(A(s * .004, -.0535, -.1000), A(s * .0270, -.0640, -.0880), .0040, .0034, { ...S, b: [3], k: .003 })); P.push(cap(A(s * .0275, -.064, -.0870), A(s * .019, -.092, -.0860), .0042, .010, S)); } P.push(ell(A(0, -.096 - .012 * l, -.0800), [.026, .017 + .014 * l, .0165], S)); return { cell: .0032, eps: .0011, prims: P, bones: SEG }; }

  // ----- clothes -----
  // creases gather where a sleeve or trouser leg bends
  const folds = (amp, f, spots) => (x, y, z) => { let a = .28; for (const [p, r, g] of spots) { const d = ((x < 0 ? -x : x) - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2; a += g * exp(-d / (r * r)); } const w = noise(x * 9, y * 9, z * 9) * .05, v = noise((x + w) * f, (y + w) * f * 1.9, (z - w) * f); return amp * a * (1 - 2 * ab2(v) * 1.1 + .5 * noise(x * f * 2.3 + 5, y * f * 4, z * f * 2.3)); };
  function trousers(o = {}) {
    const S = { m: o.m || M.CAMO, col: o.col || [1, 1, 1] }, P = [], fit = o.fit || 0, d = folds(o.amp || .0042, 13, [[[.10, .50, 0], .12, 1.0], [[.06, .86, 0], .10, .9], [[.10, .17, 0], .10, 1.1]]);
    P.push(loft([0, .79, .008], [0, 1.04, 0], [0, 0, 1], [[0, .135, .098, 0, .012, 2.5], [.3, .168, .122, 0, .012, 2.5], [.6, .164, .118, 0, .006, 2.4], [1, .148, .108, 0, 0, 2.3]], { ...S, b: [0, 11, 12], disp: d, round: .03 }));
    for (const s of sg) { const j = J0[(s + 1) / 2], b = [0, 12 - (s < 0), 14 - (s < 0)], z = fit * .006;
      P.push(loft([s * .088, .915, .004], j.k, [0, 0, 1], [[0, .088, .104], [.25, .086 - z, .098 - z], [.6, .076 - z, .084 - z], [.88, .066 - z, .070 - z], [1, .066 - z, .070 - z]], { ...S, b, k: .025, disp: d, round: .03 }));
      P.push(loft(V.add(j.k, [0, .03, 0]), [j.f[0], o.long ? .045 : .16, o.long ? .0 : .010], [0, 0, 1], o.long ? [[0, .066 - z, .070 - z], [.3, .062 - z, .068 - z, 0, .006], [.7, .056 - z, .062 - z, 0, .002], [1, .056, .066, 0, -.006]] : [[0, .066, .070], [.3, .066, .073, 0, .008], [.65, .062, .068, 0, .006], [.88, .067, .071, 0, 0], [1, .056, .060]], { ...S, b, k: .02, disp: d, round: o.long ? .004 : .02 })); }
    return { cell: .0135, eps: .006, prims: P, bones: SEG, s: .022, paint: o.paint };
  }
  function jacket(o = {}) {
    const S = { m: o.m || M.CAMO, col: o.col || [1, 1, 1] }, P = [], f = o.fem ? 1 : 0, d = folds(o.amp || .004, 13, [[[.383, 1.187, 0], .10, 1.1], [[.16, 1.33, 0], .09, .7], [[0, 1.05, 0], .12, .5]]), lo = o.hem || .90, t = v => (v - lo) / (1.475 - lo), w = 1 - .07 * f, th = o.thick || 0, R = [];
    if (lo < .88) R.push([0, .178 + (o.flare || 0), .132 + (o.flare || 0) * .7, 0, .010, 2.4]); R.push([max(0, t(.90)), .170 + th, .126 + th, 0, .008, 2.5]); R.push([t(1.04), (.152 - .016 * f) + th, .112 + th, 0, .002, 2.4], [t(1.17), .160 * w + th, .118 + th, 0, -.002, 2.4], [t(1.28), .176 * w + th, .126 + th, 0, -.006, 2.5], [t(1.36), .172 * w + th, .116 + th, 0, .000, 2.5], [t(1.425), .128 * w + th * .6, .088 + th * .6, 0, .010, 2.2], [1, .078, .070, 0, .016, 2]);
    const tb = lo < .88 ? [0, 1, 11, 12] : [0, 1]; P.push(loft([0, lo, 0], [0, 1.475, 0], [0, 0, 1], R, { ...S, b: tb, disp: d, round: .006 }));
    if (f) for (const s of sg) P.push(ell([s * .068, 1.265, -.098], [.058, .056, .048], { ...S, b: [1], k: .04, disp: d }));
    for (const s of sg) { const n = (s + 1) / 2, j = J0[n], a = .92 - .1 * f, u = V.norm(V.sub(j.h, j.e));
      P.push(ell([s * .163 * w, 1.378, .004], [.066 * w + th, .060 + th, .066 + th], { ...S, b: [1, 5 + n], k: .035, disp: d })); P.push(cap([s * .06, 1.445, .020], [s * .16 * w, 1.405, .010], .030, .034, { ...S, b: [1], k: .04 }));
      P.push(loft(V.add(j.s, [s * -.012, .004, 0]), j.e, [0, 0, 1], [[0, .060 * a + th, .064 * a + th], [.35, .056 * a + th, .062 * a + th], [.8, .049 * a + th, .052 * a + th], [1, .049 * a + th, .051 * a + th]], { ...S, b: [1, 5 + n, 7 + n], k: .025, disp: d, round: .02 }));
      P.push(loft(V.add(j.e, u, -.02), V.add(j.h, u, o.cuff === undefined ? -.015 : o.cuff), [0, 0, 1], [[0, .049 * a + th, .051 * a + th], [.3, .050 * a + th, .050 * a + th], [.75, .042 * a + th, .041 * a + th], [1, .037 * a + th, .035 * a + th]], { ...S, b: [5 + n, 7 + n], k: .02, disp: d, round: .004 })); }
    if (o.more) o.more(P, S); return { cell: .0130, eps: .005, prims: P, bones: SEG, s: .022, paint: o.paint };
  }
  function boots(o = {}) {
    const c = o.col || [.050, .040, .032], S = { m: M.LEATHER, col: c }, P = [], lace = (x, y, z) => z < -.02 && y > .05 ? -.0022 * ridge(sin(y * 190) * .5) : 0;
    for (const s of sg) { const x = J0[0].f[0] * -s, b = [13 + (s > 0), 15 + (s > 0)].map(Number), F = { ...S, b: [b[1]] }, z0 = .012;
      if (!o.low) P.push(loft([x, .065, z0], [x, .235, .012], [0, 0, 1], [[0, .044, .054], [.35, .045, .053], [.8, .056, .061], [1, .058, .062]], { ...S, b, k: .02, disp: lace, round: .006 }));
      P.push(loft([x, .048, z0 + .060], [x + s * .012, .036, z0 - .205], [0, 1, 0], [[0, .026, .030], [.15, .037, .040, 0, .004], [.4, .040, .044, 0, .012], [.65, .046, .034, 0, .002], [.88, .044, .027, 0, 0], [1, .028, .019, 0, 0]], { ...F, k: .022, disp: lace, round: .014 }));
      P.push(loft([x, .010, z0 + .066], [x + s * .012, .010, z0 - .212], [0, 1, 0], [[0, .030, .011, 0, 0, 3], [.15, .040, .011, 0, 0, 3], [.4, .039, .011, 0, 0, 3], [.7, .050, .011, 0, 0, 3], [.9, .046, .011, 0, 0, 3], [1, .030, .011, 0, 0, 3]], { ...F, col: [.018, .018, .018], m: M.POLY, round: .004, disp: (x, y, z) => ab2(((z * 55) % 1 + 1) % 1 - .5) < .16 && y < .012 ? .003 : 0 })); }
    return { cell: .0075, eps: .003, prims: P, bones: SEG, s: .014 };
  }

  // ----- the body's posture: joints in, bone matrices out -----
  const frame = (a, b, back, at) => { const y = V.norm(V.sub(a, b)); let z = V.add(back, y, -V.dot(back, y)); if (V.len(z) < .02) z = abs(y[1]) < .9 ? V.cross([0, 1, 0], y) : [0, 0, 1]; z = V.norm(z); const x = V.cross(y, z); return [...x, ...y, ...z, ...(at || a)]; };
  const bend = (a, m, b, hint, sgn) => { const ab_ = V.sub(b, a), l = V.dot(ab_, ab_) || 1e-6, t = V.dot(V.sub(m, a), ab_) / l; return V.add(V.mul(V.sub(m, V.add(a, ab_, t)), sgn * 12), hint, .6); };
  const handFrame = (h, e, out) => { const z = V.norm(V.sub(e, h)); let y = V.add(out, z, -V.dot(out, z)); if (V.len(y) < .05) y = V.cross(z, [z[1], z[2], z[0]]); y = V.norm(y); return [...V.cross(y, z), ...y, ...z, ...h]; };
  // where the hands go on a weapon, relative to it (wrists; right, then left under the fore-end, or round an upright grip)
  const HOLD = { r: [0, -.94, -.342, 1, 0, 0, 0, -.342, .94, .031, -.070, .101], l: (y, z) => [-.72, 0, -.694, 0, -1, 0, -.694, 0, .72, -.046, y - .027, z + .050], v: (y, z) => [0, .97, -.24, -1, 0, 0, 0, .24, .97, -.030, y - .017, z + .068], at: { rifle: [.008, -.330], smg: [-.020, -.185], shotgun: [-.014, -.335], marksman: [.008, -.335], launcher: [.020, -.230], smartr: [.004, -.270], pistol: [-.055, .030], smartp: [-.055, .030], minigun: [-.02, -.3] } };
  // J: joints as in Soldier.pose. o: {f: facing of the hips, head: 3x4 of the head, foot: [l,r] directions, hand: [l,r] 3x4, jaw, lid, look}
  function rig(J, o) {
    const rt = V.norm(V.sub(J.sR, J.sL)), up = V.norm(V.sub(J.ne, J.pe)), hr = V.norm(V.sub(J.iR, J.iL)), f = o.f || V.cross(up, rt), B = [];
    { const bk = V.norm(V.cross(hr, up)), x = V.cross(up, bk); B[0] = [...x, ...up, ...bk, ...J.pe]; } { const bk = V.norm(V.cross(rt, up)), x = V.cross(up, bk); B[1] = [...x, ...up, ...bk, ...J.ne]; }
    B[3] = o.head; B[2] = (() => { const y = V.norm(V.sub(J.he, J.ne)), z0 = V.norm(V.add([B[1][6], B[1][7], B[1][8]], [o.head[6], o.head[7], o.head[8]])); return frame(J.he, J.ne, z0, J.ne); })();
    B[4] = xfMul(xfMul(o.head, xf(0, -.010, -.005, 0, -(o.jaw || 0) * .12)), xf(0, .010, .005)); B[17] = xfMul(xfMul(o.head, xf(0, 0, EZ, 0, (o.lid || 0) * -.62)), xf(0, 0, -EZ)); const lk = o.look || [0, 0]; for (let i = 0; i < 2; i++) B[18 + i] = xfMul(xfMul(o.head, xf((i ? 1 : -1) * EX, 0, EZ, lk[0], lk[1])), xf((i ? -1 : 1) * EX, 0, -EZ));
    [['L', 0, -1], ['R', 1, 1]].forEach(([q, n, s]) => {
      const a = J['s' + q], e = J['e' + q], h = J['h' + q], i = J['i' + q], k = J['k' + q], ft = J['f' + q], pa = bend(a, e, h, [B[1][6] * .5, B[1][7] * .5 - .3, B[1][8] * .5], 1), pl = bend(i, k, ft, [B[0][6], B[0][7], B[0][8]], -1);
      B[5 + n] = frame(a, e, pa); B[7 + n] = frame(e, h, pa); B[11 + n] = frame(i, k, pl); B[13 + n] = frame(k, ft, pl); B[9 + n] = o.hand && o.hand[n] ? [...o.hand[n].slice(0, 9), ...h] : handFrame(h, e, V.mul(rt, s));
      const sh = V.norm(V.sub(k, ft)), fd = o.foot ? o.foot[n] : V.norm(V.add(f, sh, -V.dot(f, sh) * .55)); B[15 + n] = (() => { const z = V.mul(V.norm(fd), -1), x = V.norm(V.cross(sh, z)), y = V.cross(z, x); return [...x, ...y, ...z, ...ft]; })();
    });
    for (let i = 0; i < 20; i++) B[i] = xfMul(B[i], INV[i]); return B;
  }
  // ----- what soldiers carry -----
  const hp = (x, y, z) => [x, y + HE[1], z + HE[2]];
  function helmet(o) {
    const col = o.col, S = { m: o.m || M.POLY, col, b: [3] }, cut = { d: (x, y, z) => { const Y = y - HE[1], Z = z - HE[2], l = Z < -.06 ? .050 : Z < -.02 ? lerp(.050, .036, (Z + .06) / .04) : Z < .045 ? .036 : lerp(.036, -.030, clamp((Z - .045) / .03)); return (Y - l) * .8; }, c: hp(0, 0, 0), r: .4, sub: 1, k: .004, b: [3] };
    const G = [{ cell: .0055, eps: .002, bones: SEG, prims: [ell(hp(0, .046, .010), [.0985, .0930, .1200], { ...S, disp: o.m === M.CAMO ? (x, y, z) => .0012 * noise(x * 45, y * 45, z * 45) : null }), cut] }];
    const D = [], K = { m: M.POLY, col: [.022, .022, .022], b: [3] }; for (const s of sg) { D.push(box(hp(s * .0985, .057, .012), [.0050, .0095, .048], .003, K)); D.push(cap(hp(s * .080, .035, -.030), hp(s * .030, -.112, -.052), .0038, .0038, { ...K, m: M.WEB })); D.push(cap(hp(s * .086, .030, .040), hp(s * .070, -.050, .000), .0036, .0036, { ...K, m: M.WEB })); } D.push(box(hp(0, .0860, -.1010), [.0200, .0200, .0060], .003, { ...K, rot: [0, .42, 0] })); D.push(box(hp(0, .0900, -.1060), [.0090, .0120, .0065], .002, { ...K, m: M.GUN, col: [.10, .10, .10], rot: [0, .42, 0] })); D.push(box(hp(0, .075, .1240), [.034, .020, .014], .006, { ...K, m: M.WEB, col: V.mul(col, .7) }));
    if (o.cups !== 0) for (const s of sg) { D.push(ell(hp(s * .0900, -.004, .012), [.0210, .0380, .0300], { ...K, col: [.045, .047, .040] })); D.push(box(hp(s * .1040, -.004, .012), [.0040, .020, .014], .003, K)); } D.push(cap(hp(-.094, -.022, -.002), hp(-.052, -.064, -.094), .0022, .0020, K), ell(hp(-.046, -.0655, -.097), [.0085, .0060, .0060], K)); G.push({ cell: .0050, eps: .002, bones: SEG, prims: D }); return G;
  }
  const goggles = c => [{ cell: .0048, eps: .0018, bones: SEG, prims: [ell(hp(0, .002, -.060), [.0790, .0330, .0440], { m: M.POLY, col: [.022, .022, .022], b: [3] }), loft(hp(0, -.013, .006), hp(0, .015, .006), [0, 0, 1], [[0, .0830, .098, 0, 0], [1, .0830, .098, 0, 0]], { m: M.WEB, col: [.03, .03, .03], b: [3] })] }, { cell: .0042, eps: .0016, bones: SEG, prims: [ell(hp(0, .0025, -.066), [.0700, .0265, .0430], { m: M.EYE, col: c, b: [3] })] }];
  const gasmask = c => [{ cell: .0046, eps: .0018, bones: SEG, prims: [ell(hp(0, -.010, -.050), [.0720, .0820, .0560], { m: M.POLY, col: [.030, .031, .030], b: [3] }), ell(hp(0, -.056, -.092), [.0300, .0260, .0250], { m: M.POLY, col: [.030, .031, .030], b: [3], k: .012 }), loft(hp(0, -.058, -.100), hp(0, -.060, -.128), [0, 1, 0], [[0, .0200, .0200], [.5, .0220, .0220], [.55, .0190, .0190], [1, .0190, .0190]], { m: M.POLY, col: [.05, .05, .05], b: [3], k: .002 }), ...sg.map(s => loft(hp(s * .0420, -.058, -.078), hp(s * .0780, -.072, -.106), [0, 1, 0], [[0, .0280, .0280], [.25, .0320, .0320], [.9, .0320, .0320], [1, .0270, .0270]], { m: M.POLY, col: [.065, .070, .055], b: [3], k: .003, disp: (x, y, z) => .0012 * ridge((((x * s + z * -1) * 90) % 1) - .5) })), ...sg.map(s => ell(hp(s * .0330, .006, -.089), [.0300, .0270, .0160], { m: M.POLY, col: [.05, .05, .05], b: [3], k: .004, rot: [s * -.35, 0, 0] }))] }, { cell: .0040, eps: .0016, bones: SEG, prims: sg.map(s => ell(hp(s * .0335, .006, -.0945), [.0235, .0205, .0130], { m: M.EYE, col: c, b: [3], rot: [s * -.35, 0, 0] })) }];
  const molle = (x, y, z) => { const t = ((y * 26) % 1 + 1) % 1; return t < .62 ? -.0014 : .0012; };
  function vest(o = {}) {
    const c = o.col || [.10, .095, .075], dk = V.mul(c, .62), W = { m: M.WEB, col: c, b: [1] }, hv = o.heavy ? 1 : 0, P = [], Q = [], R = [];
    P.push(loft([0, 1.085, 0], [0, 1.365, 0], [0, 0, 1], [[0, .172, .134, 0, -.002, 2.6], [.5, .180, .144, 0, -.004, 2.7], [.8, .168, .146, 0, -.004, 2.8], [1, .132, .138, 0, -.002, 2.8]], { ...W, b: [0, 1], disp: molle, round: .006 }));
    P.push(box([0, 1.262, -.1450], [.128, .140, .0210 + hv * .006], .014, { ...W, k: .004, disp: molle })); P.push(box([0, 1.275, .1400], [.130, .145, .0190 + hv * .006], .014, { ...W, k: .004, disp: molle })); for (const s of sg) { P.push(cap([s * .088, 1.385, -.128], [s * .098, 1.452, -.030], .0175, .0190, { ...W, k: .006 })); P.push(cap([s * .098, 1.452, -.030], [s * .092, 1.400, .130], .0190, .0175, { ...W, k: .006 })); P.push(box([s * .096, 1.458, -.012], [.026, .014, .034], .010, { ...W, col: dk, k: .004 })); }
    const G = [{ cell: .0088, eps: .0030, bones: SEG, prims: P, s: .03 }];
    for (const x of [-.082, 0, .082]) { Q.push(box([x, 1.168, -.1840 - hv * .006], [.0360, .0660, .0190], .009, { ...W })); Q.push(box([x, 1.215, -.1870 - hv * .006], [.0375, .0220, .0205], .007, { ...W, col: V.mul(c, .85) })); Q.push(box([x, 1.196, -.2085 - hv * .006], [.0070, .0130, .0022], .002, { ...W, col: dk })); }
    Q.push(box([.045, 1.336, -.1745 - hv * .006], [.0580, .0300, .0120], .006, { ...W, col: V.mul(c, .9) })); Q.push(box([-.070, 1.340, -.1700 - hv * .006], [.0330, .0200, .0035], .003, { ...W, col: dk })); Q.push(box([-.168, 1.210, -.070], [.0260, .0620, .0340], .009, { ...W, b: [1], rot: [.5, 0, 0] })); Q.push(box([-.168, 1.262, -.070], [.0200, .0500, .0180], .005, { ...W, m: M.POLY, col: [.02, .02, .02], rot: [.5, 0, 0] })); Q.push(cap([-.172, 1.31, -.060], [-.176, 1.53, -.020], .0046, .0034, { ...W, m: M.POLY, col: [.016, .016, .016] }));
    if (o.pack) { Q.push(box([0, 1.265, .2100], [.118, .158, .0560], .030, { ...W, disp: folds(.003, 16, []) })); Q.push(box([0, 1.205, .2700], [.080, .070, .0220], .014, { ...W, col: V.mul(c, .9) })); for (const y of [1.19, 1.35]) Q.push(box([0, y, .214], [.1205, .0100, .0570], .006, { ...W, col: dk })); } else { Q.push(box([.055, 1.24, .170], [.048, .080, .020], .010, { ...W })); Q.push(box([-.062, 1.30, .168], [.040, .045, .016], .008, { ...W, col: V.mul(c, .85) })); }
    if (hv) { for (const s of sg) { P.push(ell([s * .205, 1.372, .002], [.076, .072, .080], { m: M.POLY, col: V.mul(c, .5), b: [5 + (s > 0 ? 1 : 0)], k: .002 })); } P.push(loft([0, 1.425, .010], [0, 1.500, .004], [0, 0, 1], [[0, .105, .096], [1, .084, .084]], { ...W, k: .006 })); P.push(box([0, .955, -.142], [.085, .085, .012], .010, { ...W, b: [0], disp: molle })); }
    G.push({ cell: .0066, eps: .0022, bones: SEG, prims: Q });
    // belt, holster, knee pads
    R.push(loft([0, .972, .004], [0, 1.026, .004], [0, 0, 1], [[0, .176, .130, 0, 0, 2.5], [1, .170, .126, 0, 0, 2.5]], { ...W, b: [0], col: dk, round: .004 })); R.push(box([0, 1.000, -.1300], [.0260, .0210, .0080], .004, { ...W, m: M.POLY, col: [.03, .03, .03], b: [0] })); for (const [x, z, w, r] of [[.145, -.085, .034, -.75], [-.145, -.085, .034, .75], [-.168, .050, .040, 1.9], [.110, .115, .038, -2.6]]) R.push(box([x, .985, z], [w, .046, .024], .010, { ...W, b: [0], rot: [r, 0, 0] }));
    const t = J0[1]; R.push(box([.196, .790, -.004], [.0210, .0780, .0400], .012, { ...W, m: M.POLY, col: [.026, .026, .026], b: [12] }), box([.206, .860, .010], [.0120, .0400, .0200], .006, { ...W, m: M.POLY, col: [.02, .02, .02], b: [12], rot: [0, -.3, 0] })); R.push(loft([t.i[0] + .003, .800, -.002], [t.i[0] + .003, .828, -.002], [0, 0, 1], [[0, .0900, .0980], [1, .0910, .0990]], { ...W, col: dk, b: [12], round: .003 }));
    for (const s of sg) { const x = J0[(s + 1) / 2].k[0], b = [13 + (s + 1) / 2]; R.push(ell([x, .497, -.052], [.0560, .0720, .0300], { ...W, m: M.POLY, col: V.mul(c, .55), b, k: 0 })); R.push(ell([x, .505, -.066], [.0360, .0440, .0230], { ...W, m: M.POLY, col: V.mul(c, .45), b, k: .004 })); R.push(loft([x, .455, .002], [x, .475, .002], [0, 0, 1], [[0, .0700, .0760], [1, .0710, .0760]], { ...W, col: dk, b, round: .003 })); }
    G.push({ cell: .0080, eps: .0026, bones: SEG, prims: R }); return G;
  }
  // hands frozen round a grip, fixed to the body's hand bones (whose own rest shape is the plain wrist frame)
  function gloves(o, pr, pl) { const R = build(Hands.sculpt(o, false), [1.7, 2.6, 4.2, 7]), L = build(Hands.sculpt(o, true), [1.7, 2.6, 4.2, 7]); return join(bake(R, Hands.pose(pr, false), 10, BIND[10]), bake(L, Hands.pose(pl, true), 9, BIND[9])); }
  const made = {}, once = (k, f) => made[k] || (made[k] = f());
  const common = () => once('common', () => join(build([jacket({ cuff: -.02 }), trousers(), boots()]), gloves({ glove: [.055, .050, .042] }, Hands.POSES.trigger, Hands.POSES.cup)));
  // ----- people without armour. L: {wear: suit | coat | bomber | waist | scrubs, coat, shirt, tie, leg, shoe, fem, + everything head() and hair() take} -----
  function outfit(L) {
    const F = M.FABRIC, w = L.wear || 'suit', f = L.fem ? 1 : 0, c = L.coat || [.08, .085, .10], sh = L.shirt || [.60, .60, .60], leg = L.leg || c, open = w === 'suit' || w === 'coat' || w === 'waist', G = [], hem = w === 'coat' ? .50 : w === 'suit' ? .80 : w === 'waist' ? .90 : .88;
    const vy = w === 'waist' ? 1.16 : w === 'coat' ? 1.10 : 1.13, edge = y => clamp((y - vy) / .30) * .078 + .002, sleeves = w === 'waist' ? sh : c;
    const J = jacket({ m: F, col: c, fem: f, hem, flare: w === 'coat' ? .045 : w === 'suit' ? .006 : 0, thick: w === 'bomber' ? .010 : w === 'coat' ? .007 : 0, amp: w === 'suit' || w === 'waist' ? .0026 : .0042, cuff: w === 'suit' || w === 'coat' ? -.030 : -.012, paint: (x, y, z, col, ny, nz) => { const X = ab2(x), arm = X > .20 + (y < 1.2 ? -.0 : .0) || (X > .175 && y < 1.36 && y > .9 && w !== 'coat'); if (w === 'waist' && X > .155 + (y > 1.36 ? .0 : .03)) { col[0] = sh[0]; col[1] = sh[1]; col[2] = sh[2]; } if (w === 'bomber' && z < 0 && X < .006) { col[0] = col[1] = col[2] = .25; return M.GUN; } if (w === 'bomber' && (y < .925 || (y > 1.44))) { for (let i = 0; i < 3; i++) col[i] *= .55; } if (open && z < -.05 && X < .0035 && y < vy) for (let i = 0; i < 3; i++) col[i] *= .35; } });
    if (open) { J.prims.push({ d: (x, y, z) => max((ab2(x) - edge(y)) * .95, vy - y, z + .02), c: [0, 1.3, -.1], r: .25, sub: 1, k: .003, b: [1] }); } J.cell = .0115; G.push(J);
    if (open) { const t = v => (v - 1.02) / .435, d = folds(.0018, 15, []); G.push({ cell: .0085, eps: .003, bones: SEG, prims: [loft([0, 1.02, -.008], [0, 1.455, 0], [0, 0, 1], [[0, .10, .100], [t(1.17), .11 - .012 * f, .111, 0, 0, 2.4], [t(1.28), .13 - .01 * f, .118, 0, -.002, 2.5], [t(1.36), .12, .108, 0, .004, 2.4], [1, .072, .066, 0, .012, 2]], { m: F, col: sh, b: [1], disp: d, round: .01 })] });
      if (w !== 'waist') for (const s of sg) { const tor = J.prims[0]; G.push({ cell: .0052, eps: .0026, bones: SEG, prims: [{ d: (x, y, z) => { const X = x * s, e = X - edge(y), wd = .034 * clamp((y - vy) / .16) * (y > 1.36 ? max(.2, 1 - (y - 1.36) / .14) : 1) + .004; return max(ab2(tor.d(x, y, z) - .0045) - .0055, -e - .002, e - wd - (y > 1.325 && y < 1.35 ? .010 : 0), vy - .01 - y, y - 1.462, z + .004); }, c: [s * .06, 1.3, -.08], r: .22, k: 0, m: F, col: V.mul(c, .86), b: [1] }] }); } }
    // collar, tie
    const C = []; if (open) { C.push({ d: (x, y, z) => { const r = hypot(x, (z - .012) * 1.02), R = .0655 - (y - 1.44) * .16; return max(ab2(r - R) - .0036, 1.428 - y - (z < 0 ? -.004 : 0), y - 1.478 + (z < -.02 ? .006 : 0), z < 0 ? .011 - ab2(x) - (y < 1.455 ? 0 : -.0) : -1) * .8; }, c: [0, 1.455, .01], r: .1, k: 0, m: F, col: V.mul(sh, 1.06), b: [1, 2] }); if (L.tie) { const T = { m: F, col: L.tie, b: [1] }; C.push(box([0, 1.437, -.0640], [.0130, .0135, .0090], .005, { ...T, rot: [0, .3, 0] })); const st = G[1].prims[0]; C.push({ d: (x, y, z) => max(ab2(st.d(x, y, z) - .004) - .0050, (ab2(x) - lerp(.0115, .0330, clamp((1.43 - y) / .32))) * .95, 1.06 - y, y - 1.434, z + .02), c: [0, 1.25, -.09], r: .2, k: 0, ...T }); } } else if (w === 'bomber') C.push({ d: (x, y, z) => { const r = hypot(x, z - .012), R = .0700 - (y - 1.44) * .10; return max(ab2(r - R) - .0055, 1.43 - y, y - 1.492, z < -.02 ? .010 - ab2(x) : -1) * .8; }, c: [0, 1.46, .01], r: .1, k: 0, m: F, col: V.mul(c, .55), b: [1, 2] });
    if (L.scarf) C.push({ d: (x, y, z) => hypot(hypot(x, (z - .008) * 1.05) - .070, (y - 1.470) * .75 + .012 * z) - .024 + .003 * noise(x * 40, y * 60, z * 40), c: [0, 1.47, 0], r: .13, k: .02, m: F, col: L.scarf, b: [1, 2] }, loft([.035, 1.20, -.145], [.030, 1.455, -.075], [0, 0, 1], [[0, .036, .010, 0, 0, 3], [1, .030, .014, 0, 0, 3]], { m: F, col: L.scarf, b: [1], k: .01, disp: folds(.003, 20, []) }));
    if (C.length) G.push({ cell: .0052, eps: .0018, bones: SEG, prims: C });
    if (w === 'suit' || w === 'coat') G.push({ cell: .0058, eps: .002, bones: SEG, prims: sg.flatMap(s => { const j = J0[(s + 1) / 2], u = V.norm(V.sub(j.h, j.e)); return [loft(V.add(j.h, u, -.06), V.add(j.h, u, -.017), [0, 0, 1], [[0, .031, .029], [1, .0305, .0285]], { m: F, col: sh, b: [7 + (s + 1) / 2], round: .003 })]; }) });
    if (w === 'waist') G.push({ cell: .006, eps: .002, bones: SEG, prims: [0, 1, 2, 3].map(i => ell([0, 1.14 - i * .055, -.120 + i * .002], [.0055, .0055, .004], { m: M.GUN, col: [.5, .4, .2], b: [1] })) });
    G.push({ ...trousers({ m: F, col: leg, long: 1, fit: 1, amp: .003 }), cell: .0125 }, { ...boots({ low: 1, col: L.shoe || [.035, .028, .024] }), cell: .0070 }); return G;
  }
  const looks = {}; let nl = 0;
  // everything needed to show one particular person; L may be shared, it is only built once
  function person(L) {
    const id = L.id ? 'man_' + L.id : L._id || (L._id = 'p' + nl++); if (!JOBS[id]) JOBS[id] = () => { const parts = [outfit(L)]; if (L.mask) parts.push([head({ ...L, mask: L.mask, cloth: L.cloth || [.05, .05, .05] })]); else parts.push([head(L)]); for (const g of [hair(L), beard(L)]) if (g) parts[1].push(g); if (L.cap) parts[1].push(...cap2(L)); if (L.glasses) parts[1].push(specs(L));
      return join(build([...parts[0], ...parts[1]]), gloves(L.glove ? { glove: L.glove } : { noArm: 1, skin: V.mul(L.skin, .96), fem: L.fem }, Hands.POSES[L.hold ? 'trigger' : 'loose'], Hands.POSES[L.hold ? 'cup' : 'loose']), eyes(L)); }; return [id];
  }
  const cap2 = L => [{ cell: .0055, eps: .002, bones: SEG, prims: [ell(hp(0, .050, .012), [.0870, .0800, .1080], { m: M.FABRIC, col: L.cap, b: [3] }), { d: (x, y, z) => (y - HE[1] - .046 - (z - HE[2]) * -.12) * .9, c: HE, r: .3, sub: 1, k: .002, b: [3] }, ...(L.peak ? [ell(hp(0, .046, -.118), [.060, .0065, .050], { m: M.FABRIC, col: V.mul(L.cap, .7), b: [3], rot: [0, -.22, 0] })] : [])] }];
  const specs = L => ({ cell: .0027, eps: .001, upTo: 3, even: .5, bones: SEG, prims: sg.flatMap(s => [{ d: (x, y, z) => { const X = (x - s * .0335) / 1.15, Y = y - HE[1] + .002, r = hypot(X, Y); return hypot(r - .0185, z - HE[2] + .0985 - ab2(x) * .18) - .0015; }, c: hp(s * .0335, 0, -.098), r: .028, k: .001, m: M.GUN, col: [.06, .05, .05], b: [3] }, cap(hp(s * .0560, .003, -.0875), hp(s * .0790, .004, .004), .0015, .0015, { m: M.GUN, col: [.06, .05, .05], b: [3], k: .001 })]).concat([cap(hp(-.013, .002, -.0965), hp(.013, .002, -.0965), .0014, .0014, { m: M.GUN, col: [.06, .05, .05], b: [3] })]) });
  // an everyday stance for somebody at M (origin on the floor, facing -Z). o: t clock, talk 0..1, sit, hy/hp head turn, lie, arms: 'cross' | 'point'
  function stand(M4, L, o = {}) {
    const t = (o.t || 0), g = o.talk || 0, sit = o.sit, br = sin(t * 1.5) * .005, sw = sin(t * .55 + (L.id ? L.id.length * 3 : 0)) * .018, hy = sit ? .55 : .925, pe = [sw, hy, sit ? .06 : 0], ne = [sw * .6, hy + .50 + br, sit ? .03 : .012 - .01], J = { pe, ne, he: [ne[0], ne[1] + .172, ne[2] - .032] }, sh = [cos(sw * 2), 0, sin(sw * 2)];
    for (const [q, s] of [['L', -1], ['R', 1]]) {
      J['s' + q] = V.add(V.add(ne, sh, s * .188), [0, -.048, .004]); J['i' + q] = V.add(pe, [s * .095, -.01, 0]); let h, pole = [s * .5, -.15, 1], k, f;
      if (o.lie) { f = [s * .10, .06, .012]; h = [s * .24, hy + .02, -.02]; } else if (sit) { f = [s * .14, .075, -.44 + s * .03]; h = [s * .13, hy + .12, -.30]; pole = [s, -.2, .5]; } else { f = [s * (.115 + .01 * s), .075, s > 0 ? -.05 : .045]; h = [s * .245 + sw * .5, ne[1] - .585, -.045 + sin(t * .8 + s) * .008]; }
      if (o.arms === 'cross') h = [s * -.06, ne[1] - .26 + s * .03, -.235]; else if (g > .02 && !o.lie) { const w = g * (s > 0 ? .55 + .45 * sin(t * 2.3) : .30 + .30 * sin(t * 1.7 + 2)); h = V.mix(h, [s * (.17 + .05 * sin(t * 2.9)), ne[1] - .28 + .06 * sin(t * 3.7 + s), -.30], clamp(w)); }
      [J['e' + q], J['h' + q]] = ik(J['s' + q], h, .28, .27, pole);[J['k' + q], J['f' + q]] = ik(J['i' + q], f, .44, .45, [s * .12, sit ? .4 : 0, -1]);
    }
    const W = {}; for (const k in J) W[k] = xfPt(M4, J[k]); const H = xfMul(M4, xf(...J.he, (o.hy || 0), (o.hp || 0) + sin(t * .9) * .012 + g * sin(t * 5.3) * .022, sin(t * .6) * .02 + g * sin(t * 2.1) * .02)), mo = g * max(0, sin(t * 11) * .6 + sin(t * 17.3) * .5), bl = (t * .27 + .37 * (L.id ? L.id.length : 0)) % 1 > .965 ? 1 : 0, dart = [.06 * sin(floor(t * .7) * 5.1), .05 * sin(floor(t * .7) * 3.3)];
    const ids = person(L); if (Models) Models.want(ids, 1); const B = rig(W, { head: H, f: V.sub(xfPt(M4, [0, 0, -1]), xfPt(M4, [0, 0, 0])), jaw: mo, lid: o.lie ? 1 : max(bl, .12), look: o.hy ? [0, 0] : dart }); GFX.model(SOLID, ids, B, { r: 1.2, c: V.mix(W.pe, W.ne, .4) }); return B;
  }
  // whole soldiers, built when first needed
  const KIT = {
    rifle: () => [...helmet({ m: M.CAMO, col: [.85, .85, .85] }), head({ mask: 1, cloth: [.05, .05, .045], noEars: 1 }), ...goggles([.16, .06, .01]), ...vest({ col: [.10, .095, .075] })],
    smg: () => [...helmet({ col: [.045, .047, .042] }), head({ mask: 'eyes', cloth: [.035, .035, .035], skin: [.50, .34, .26], noEars: 1, brow: 1 }), ...vest({ col: [.050, .052, .055] })],
    shotgun: () => [...helmet({ col: [.030, .031, .033], cups: 0 }), head({ mask: 1, cloth: [.03, .03, .03], noEars: 1 }), ...gasmask([.10, .10, .09]), ...vest({ col: [.040, .041, .045], heavy: 1 })],
    pistol: () => [...helmet({ m: M.CAMO, col: [.7, .7, .7] }), head({ mask: 'eyes', cloth: [.05, .048, .04], skin: [.34, .21, .15], noEars: 1 }), ...vest({ col: [.085, .080, .062], pack: 1 })],
  };
  for (const k in KIT) JOBS['sol_' + k] = () => join(common(), build(KIT[k]()), ...(k === 'smg' || k === 'pistol' ? [eyes({ eye: [.14, .09, .04] })] : []));
  const soldier = k => LOOKS[k] ? person(LOOKS[k]) : [KIT[k] ? 'sol_' + k : 'sol_rifle'];
  // the pose everything was sculpted in
  const BIND = (() => {
    const B = [], I = p => [1, 0, 0, 0, 1, 0, 0, 0, 1, ...p]; B[0] = I(PE); B[1] = I(NE); B[2] = frame(HE, NE, [0, 0, 1], NE); B[3] = I(HE); B[4] = B[17] = B[18] = B[19] = I(HE);
    J0.forEach((j, n) => { B[5 + n] = frame(j.s, j.e, [0, 0, 1]); B[7 + n] = frame(j.e, j.h, [0, 0, 1]); B[9 + n] = handFrame(j.h, j.e, [n ? 1 : -1, .6, 0]); B[11 + n] = frame(j.i, j.k, [0, 0, 1]); B[13 + n] = frame(j.k, j.f, [0, 0, 1]); B[15 + n] = I(j.f); }); return B;
  })(), INV = BIND.map(xfInv);
  const REST = { pe: PE, ne: NE, he: HE }; J0.forEach((j, n) => { for (const k of 'sehikf') REST[k + 'LR'[n]] = j[k]; });
  return { HE, NE, PE, J0, SEG, BIND, REST, EX, EZ, head, eyes, hair, beard, trousers, jacket, boots, folds, rig, frame, soldier, person, stand, outfit, HOLD, handFrame, helmet, vest, goggles, gasmask, gloves, once, KIT, common };
})();

// ---------- hands: one sculpted hand with real finger joints, worn bare or gloved. Wrist at the origin, fingers along -Z, palm down, thumb toward -X (right hand) ----------
const Hands = (() => {
  const { cap, ell, box, loft, build, noise } = Sculpt, M = MAT, FN = [ // base, lengths, thickness, splay
    { a: [-.0300, .0020, -.0930], l: [.0440, .0255, .0215], r: [.0096, .0086, .0079, .0068], y: .10 }, { a: [-.0100, .0050, -.0965], l: [.0490, .0300, .0230], r: [.0099, .0089, .0081, .0070], y: .02 },
    { a: [.0105, .0035, -.0915], l: [.0450, .0280, .0225], r: [.0094, .0084, .0077, .0067], y: -.06 }, { a: [.0290, -.0015, -.0815], l: [.0360, .0215, .0195], r: [.0082, .0073, .0067, .0058], y: -.15 }];
  const TH = { a: [-.0200, -.0120, -.0240], l: [.0440, .0345, .0270], r: [.0130, .0112, .0104, .0084], rot: [.62, -.22, .95] };
  // bones: 0 forearm, 1 hand, 2..13 fingers, 14..16 thumb. pose: {c: [[knuckle, middle, tip] x4], sp: spread, t: [turn, lift, bend, tip], wr: wrist [yaw, pitch, roll]}
  const REST = { c: [[.16, .20, .12], [.16, .22, .14], [.18, .24, .14], [.20, .24, .14]], t: [0, 0, .12, .14] };
  function bones(p, mir) { // all frames relative to the wrist
    const B = [null, xf(0, 0, 0)]; FN.forEach((f, i) => { let m = xf(...f.a, f.y * (p.sp === undefined ? 1 : p.sp) + (p.y ? p.y[i] : 0), 0, 0); for (let j = 0; j < 3; j++) { m = xfMul(m, xf(0, 0, j ? -f.l[j - 1] : 0, 0, -p.c[i][j])); B.push(m); } });
    let m = xfMul(xf(...TH.a), xf(0, 0, 0, TH.rot[0] + p.t[0], TH.rot[1] + p.t[1], TH.rot[2] + (p.t[4] || 0))); B.push(m); for (let j = 1; j < 3; j++) { m = xfMul(m, xf(0, 0, -TH.l[j - 1], 0, -p.t[j + 1])); B.push(m); }
    const w = p.wr || [0, 0, 0]; B[0] = xfInv(xf(0, 0, 0, ...w)); return mir ? B.map(flip) : B;
  }
  const flip = m => [m[0], -m[1], -m[2], -m[3], m[4], m[5], -m[6], m[7], m[8], -m[9], m[10], m[11]]; // the left hand is the right one in a mirror
  const R0 = bones(REST), INV = [false, true].map(q => bones(REST, q).map(xfInv));
  const pose = (p, mir) => bones(p, mir).map((m, i) => xfMul(m, INV[mir ? 1 : 0][i]));
  const mix = (a, b, t) => ({ c: a.c.map((f, i) => f.map((v, j) => lerp(v, b.c[i][j], t))), sp: lerp(a.sp === undefined ? 1 : a.sp, b.sp === undefined ? 1 : b.sp, t), t: [0, 1, 2, 3, 4].map(i => lerp(a.t[i] || 0, b.t[i] || 0, t)), wr: [0, 1, 2].map(i => lerp((a.wr || [0, 0, 0])[i], (b.wr || [0, 0, 0])[i], t)) });
  // o: {glove: colour, skin, sleeve: colour or null, cuff, m, watch}
  function sculpt(o, mir) {
    const g = o.glove, e = g ? .0016 : 0, S = g ? { m: M.WEB, col: g } : { m: M.SKIN, col: o.skin || [.52, .36, .28] }, sx = mir ? -1 : 1, P = [], Q = p => [p[0] * sx, p[1], p[2]], at = (b, p) => Q(xfPt(R0[b], p)), fem = o.fem ? .88 : 1;
    P.push(loft([0, 0, .03], [0, 0, -.092], [0, 1, 0], [[0, .0275 * fem + e, .0205 + e], [.22, .0275 * fem + e, .0190 + e], [.45, .0350 * fem + e, .0170 + e, sx * .002, -.001], [.75, .0410 * fem + e, .0150 + e], [1, .0400 * fem + e, .0115 + e]], { ...S, b: [0, 1], round: .010 }));
    P.push(ell([sx * -.022, -.0115, -.044], [.0155 + e, .0135 + e, .032], { ...S, b: [1, 14], k: .016, rot: [sx * .35, 0, 0] })); P.push(ell([sx * .022, -.0095, -.042], [.0130 + e, .0115 + e, .034], { ...S, b: [1], k: .016 }));
    const seg = {}; FN.forEach((f, i) => {
      const b0 = 2 + i * 3, b = [1, b0, b0 + 1, b0 + 2], d0 = V.norm([0, 0, -1]), kf = (x, y, z) => { const t = (f.a[2] - z) / .022; return t < 0 ? .013 : max(.0012, .013 * (1 - t)); };
      for (let j = 0; j < 3; j++) { const p = at(b0 + j, [0, 0, 0]), q = at(b0 + j, [0, 0, -f.l[j] * (j === 2 ? .80 : 1)]); seg[b0 + j] = [p, q, f.r[j]]; P.push(cap(p, q, (f.r[j] + e) * fem, (f.r[j + 1] + e) * fem, { ...S, b, kf: j ? null : kf, k: .004 })); if (j < 2) P.push(ell(at(b0 + j, [0, j ? .0014 : .0030, 0]), [(f.r[j] + e) * .98 * fem, (f.r[j] + e) * (j ? .98 : .9), j ? .0085 : .0110], { ...S, b, k: j ? .004 : .009, rot: [0, 0, 0] })); }
      P.push(cap(at(1, [f.a[0] * .55, f.a[1] + .004, -.045]), at(1, [f.a[0], f.a[1] + .0035, f.a[2]]), .0045, .0060, { ...S, b: [1], k: .012 }));
      if (g) P.push(box(at(b0, [0, .0095, -.020]), [.0068, .0030, .0125], .0022, { ...S, m: M.POLY, col: V.mul(g, .5), b: [b0], k: .001 }));
    });
    for (let j = 0; j < 3; j++) { const b0 = 14, p = at(b0 + j, [0, 0, 0]), q = at(b0 + j, [0, 0, -TH.l[j] * (j === 2 ? .78 : 1)]); seg[b0 + j] = [p, q, TH.r[j]]; P.push(cap(p, q, (TH.r[j] + e) * fem, (TH.r[j + 1] + e) * fem, { ...S, b: j ? [14, 15, 16] : [1, 14, 15], k: j ? .006 : .016 })); }
    if (g) { P.push(box(at(1, [0, .0165, -.076]), [.036, .0052, .0150], .0045, { ...S, m: M.POLY, col: V.mul(g, .5), b: [1], k: .002 })); P.push(loft([0, 0, .052], [0, 0, .012], [0, 1, 0], [[0, .0335, .0270], [.5, .0320, .0255], [1, .0310, .0235]], { ...S, b: [0], k: .002, round: .003 })); P.push(box([0, .026, .032], [.016, .0035, .013], .003, { ...S, col: V.mul(g, .6), b: [0], k: .002 })); }
    seg[0] = [[0, 0, .25], [0, 0, .012], .026]; seg[1] = [[0, 0, -.010], [0, 0, -.085], .020];
    const nails = !g && FN.map((f, i) => [2 + i * 3 + 2, f.l[2] * .80, f.r[3]]).concat([[16, TH.l[2] * .78, TH.r[3]]]), inv = R0.map(m => m && xfInv(m));
    const paint = g ? undefined : (x, y, z, c, ny) => { x *= sx; const n = noise(x * 90, y * 90, z * 90) * .04; for (const [b, l, r] of nails) { const q = xfPt(inv[b], [x, y, z]), u = q[0] / (r * .80), v = (q[2] + l + r * .15) / (r * 1.10); if (q[1] > r * .25 && u * u * u * u + v * v * v * v < 1) { c[0] = c[0] * 1.10 + .06; c[1] = c[1] * 1.12 + .05; c[2] = c[2] * 1.15 + .05; return; } } let k = n; FN.forEach((f, i) => { for (let j = 0; j < 2; j++) { const m = R0[2 + i * 3 + j], d = hypot(x - m[9], (y - m[10]) * .7 - .004, z - m[11]); k += .22 * exp(-d * d / .00005); } }); c[0] *= 1 + k * .2; c[1] *= 1 - k * .7; c[2] *= 1 - k * .6; if (y < -.004) { c[0] *= 1.06; c[1] *= .98; c[2] *= .95; } };
    const out = [{ cell: .0021, eps: .0010, prims: P, bones: seg, s: .0035, paint }];
    if (!g && !o.noArm) { const F = { m: M.SKIN, col: S.col, b: [0] }; out.push({ cell: .005, eps: .002, prims: [o.sleeve ? loft([0, 0, .105], [0, 0, .012], [0, 1, 0], [[0, .0325, .0262], [.5, .0300, .0235], [1, .0275, .0200]], F) : loft([0, 0, .27], [0, 0, .012], [0, 1, 0], [[0, .046, .046], [.3, .046, .043], [.7, .034, .029], [1, .0275, .0200]], F)], bones: seg }); }
    if (o.sleeve) { const F = { m: o.m || M.CAMO, col: o.sleeve, b: [0] }, d = (x, y, z) => .0038 * (1 - 2.2 * Math.abs(noise(x * 14 + 3, y * 14, z * 34 + noise(x * 20, y * 20, z * 10)))) * (z < .075 ? .4 : 1), c0 = o.cuff || .045, w = o.m ? -.004 : 0; out.push({ cell: .0052, eps: .0024, prims: [loft([0, -.004, .44], [0, 0, c0], [0, 1, 0], [[0, .066 + w, .066 + w], [.4, .058 + w, .057 + w], [.8, .046 + w, .041 + w], [.93, .0405 + w, .0345 + w], [.955, .042 + w, .036 + w], [1, .0415 + w, .0355 + w]], { ...F, disp: d, round: .003 })], bones: seg });
      if (o.shirt) out.push({ cell: .004, eps: .002, prims: [loft([0, 0, c0 + .010], [0, 0, c0 - .014], [0, 1, 0], [[0, .0315, .0255], [.5, .0335, .0275], [1, .0335, .0275]], { m: M.FABRIC, col: o.shirt, b: [0], round: .002 })], bones: seg }); }
    if (o.watch) { out.push({ cell: .0026, eps: .001, prims: [loft([0, 0, .033], [0, 0, .015], [0, 1, 0], [[0, .0305, .0232], [1, .0300, .0228]], { m: M.LEATHER, col: [.03, .02, .015], b: [0], round: .002 }), cap([0, .0235, .024], [0, .0275, .024], .0165, .0155, { m: M.GUN, col: [.35, .35, .36], b: [0] })], bones: seg }); }
    return out;
  }
  const GRIP = { c: [[.55, 1.15, .65], [.95, 1.35, .75], [.98, 1.35, .75], [1.02, 1.35, .75]], sp: .1, t: [-.25, .05, .30, .35, .1] };
  const POSES = { rest: REST, grip: GRIP, trigger: { ...GRIP, c: [[.35, .75, .45], ...GRIP.c.slice(1)] }, straight: { ...GRIP, c: [[.22, .18, .08], ...GRIP.c.slice(1)] }, cup: { c: [[.55, .75, .45], [.60, .80, .45], [.62, .80, .45], [.66, .80, .45]], sp: .5, t: [.35, .1, .15, .2] }, fist: { c: [[1.25, 1.55, .9], [1.3, 1.6, .9], [1.3, 1.6, .9], [1.3, 1.5, .9]], sp: 0, t: [-.5, -.15, .55, .6, .25] }, support: { c: [[.75, .95, .55], [.80, 1.0, .55], [.82, 1.0, .55], [.85, 1.0, .55]], sp: .1, t: [-.05, .30, .05, .05, .2] }, magazine: { c: [[.50, .85, .45], [.60, .90, .5], [.62, .90, .5], [.65, .90, .5]], sp: .2, t: [-.30, -.10, .25, .25, .2] }, loose: { c: [[.35, .50, .30], [.42, .55, .32], [.48, .60, .34], [.55, .62, .34]], sp: .4, t: [-.1, 0, .2, .25] } };
  return { sculpt, pose, mix, flip, POSES, bones };
})();

// ---------- guns: plates cut to a side profile with bevelled edges, and turned parts ----------
const Forge = (() => {
  const M = MAT, I = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
  function maker(lod) {
    const o = Sculpt.blank(); let B = 0;
    const vert = (T, p, n, c, m) => { o.p.push(...xfPt(T, p)); const q = [T[0] * n[0] + T[3] * n[1] + T[6] * n[2], T[1] * n[0] + T[4] * n[1] + T[7] * n[2], T[2] * n[0] + T[5] * n[1] + T[8] * n[2]]; o.n.push(...V.norm(q)); for (const v of c) o.c.push(Math.round(sqrt(clamp(v)) * 255)); o.c.push(m); o.bi.push(B, 0, 0, 0); o.bw.push(255, 0, 0, 0); return o.p.length / 3 - 1; };
    const tri = (T, a, b, c, na, nb, nc, q) => { const f = V.cross(V.sub(b, a), V.sub(c, a)); if (V.dot(f, V.add(V.add(na, nb), nc)) < 0) { [b, c] = [c, b];[nb, nc] = [nc, nb]; } const i = vert(T, a, na, q.c, q.m); vert(T, b, nb, q.c, q.m); vert(T, c, nc, q.c, q.m); o.i.push(i, i + 1, i + 2); };
    const quad = (T, a, b, c, d, na, nb, nc, nd, q) => { tri(T, a, b, c, na, nb, nc, q); tri(T, a, c, d, na, nc, nd, q); };
    function ears(P) { // cut a flat outline into triangles
      const n = P.length, L = [...Array(n).keys()], R = [], cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); let g = 0;
      while (L.length > 3 && g++ < 4000) { let ok = false; for (let i = 0; i < L.length; i++) { const a = P[L[(i + L.length - 1) % L.length]], b = P[L[i]], c = P[L[(i + 1) % L.length]]; if (cr(a, b, c) <= 1e-12) continue; let hit = false; for (const k of L) { const p = P[k]; if (p === a || p === b || p === c) continue; if (cr(a, b, p) >= -1e-12 && cr(b, c, p) >= -1e-12 && cr(c, a, p) >= -1e-12) { hit = true; break; } } if (hit) continue; R.push([L[(i + L.length - 1) % L.length], L[i], L[(i + 1) % L.length]]); L.splice(i, 1); ok = true; break; } if (!ok) { L.splice(0, 1); } } R.push([L[0], L[1], L[2]]); return R;
    }
    // pts: [z, y] round the outline; hw: half thickness; bev: width of the bevel
    function ext(pts, hw, bev, q, T = I) {
      let A = 0; pts = pts.filter((p, i) => { const k = pts[(i + 1) % pts.length]; return hypot(p[0] - k[0], p[1] - k[1]) > 1e-5; }); const n = pts.length; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; A += a[0] * b[1] - b[0] * a[1]; } if (A < 0) pts = [...pts].reverse(); if (lod > 1) bev = 0;
      const E = pts.map((a, i) => { const b = pts[(i + 1) % n], l = hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }), inn = pts.map((p, i) => { const e = E[(i + n - 1) % n], f = E[i], d = 1 + e[0] * f[0] + e[1] * f[1], k = min(1 / max(d, .25), 2.2) * bev; return [p[0] - (e[0] + f[0]) * k, p[1] - (e[1] + f[1]) * k]; });
      const vn = (i, w) => { const e = E[w], f = E[w === i ? (i + n - 1) % n : i % n]; return e[0] * f[0] + e[1] * f[1] > .80 ? V.norm([0, e[1] + f[1], e[0] + f[0]]) : [0, e[1], e[0]]; }, ER_ = ears(inn);
      for (const s of [-1, 1]) { for (const [a, b, c] of ER_) tri(T, [s * hw, inn[a][1], inn[a][0]], [s * hw, inn[b][1], inn[b][0]], [s * hw, inn[c][1], inn[c][0]], [s, 0, 0], [s, 0, 0], [s, 0, 0], q);
        if (bev) for (let i = 0; i < n; i++) { const j = (i + 1) % n, N1 = V.norm(V.add(vn(i, i), [s * 1.1, 0, 0])), N2 = V.norm(V.add(vn(j, i), [s * 1.1, 0, 0])); quad(T, [s * (hw - bev), pts[i][1], pts[i][0]], [s * (hw - bev), pts[j][1], pts[j][0]], [s * hw, inn[j][1], inn[j][0]], [s * hw, inn[i][1], inn[i][0]], N1, N2, N2, N1, q.edge ? { ...q, c: V.mul(q.c, q.edge) } : q); } }
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, w = hw - bev, a = vn(i, i), b = vn(j, i); quad(T, [-w, pts[i][1], pts[i][0]], [-w, pts[j][1], pts[j][0]], [w, pts[j][1], pts[j][0]], [w, pts[i][1], pts[i][0]], a, b, b, a, q); }
    }
    const box = (c, h, bev, q, r) => ext([[-h[2], -h[1]], [h[2], -h[1]], [h[2], h[1]], [-h[2], h[1]]], h[0], min(bev, h[0] * .9), q, r ? xf(...c, ...r) : [1, 0, 0, 0, 1, 0, 0, 0, 1, ...c]);
    // turned on an axis along Z through c. rows [z, radius]; loop: the profile is a closed ring (a tube)
    function lathe(c, rows, seg, q, T, o2 = {}) {
      seg = max(6, Math.round(seg / (lod + 1))); const R = T || [1, 0, 0, 0, 1, 0, 0, 0, 1, ...c], n = rows.length, sl = []; for (let i = 0; i < n - 1; i++) { const dz = rows[i + 1][0] - rows[i][0], dr = rows[i + 1][1] - rows[i][1], l = hypot(dz, dr) || 1; sl.push([-dr / l, dz / l]); } const sg = rows[n - 1][0] + (rows[(n / 2) | 0][0]) < rows[0][0] * 2 ? -1 : 1; const off = o2.off || 0;
      for (let i = 0; i < n - 1; i++) { const a = sl[i], p = sl[i - 1], k = sl[i + 1], n0 = p && p[0] * a[0] + p[1] * a[1] > .78 ? [(a[0] + p[0]) / 2, (a[1] + p[1]) / 2] : a, n1 = k && k[0] * a[0] + k[1] * a[1] > .78 ? [(a[0] + k[0]) / 2, (a[1] + k[1]) / 2] : a; const s = o2.loop ? o2.loop : sg;
        for (let j = 0; j < seg; j++) { const t = (j + off) / seg * 2 * PI, u = (j + 1 + off) / seg * 2 * PI, ct = cos(t), st = sin(t), cu = cos(u), su = sin(u), f = o2.flat ? [cos((t + u) / 2), sin((t + u) / 2)] : null, P = (r, e, g) => [g * r[1], e * r[1], r[0]], N = (m, e, g) => { const x = f ? f[0] : g, y = f ? f[1] : e; return [x * m[1] * s, y * m[1] * s, m[0] * s]; };
          const A = P(rows[i], st, ct), B_ = P(rows[i], su, cu), C = P(rows[i + 1], su, cu), D = P(rows[i + 1], st, ct); if (rows[i][1] > 1e-6) tri(R, A, B_, C, N(n0, st, ct), N(n0, su, cu), N(n1, su, cu), q); if (rows[i + 1][1] > 1e-6) tri(R, A, C, D, N(n0, st, ct), N(n1, su, cu), N(n1, st, ct), q); } }
    }
    // a bent strip of plate following a path of [z, y]
    function strip(path, t, hw, bev, q, T) { const L = [], R = [], n = path.length; path.forEach((p, i) => { const a = path[max(0, i - 1)], b = path[min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy); L.push([p[0] - dy / l * t / 2, p[1] + dx / l * t / 2]); R.unshift([p[0] + dy / l * t / 2, p[1] - dx / l * t / 2]); }); ext([...L, ...R], hw, bev, q, T); }
    function rail(z0, z1, y, q, hw = .0105) { const P = [[z0, y - .003], [z0, y + .0042]]; if (lod < 2) for (let z = z0 - .006; z > z1 + .006; z -= .010) P.push([z, y + .0042], [z - .0004, y + .0010], [z - .0048, y + .0010], [z - .0052, y + .0042]); P.push([z1, y + .0042], [z1, y - .003]); ext(P, hw, .0016, q); box([0, y - .001, (z0 + z1) / 2], [hw * .72, .004, (z0 - z1) / 2], .001, q); }
    const pin = (x, y, z, r, q) => { if (lod < 1) for (const s of x ? [Math.sign(x)] : [-1, 1]) lathe(null, [[0, r], [-.0008, r], [-.0012, r * .7], [-.0012, 0]], 10, q, xfMul([1, 0, 0, 0, 1, 0, 0, 0, 1, s * Math.abs(x || 0), y, z], xf(0, 0, 0, -s * PI / 2))); };
    return { o, lod, bone(i) { B = i; }, ext, box, lathe, strip, rail, pin, det: lod < 1, mid: lod < 2 };
  }
  // bones: 0 body, 1 magazine, 2 slide or bolt, 3 trigger, 4 pump
  const blk = { m: M.GUN, c: [.046, .047, .050], edge: 2.1 }, gry = { m: M.GUN, c: [.085, .087, .092], edge: 1.8 }, stl = { m: M.GUN, c: [.20, .20, .21], edge: 1.4 }, ply = { m: M.POLY, c: [.030, .031, .032], edge: 1.6 }, tan = { m: M.POLY, c: [.20, .155, .10], edge: 1.35 }, hole = { m: M.PAINT, c: [.004, .004, .004] }, brass = { m: M.GUN, c: [.55, .36, .12], edge: 1.2 }, glas = { m: M.EYE, c: [.02, .05, .06] }, wht = { m: M.PAINT, c: [.6, .6, .6] };
  const GRIP = (g, q, z = 0) => { const P = [[.008, .006], [.050, .004], [.0545, -.006], [.0560, -.022], [.0625, -.048], [.0715, -.078], [.0790, -.101], [.0760, -.107], [.0440, -.111], [.0400, -.106], [.0330, -.080], [.0310, -.066], [.0270, -.056], [.0255, -.042], [.0195, -.030], [.0130, -.022], [.009, -.010]].map(p => [p[0] + z, p[1]]); g.ext(P, .0150, .0060, q); if (g.det) for (let i = 0; i < 7; i++) for (const s of [-1, 1]) g.box([s * .0149, -.034 - i * .0085, .0435 + i * .0030 + z], [.0006, .0022, .0115], .0004, { ...q, c: V.mul(q.c, .6) }, [0, .25, 0]); };
  const GUARD = (g, q, z0 = -.002, z1 = -.066, y = -.008) => { g.strip([[z0 + .006, y], [z0 + .003, y - .018], [z0 - .006, y - .0265], [z1 + .010, y - .0285], [z1 + .002, y - .022], [z1, y + .001]], .0035, .0062, .0012, q); g.bone(3); g.strip([[-.0240 + z0 + .002, y + .004], [-.0265 + z0 + .002, y - .006], [-.0250 + z0 + .002, y - .0150], [-.0300 + z0 + .002, y - .0205]], .0040, .0038, .0010, q); g.bone(0); };
  const SCREWS = (g, L) => { for (const [x, y, z] of L) g.pin(x, y, z, .0034, gry); };
  const DOT = (g, y, z) => { g.lathe([0, y, z], [[.018, .0178], [.018, .0150], [-.018, .0150], [-.018, .0178], [-.014, .0192], [.014, .0192], [.018, .0178]], 26, blk, null, { loop: -1 }); g.box([0, y - .0270, z], [.0118, .0105, .0150], .002, blk); g.box([0, y - .0215, z], [.0085, .0085, .0110], .002, blk); g.lathe(null, [[0, .0075], [-.006, .0075], [-.0075, .0062], [-.0075, 0]], 14, blk, xfMul([1, 0, 0, 0, 1, 0, 0, 0, 1, .0185, y, z], xf(0, 0, 0, -PI / 2))); g.lathe(null, [[0, .0062], [-.005, .0062], [-.005, 0]], 14, blk, xfMul([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, y + .0185, z], xf(0, 0, 0, 0, PI / 2))); };
  const DRAW = {
    rifle(g) {
      const fur = tan;
      g.ext([[.082, .030], [.084, .014], [.070, -.002], [.052, -.008], [.004, -.009], [-.066, -.009], [-.071, -.016], [-.0735, -.052], [-.078, -.057], [-.136, -.066], [-.1405, -.060], [-.1395, -.010], [-.146, .006], [-.146, .018], [.04, .018]], .0128, .0020, blk); g.ext([[-.072, -.010], [-.0745, -.050], [-.079, -.055], [-.1355, -.0635], [-.1395, -.058], [-.1385, -.010]], .0158, .0022, blk);
      g.ext([[.080, .0165], [.085, .026], [.084, .048], [.072, .0565], [-.134, .0565], [-.147, .048], [-.147, .0165]], .0142, .0040, blk); if (g.det) { g.box([.0144, .036, -.045], [.0006, .0098, .033], .0004, hole); g.box([.0150, .036, -.047], [.0008, .0078, .026], .0005, stl); g.ext([[-.004, .030], [-.004, .046], [-.012, .046], [-.018, .034], [-.012, .030]], .0035, .0012, blk, xf(.0168, 0, 0)); g.lathe(null, [[.012, .0062], [-.012, .0062], [-.016, .0048], [-.016, 0]], 12, blk, xf(.0185, .040, .020, 0, 0, 0)); }
      g.strip([[.066, .052], [.104, .052]], .006, .0060, .0015, blk); g.box([0, .052, .102], [.0240, .0034, .0060], .0016, blk); g.rail(.064, -.432, .0600, blk);
      g.lathe([0, .034, 0], [[-.148, .012], [-.150, .0245], [-.154, .0262], [-.424, .0262], [-.430, .0245], [-.431, .012]], 8, fur, null, { flat: 1, off: .5 });
      if (g.mid) for (let i = 0; i < 6; i++) { const z = -.178 - i * .043; for (const s of [-1, 1]) { g.box([s * .0243, .034, z], [.0006, .0042, .0165], .0004, hole); g.box([s * .0172, .0168, z], [.0006, .0040, .0165], .0004, hole, [0, 0, s * .785]); } g.box([0, .0097, z], [.0040, .0006, .0165], .0004, hole); }
      g.lathe([0, .034, 0], [[-.42, .0095], [-.470, .0095], [-.472, .0120], [-.492, .0120], [-.494, .0082], [-.598, .0078], [-.600, .0098], [-.604, .0112], [-.652, .0112], [-.656, .0100], [-.656, .0040], [-.640, .0040]], 18, gry); if (g.mid) for (let i = 0; i < 5; i++) { const a = i * 1.2566 + .3; g.box([sin(a) * .0108, .034 + cos(a) * .0108, -.632], [.0012, .0008, .0150], .0003, hole, [0, 0, -a]); } g.box([0, .050, -.482], [.0080, .0080, .0095], .002, blk);
      g.lathe([0, .034, 0], [[.080, .0165], [.088, .0165], [.090, .0146], [.262, .0146], [.264, 0]], 18, blk);
      g.ext([[.152, .0555], [.262, .0580], [.291, .0560], [.297, .0500], [.300, -.0560], [.294, -.0640], [.276, -.0660], [.262, -.0560], [.240, -.0200], [.212, .0020], [.160, .0090], [.150, .0160]], .0175, .0055, fur); g.ext([[.296, .0510], [.304, .0480], [.308, .0200], [.308, -.0400], [.303, -.0610], [.296, -.0630]], .0165, .0030, ply); if (g.det) { for (const s of [-1, 1]) g.ext([[.188, .020], [.262, .014], [.254, -.012], [.224, .006]], .0006, .0003, { ...fur, c: V.mul(fur.c, .5) }, xf(s * .0176, 0, 0)); for (let i = 0; i < 9; i++) g.box([0, .040 - i * .011, .3075], [.0130, .0018, .0012], .0006, hole); }
      GRIP(g, fur); GUARD(g, blk); DOT(g, .112, -.05); g.box([-.0005, .0745, -.385], [.0170, .0095, .0330], .003, blk); if (g.det) { for (const x of [-.0090, .0090]) g.lathe([x, .0755, -.419], [[.002, .0060], [-.003, .0060], [-.003, .0045], [-.001, .0045], [-.001, 0]], 12, gry); g.box([0, .0845, -.378], [.0060, .0012, .0100], .0008, ply); }
      g.ext([[-.205, .008], [-.262, .008], [-.262, .000], [-.250, -.010], [-.236, -.046], [-.208, -.050], [-.200, -.040]], .0130, .0045, ply);
      SCREWS(g, [[.0130, .006, .062], [.0130, .006, -.122], [.0130, -.004, .010], [.0130, .000, -.030]]); if (g.det) { g.box([-.0138, .004, -.005], [.0016, .0030, .0100], .0008, gry, [0, .5, 0]); g.lathe(null, [[0, .0050], [-.0022, .0050], [-.0026, 0]], 12, gry, xfMul([1, 0, 0, 0, 1, 0, 0, 0, 1, .0130, -.004, -.070], xf(0, 0, 0, -PI / 2))); g.box([.0145, .026, .010], [.0005, .0009, .0120], .0002, wht); g.box([.0145, .0225, .014], [.0005, .0006, .0080], .0002, wht); }
      g.bone(1); g.ext([[-.0810, -.020], [-.1325, -.028], [-.1370, -.080], [-.1480, -.130], [-.1645, -.172], [-.1135, -.190], [-.0980, -.148], [-.0865, -.092]], .0118, .0028, ply); g.ext([[-.1660, -.170], [-.1110, -.1895], [-.1130, -.1965], [-.1700, -.1775]], .0135, .0025, ply); if (g.det) for (let i = 0; i < 4; i++) { const t = i / 3, z = lerp(-.108, -.131, t), y = lerp(-.085, -.155, t); for (const s of [-1, 1]) g.box([s * .0118, y, z], [.0008, .0022, .0200], .0005, ply, [0, .10 + .22 * t, 0]); } g.bone(0);
    },
    smg(g) {
      g.ext([[.078, .012], [.084, .024], [.082, .052], [.072, .060], [-.205, .060], [-.214, .052], [-.214, .016], [-.150, .012], [-.140, -.004], [-.128, -.010], [-.072, -.010], [-.062, -.006], [-.004, -.008], [.054, -.006]], .0150, .0042, ply); g.ext([[-.066, -.004], [-.068, -.040], [-.128, -.046], [-.132, -.004]], .0160, .0030, ply); g.rail(.070, -.205, .0630, blk);
      if (g.det) { g.box([.0152, .040, -.030], [.0006, .0090, .027], .0004, hole); g.box([.0157, .040, -.032], [.0008, .0070, .021], .0005, stl); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) g.box([s * .0150, .036, -.135 - i * .019], [.0008, .0100, .0048], .0004, hole, [0, .25, 0]); }
      g.lathe([0, .036, 0], [[-.212, .0125], [-.236, .0125], [-.238, .0165], [-.242, .0182], [-.402, .0182], [-.408, .0165], [-.408, .0055], [-.395, .0055]], 22, blk); if (g.mid) for (let i = 0; i < 3; i++) g.lathe([0, .036, 0], [[-.262 - i * .05, .0183], [-.263 - i * .05, .0188], [-.272 - i * .05, .0188], [-.273 - i * .05, .0183]], 22, gry);
      g.box([-.0190, .046, -.175], [.0050, .0045, .0085], .002, gry); GRIP(g, ply); GUARD(g, ply);
      g.ext([[-.170, .014], [-.202, .014], [-.200, -.010], [-.197, -.040], [-.200, -.078], [-.192, -.090], [-.176, -.090], [-.169, -.078], [-.172, -.040], [-.170, -.010]], .0130, .0052, ply);
      g.box([0, .034, .088], [.0130, .0200, .0060], .003, blk); for (const s of [-1, 1]) g.lathe([s * .0105, .046, 0], [[.085, .0038], [.222, .0038], [.224, 0]], 10, gry); g.ext([[.218, .062], [.232, .064], [.238, .050], [.240, -.030], [.234, -.044], [.222, -.044], [.224, .000], [.214, .030]], .0150, .0045, ply);
      // open reflex sight
      g.box([0, .0725, -.030], [.0125, .0050, .0200], .002, blk); for (const s of [-1, 1]) g.box([s * .0145, .0905, -.040], [.0014, .0150, .0060], .0009, blk); g.box([0, .1060, -.040], [.0158, .0014, .0060], .0009, blk); g.box([0, .0785, -.018], [.0080, .0030, .0070], .0012, blk);
      SCREWS(g, [[.0152, .004, .050], [.0152, .004, -.058]]); if (g.det) g.box([-.0158, .004, -.008], [.0016, .0030, .0100], .0008, gry, [0, .5, 0]);
      g.bone(1); g.ext([[-.0780, -.020], [-.1160, -.024], [-.1200, -.100], [-.1290, -.170], [-.1350, -.200], [-.0970, -.208], [-.0880, -.150], [-.0805, -.080]], .0105, .0025, blk); g.ext([[-.1370, -.198], [-.0940, -.2070], [-.0950, -.2130], [-.1400, -.2040]], .0122, .0020, ply); if (g.det) for (let i = 0; i < 5; i++) for (const s of [-1, 1]) g.lathe(null, [[0, .0016], [-.0005, .0016], [-.0005, 0]], 8, hole, xfMul([1, 0, 0, 0, 1, 0, 0, 0, 1, s * .0105, -.070 - i * .026, -.1005 - i * .0025], xf(0, 0, 0, -s * PI / 2))); g.bone(0);
    },
    shotgun(g) {
      g.ext([[.072, .018], [.086, .030], [.078, .052], [.060, .0600], [-.150, .0600], [-.160, .050], [-.160, .002], [-.140, -.008], [-.004, -.010], [.050, -.008]], .0165, .0050, blk); if (g.det) { g.box([.0166, .036, -.055], [.0006, .0110, .042], .0004, hole); g.box([.0172, .038, -.052], [.0008, .0080, .032], .0005, stl); g.box([0, -.0092, -.095], [.0085, .0008, .038], .0004, hole); }
      g.lathe([0, .043, 0], [[-.155, .0135], [-.175, .0135], [-.178, .0112], [-.648, .0108], [-.650, .0100], [-.650, .0085], [-.60, .0085]], 18, gry); g.lathe([0, .0165, 0], [[-.155, .0128], [-.592, .0128], [-.594, .0142], [-.612, .0142], [-.618, .0110], [-.618, 0]], 18, blk); g.ext([[-.575, .006], [-.592, .006], [-.592, .054], [-.575, .054]], .0060, .0020, blk);
      g.rail(.050, -.140, .0630, blk); g.box([0, .0660, .034], [.0090, .0045, .0070], .0015, blk); g.lathe([0, .0760, .034], [[.003, .0078], [.003, .0052], [-.003, .0052], [-.003, .0078], [.003, .0078]], 18, blk, null, { loop: -1 }); g.box([0, .0600, -.628], [.0026, .0105, .0055], .0010, blk); g.box([0, .0712, -.6250], [.0016, .0022, .0020], .0005, { m: M.GLOW, c: [1, .45, .10] });
      GRIP(g, ply); GUARD(g, blk, -.002, -.066, -.009); g.lathe([0, .030, 0], [[.080, .0160], [.092, .0160], [.094, .0142], [.215, .0142]], 16, blk); g.ext([[.140, .0500], [.268, .0520], [.288, .0480], [.296, -.0560], [.288, -.0640], [.268, -.0620], [.236, -.0180], [.205, .0020], [.146, .0080]], .0185, .0060, ply); g.ext([[.290, .0470], [.302, .0440], [.308, .0100], [.308, -.0400], [.300, -.0600], [.294, -.0620]], .0180, .0040, { m: M.POLY, c: [.016, .016, .016] });
      if (g.mid) { g.box([-.0190, .030, -.050], [.0022, .0170, .060], .001, blk); for (let i = 0; i < 5; i++) { const T = xfMul(xf(-.0295, .030, -.096 + i * .0235), xf(0, 0, 0, 0, PI / 2)); g.lathe(null, [[.028, 0], [.028, .0102], [-.014, .0102]], 14, { m: M.PAINT, c: [.42, .030, .022] }, T); g.lathe(null, [[-.014, .0106], [-.029, .0106], [-.030, .0118], [-.032, .0118], [-.032, 0]], 14, brass, T); } } SCREWS(g, [[.0166, .000, .030], [.0166, .000, -.118]]);
      g.bone(4); const P = [[-.262, -.0100]]; for (let i = 0; i < 8; i++) { const z = -.268 - i * .0165; P.push([z, -.0150], [z - .0110, -.0150], [z - .0135, -.0115]); } P.push([-.408, -.0100], [-.412, .010], [-.406, .0360], [-.268, .0360], [-.260, .0200]); g.ext(P, .0220, .0075, ply); g.bone(0);
    },
    pistol(g) {
      g.ext([[.058, .0150], [.074, .0115], [.078, .0060], [.068, .0005], [.0565, -.0060], [.0535, -.0160], [.0580, -.0400], [.0680, -.0700], [.0760, -.0940], [.0735, -.1000], [.0360, -.1040], [.0320, -.0990], [.0240, -.0680], [.0150, -.0400], [.0080, -.0180], [.0020, -.0060], [-.0560, -.0060], [-.0610, -.0020], [-.1080, -.0020], [-.1170, .0040], [-.1190, .0150]], .0122, .0032, ply); g.ext([[.0520, -.0160], [.0560, -.0380], [.0660, -.0690], [.0730, -.0910], [.0370, -.0960], [.0290, -.0690], [.0210, -.0440], [.0140, -.0220]], .0146, .0048, ply);
      GUARD(g, ply, .0015, -.0600, -.0035); if (g.det) { for (let i = 0; i < 6; i++) for (const s of [-1, 1]) g.box([s * .0146, -.034 - i * .0090, .0415 + i * .0030], [.0005, .0016, .0105], .0003, hole, [0, .3, 0]); for (let i = 0; i < 2; i++) g.box([0, -.0024, -.078 - i * .016], [.0110, .0012, .0030], .0004, hole); g.box([-.0125, .0040, .0200], [.0014, .0032, .0110], .0008, blk); g.pin(.0122, .004, -.030, .0020, gry); g.pin(.0122, .002, .012, .0020, gry); }
      g.lathe([0, .0090, 0], [[-.1180, .0035], [-.1200, .0035], [-.1210, 0]], 10, stl); g.lathe([0, .0310, 0], [[-.02, .0070], [-.1250, .0070], [-.1262, .0062], [-.1262, .0046], [-.110, .0046]], 16, stl);
      g.bone(2); g.ext([[.0625, .0150], [.0650, .0240], [.0625, .0430], [.0580, .0460], [-.1130, .0460], [-.1225, .0400], [-.1225, .0180], [-.1190, .0150]], .0130, .0032, blk); if (g.det) { for (let i = 0; i < 8; i++) for (const s of [-1, 1]) g.box([s * .0130, .0300, .0240 + i * .0044], [.0006, .0120, .0010], .0003, hole, [0, .12, 0]); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) g.box([s * .0130, .0290, -.1060 + i * .0044], [.0006, .0110, .0010], .0003, hole, [0, .12, 0]); g.box([.0118, .0395, -.0230], [.0022, .0072, .0190], .0006, stl); g.box([.0070, .0462, -.0230], [.0060, .0008, .0190], .0004, stl); g.box([-.0131, .031, -.055], [.0004, .0014, .0170], .0002, wht); }
      for (const s of [-1, 1]) g.box([s * .0060, .0490, .0520], [.0032, .0034, .0042], .0008, blk); g.box([0, .0472, .0520], [.0092, .0016, .0042], .0006, blk); g.box([0, .0486, -.1120], [.0018, .0032, .0040], .0006, blk); for (const s of [-1, 1]) g.box([s * .0060, .0500, .0564], [.0010, .0010, .0003], .0001, { m: M.GLOW, c: [.25, 1, .35] }); g.box([0, .0500, -.1078], [.0010, .0010, .0003], .0001, { m: M.GLOW, c: [.25, 1, .35] }); g.bone(0);
      g.bone(1); g.ext([[.0300, -.0300], [.0520, -.0260], [.0720, -.0960], [.0400, -.1010]], .0098, .0015, gry); g.ext([[.0320, -.1010], [.0770, -.0960], [.0800, -.1040], [.0340, -.1100]], .0142, .0030, ply); g.bone(0);
    },
    // guided weapons: a seeker eye above the bore, status light, pale shell
    smartp(g) {
      const sh = { m: M.POLY, c: [.36, .37, .38], edge: 1.3 }, gl = { m: M.GLOW, c: [.10, .75, 1] };
      g.ext([[.060, .0150], [.076, .0100], [.070, .0000], [.0560, -.0080], [.0540, -.0180], [.0600, -.0440], [.0700, -.0740], [.0780, -.0990], [.0360, -.1060], [.0300, -.0940], [.0240, -.0680], [.0150, -.0400], [.0080, -.0180], [.0020, -.0060], [-.0560, -.0060], [-.0700, -.0220], [-.1480, -.0180], [-.1560, -.0060], [-.1560, .0150]], .0135, .0035, ply); g.ext([[.0520, -.0180], [.0570, -.0420], [.0670, -.0740], [.0730, -.0920], [.0380, -.0980], [.0300, -.0720], [.0200, -.0440], [.0140, -.0240]], .0155, .0050, ply); GUARD(g, ply, .0015, -.0600, -.0035);
      g.lathe([0, .0020, 0], [[-.1500, .0085], [-.1600, .0085], [-.1620, .0070], [-.1620, .0050], [-.1400, .0050]], 16, stl); g.lathe([0, .0330, 0], [[-.1500, .0125], [-.1600, .0130], [-.1640, .0115], [-.1630, .0095], [-.1590, .0090]], 20, blk); g.lathe([0, .0330, 0], [[-.1560, .0092], [-.1605, .0070], [-.1620, .0035], [-.1625, 0]], 16, glas);
      g.bone(2); g.ext([[.0680, .0150], [.0720, .0300], [.0620, .0500], [.0300, .0560], [-.1100, .0530], [-.1500, .0460], [-.1560, .0300], [-.1540, .0150]], .0150, .0042, sh); for (const s of [-1, 1]) { g.ext([[.0200, .0240], [.0240, .0400], [-.0700, .0400], [-.0860, .0240]], .0010, .0006, blk, xf(s * .0150, 0, 0)); g.box([s * .0162, .0320, -.0300], [.0004, .0014, .0400], .0002, gl); if (g.det) for (let i = 0; i < 5; i++) g.box([s * .0151, .032, .0340 + i * .0055], [.0006, .0110, .0014], .0003, hole, [0, -.2, 0]); } g.bone(0);
      for (const s of [-1, 1]) g.box([s * .0085, .0600, .0400], [.0012, .0060, .0040], .0006, blk); g.box([0, .0655, .0400], [.0097, .0010, .0040], .0005, blk);
      g.bone(1); g.ext([[.0300, -.0300], [.0520, -.0260], [.0720, -.0960], [.0400, -.1010]], .0100, .0015, gry); g.ext([[.0320, -.1030], [.0780, -.0960], [.0820, -.1080], [.0350, -.1150]], .0150, .0030, sh); g.box([0, -.1070, .0810], [.0080, .0016, .0006], .0003, gl); g.bone(0);
    },
    smartr(g) {
      const sh = { m: M.POLY, c: [.34, .35, .36], edge: 1.3 }, gl = { m: M.GLOW, c: [.10, .75, 1] };
      g.ext([[.250, .0520], [.262, .0420], [.268, -.0500], [.256, -.0620], [.228, -.0560], [.190, -.0120], [.140, .0020], [.070, -.0040], [.004, -.0090], [-.066, -.0090], [-.074, -.0500], [-.140, -.0540], [-.148, -.0060], [-.300, .0020], [-.330, .0160], [-.330, .0500], [-.300, .0600], [.200, .0600]], .0165, .0050, ply); g.ext([[.200, .0640], [.232, .0540], [.224, .0300], [.120, .0240], [.030, .0200], [-.120, .0180], [-.290, .0220], [-.344, .0320], [-.336, .0560], [-.290, .0680]], .0205, .0060, sh);
      g.ext([[.262, .0440], [.274, .0400], [.278, -.0400], [.268, -.0580], [.260, -.0560]], .0170, .0035, { m: M.POLY, c: [.016, .016, .016] }); GRIP(g, ply); GUARD(g, ply);
      for (const s of [-1, 1]) { g.box([s * .0207, .0420, -.1700], [.0004, .0015, .0900], .0002, gl); g.ext([[.110, .0320], [.118, .0500], [.010, .0500], [-.004, .0320]], .0008, .0004, blk, xf(s * .0205, 0, 0)); if (g.mid) for (let i = 0; i < 6; i++) g.box([s * .0208, .0300, -.210 - i * .013], [.0005, .0045, .0035], .0003, hole, [0, .4, 0]); }
      g.lathe([0, .0180, 0], [[-.320, .0110], [-.400, .0100], [-.402, .0135], [-.470, .0135], [-.474, .0120], [-.474, .0050], [-.46, .0050]], 18, gry); g.lathe([0, .0440, 0], [[-.335, .0165], [-.362, .0175], [-.370, .0160], [-.368, .0135], [-.360, .0125]], 22, blk); g.lathe([0, .0440, 0], [[-.356, .0130], [-.3625, .0100], [-.3655, .0050], [-.3660, 0]], 18, glas); g.lathe([0, .0440, 0], [[-.3700, .0160], [-.3712, .0152], [-.3700, .0140]], 22, gl);
      g.rail(.050, -.200, .0690, blk, .0100); g.box([0, .0810, -.060], [.0130, .0060, .0240], .002, blk); for (const s of [-1, 1]) g.box([s * .0185, .1010, -.070], [.0015, .0170, .0080], .001, blk); g.box([0, .1185, -.070], [.0198, .0015, .0080], .001, blk); g.box([0, .0860, -.070], [.0198, .0020, .0080], .001, blk);
      g.ext([[-.200, .006], [-.262, .006], [-.262, -.004], [-.246, -.014], [-.236, -.050], [-.208, -.054], [-.200, -.042]], .0135, .0045, ply);
      g.bone(1); g.ext([[-.0790, -.020], [-.1350, -.026], [-.1390, -.080], [-.1440, -.150], [-.0860, -.154], [-.0810, -.080]], .0140, .0030, sh); g.ext([[-.1460, -.148], [-.0840, -.152], [-.0850, -.162], [-.1470, -.158]], .0155, .0025, ply); for (const s of [-1, 1]) g.box([s * .0142, -.100, -.1110], [.0004, .0240, .0020], .0002, gl, [0, .05, 0]); g.bone(0);
    },
    marksman(g) {
      const fur = { m: M.POLY, c: [.115, .125, .085], edge: 1.35 };
      g.ext([[.090, .0120], [.094, .0380], [.082, .0550], [-.150, .0560], [-.162, .0480], [-.162, .0060], [-.140, -.0080], [-.004, -.0100], [.060, -.0060]], .0150, .0045, blk); g.ext([[-.070, -.006], [-.072, -.044], [-.134, -.050], [-.140, -.006]], .0160, .0025, blk); if (g.det) { g.box([.0152, .036, -.055], [.0006, .0100, .038], .0004, hole); g.box([.0158, .037, -.052], [.0008, .0078, .030], .0005, stl); g.lathe(null, [[.012, .0070], [-.012, .0070], [-.018, .0050], [-.018, 0]], 14, blk, xf(.0230, .037, .010, 0, 0, 0)); }
      g.ext([[-.155, .0090], [-.160, .0480], [-.430, .0490], [-.455, .0440], [-.455, .0160], [-.430, .0090]], .0215, .0070, fur); if (g.mid) for (let i = 0; i < 5; i++) for (const s of [-1, 1]) g.box([s * .0212, .030, -.190 - i * .052], [.0006, .0050, .0190], .0004, hole);
      g.lathe([0, .034, 0], [[-.45, .0118], [-.700, .0102], [-.702, .0140], [-.712, .0150], [-.790, .0150], [-.796, .0135], [-.796, .0050], [-.78, .0050]], 20, gry); if (g.mid) for (let i = 0; i < 4; i++) for (const s of [-1, 1]) g.box([s * .0145, .034, -.724 - i * .017], [.0012, .0055, .0040], .0003, hole);
      g.ext([[.085, .0380], [.130, .0420], [.300, .0520], [.322, .0480], [.326, -.0560], [.316, -.0680], [.296, -.0660], [.230, -.0300], [.150, -.0040], [.085, .0040]], .0185, .0070, fur); g.ext([[.324, .0500], [.336, .0470], [.340, -.0560], [.326, -.0660]], .0175, .0035, ply); g.ext([[.150, .0500], [.270, .0560], [.268, .0700], [.160, .0660]], .0150, .0050, fur); GRIP(g, fur); GUARD(g, blk);
      g.rail(.060, -.145, .0590, blk); for (const z of [.020, -.095]) { g.box([0, .0750, z], [.0120, .0100, .0090], .002, blk); g.lathe([0, .112, 0], [[z + .010, .0210], [z - .010, .0210]], 20, blk); }
      g.lathe([0, .112, 0], [[.145, .0150], [.145, .0215], [.140, .0225], [.085, .0225], [.070, .0170], [-.105, .0170], [-.135, .0265], [-.205, .0270], [-.208, .0235], [-.200, .0235]], 24, blk, null, {}); g.lathe([0, .112, 0], [[-.196, .0235], [-.199, .0120], [-.200, 0]], 20, glas); g.lathe(null, [[0, .0110], [-.016, .0110], [-.017, 0]], 16, blk, xfMul([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, .128, -.035], xf(0, 0, 0, 0, PI / 2))); g.lathe(null, [[0, .0110], [-.016, .0110], [-.017, 0]], 16, blk, xfMul([1, 0, 0, 0, 1, 0, 0, 0, 1, .016, .112, -.035], xf(0, 0, 0, -PI / 2)));
      for (const s of [-1, 1]) g.lathe([s * .016, .004, 0], [[-.425, .0050], [-.590, .0045], [-.594, .0075], [-.612, .0070], [-.612, 0]], 10, gry); g.box([0, .006, -.430], [.0200, .0060, .0100], .002, blk);
      g.bone(1); g.ext([[-.0760, -.020], [-.1300, -.026], [-.1380, -.110], [-.0840, -.116]], .0118, .0028, blk); g.ext([[-.1400, -.108], [-.0820, -.114], [-.0830, -.122], [-.1410, -.116]], .0132, .0022, ply); g.bone(0);
    },
    launcher(g) {
      const od = { m: M.PAINT, c: [.13, .145, .085], edge: 1.4 }, R = .0430, y = .066;
      g.lathe([0, y, 0], [[.470, .0400], [.470, .0560], [.462, .0600], [.440, .0600], [.395, .0450], [.380, R], [-.400, R], [-.404, .0480], [-.425, .0490], [-.470, .0490], [-.476, .0460], [-.476, .0370], [-.30, .0360]], 28, od); g.lathe([0, y, 0], [[-.330, .0362], [-.340, .0200], [-.352, .0060], [-.354, 0]], 20, { m: M.PAINT, c: [.30, .07, .03] }); g.lathe([0, y, 0], [[.455, 0], [.455, .0400]], 24, hole);
      for (const z of [.300, .040, -.300]) g.lathe([0, y, 0], [[z + .012, R + .0005], [z + .010, R + .0035], [z - .010, R + .0035], [z - .012, R + .0005]], 28, blk); for (const z of [.22, .17]) g.lathe([0, y, 0], [[z + .006, R + .0008], [z - .006, R + .0008]], 28, { m: M.PAINT, c: [.65, .50, .08] });
      g.box([0, .018, .020], [.0140, .0120, .0620], .003, blk); GRIP(g, ply); GUARD(g, blk); g.ext([[.150, .030], [.230, .028], [.245, .010], [.235, -.012], [.215, -.018], [.160, .000]], .0180, .0060, ply);
      g.box([0, .118, -.060], [.0110, .0100, .0360], .003, blk); g.box([0, .1265, -.060], [.0230, .0030, .0420], .001, blk); for (const s of [-1, 1]) g.box([s * .0215, .1435, -.090], [.0018, .0190, .0080], .001, blk); g.box([0, .1625, -.090], [.0233, .0018, .0080], .001, blk); if (g.mid) { g.box([0, .1435, -.092], [.0006, .0120, .0006], .0002, { m: M.GLOW, c: [1, .45, .1] }); g.box([0, .1435, -.092], [.0120, .0006, .0006], .0002, { m: M.GLOW, c: [1, .45, .1] }); } g.box([-.052, .080, -.020], [.0120, .0180, .0300], .003, blk);
    },
    minigun(g) { g.lathe([0, .03, 0], [[.10, .03], [.09, .055], [-.12, .055], [-.13, .045], [-.14, 0]], 20, blk); for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI; g.lathe([cos(a) * .03, .03 + sin(a) * .03, 0], [[-.12, .010], [-.62, .010], [-.62, .006], [-.60, .006]], 10, gry); } for (const z of [-.3, -.58]) g.lathe([0, .03, 0], [[z, .044], [z - .02, .044], [z - .02, 0]], 18, blk); GRIP(g, ply); },
  };
  const made = {}; const IDS = [0, 1, 2, 3, 4].map(() => I);
  function ready(k) { if (made[k] || !DRAW[k]) return made[k]; GFX.defModel('gun_' + k, [0, 1, 2].map(l => { const g = maker(l); DRAW[k](g); return g.o; })); return made[k] = 1; }
  // o: pump 0..1, mag offset or null, slide metres back, trig 0..1
  function draw(k, T, layer, o = {}) {
    ready(k); const B = IDS.map(() => T); if (o.mag === null) B[1] = [0, 0, 0, 0, 0, 0, 0, 0, 0, T[9], T[10], T[11]]; else if (o.mag || o.magM) B[1] = xfMul(T, o.magM || xf(0, o.mag, o.mag * -.12)); if (o.slide) B[2] = xfMul(T, xf(0, 0, o.slide)); if (o.pump) B[4] = xfMul(T, xf(0, 0, o.pump * .09)); if (o.trig) B[3] = xfMul(T, xf(0, 0, o.trig * .005));
    GFX.model(layer, 'gun_' + k, B, { r: .7, g: o.g === undefined ? 2 : o.g, f: layer === VIEW ? .1 : 1.6, c: [T[9], T[10], T[11]] });
  }
  return { maker, draw, ready, DRAW, has: k => !!DRAW[k], mats: { blk, gry, stl, ply, tan, hole, brass, glas, wht } };
})();

// What the player wears. Gloves and a field jacket for the crew; bare hands, a suit and a watch for somebody who thinks it is a normal night
const WEAR = { crew: { glove: [.060, .055, .046], sleeve: [.105, .112, .100], m: MAT.CAMO }, mark: { skin: [.52, .36, .28], sleeve: [.060, .064, .080], m: MAT.FABRIC, shirt: [.62, .63, .64], cuff: .062, watch: 1 } };
for (const w in WEAR) for (const l of [0, 1]) JOBS['fp_' + w + l] = () => Sculpt.build(Hands.sculpt(WEAR[w], !l), [1]);

// ---------- who is who ----------
const look = (id, o) => { LOOKS[id] = { id, ...o }; People.person(LOOKS[id]); };
{
  const pale = [.58, .42, .34], fair = [.54, .38, .30], olive = [.46, .32, .23], tanned = [.40, .26, .18], brown = [.30, .185, .125], dark = [.17, .10, .07], black = [.025, .02, .02], dbrown = [.07, .05, .04], ash = [.20, .15, .10], grey = [.36, .35, .33];
  // the crew
  look('sable', { wear: 'coat', fem: 1, coat: [.045, .045, .050], shirt: [.10, .10, .11], leg: [.035, .035, .04], skin: dark, hair: 'slick', hairCol: black, eye: [.08, .045, .025], lip: 1.2, lips: [.15, .06, .055], jaw: .96 });
  look('teo', { wear: 'bomber', coat: [.13, .07, .035], leg: [.07, .09, .14], skin: olive, hair: 'curly', hairCol: dbrown, glasses: 1, eye: [.12, .10, .05], beard: .5, age: .2 });
  look('ilse', { wear: 'coat', fem: 1, coat: [.50, .51, .50], shirt: [.12, .20, .23], leg: [.06, .065, .08], skin: pale, hair: 'bob', hairCol: [.42, .30, .16], eye: [.12, .20, .26], glasses: 1 });
  look('kit', { wear: 'waist', fem: 1, coat: [.05, .05, .06], shirt: [.55, .54, .52], tie: [.10, .02, .03], skin: fair, hair: 'side', hairCol: [.16, .06, .03], eye: [.08, .17, .11], lip: 1.1 });
  // the one who is dreaming
  look('vale', { wear: 'suit', coat: [.06, .064, .080], shirt: [.62, .63, .64], tie: [.05, .08, .16], skin: fair, hair: 'short', hairCol: ash, stubble: .4, eye: [.12, .17, .20], age: .5 });
  look('daughter', { wear: 'bomber', fem: 1, coat: [.40, .28, .05], leg: [.08, .11, .18], skin: fair, hair: 'pony', hairCol: ash, eye: [.12, .17, .20], lip: .95, w: .97 });
  look('rook', { wear: 'bomber', coat: [.07, .075, .07], leg: [.05, .05, .055], skin: olive, hair: 'buzz', hairCol: dbrown, stubble: .6, eye: [.10, .12, .10], age: .3 });
  // people who happen to be there
  look('clerk', { wear: 'waist', coat: [.22, .03, .04], shirt: [.60, .59, .56], tie: [.02, .02, .02], leg: [.035, .035, .04], skin: brown, hair: 'short', hairCol: black, eye: [.08, .05, .03] });
  look('guest', { wear: 'suit', coat: [.30, .28, .24], shirt: [.30, .40, .50], leg: [.26, .24, .20], skin: tanned, hair: 'side', hairCol: grey, beard: .3, beardCol: grey, eye: [.10, .08, .04], age: .9, fat: .8 });
  look('woman', { wear: 'coat', fem: 1, coat: [.28, .05, .06], shirt: [.04, .04, .045], leg: [.03, .03, .035], skin: tanned, hair: 'long', hairCol: black, eye: [.09, .06, .03], lip: 1.2, lips: [.36, .07, .08] });
  look('tech', { wear: 'bomber', coat: [.16, .20, .24], leg: [.12, .12, .12], skin: dark, hair: 'buzz', hairCol: black, beard: .4, eye: [.08, .05, .03], cap: [.10, .12, .15], peak: 1 });
  // armed, in suits
  look('suit1', { hold: 1, wear: 'suit', coat: [.028, .029, .034], shirt: [.58, .58, .58], tie: [.02, .02, .025], skin: fair, hair: 'buzz', hairCol: dbrown, stubble: .35, jaw: 1.06, eye: [.10, .14, .16], glove: [.03, .03, .03] });
  look('suit2', { hold: 1, wear: 'suit', coat: [.050, .052, .060], shirt: [.05, .05, .055], tie: [.16, .02, .03], skin: brown, hair: 'short', hairCol: black, beard: .35, jaw: 1.04, eye: [.08, .05, .03], glove: [.03, .03, .03] });
  look('suit3', { hold: 1, wear: 'coat', fem: 1, coat: [.030, .031, .036], shirt: [.50, .50, .50], skin: olive, hair: 'bun', hairCol: dbrown, eye: [.11, .09, .05], glove: [.03, .03, .03] });
}

// ---------- the workshop: models are made by background workers, kept in the browser for next time, and asked for by name ----------
const Models = typeof document === 'undefined' ? null : (() => {
  const st = {}, VER = (() => { let h = 5381; const s = [Sculpt.surface, Sculpt.build, Sculpt.bake, Sculpt.loft, ...Object.values(People).filter(f => typeof f === 'function'), Hands.sculpt, Hands.bones].map(String).join('') + JSON.stringify([LOOKS, WEAR, Hands.POSES]); for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); })();
  let db = null, crew = null, queue = [], opened = false, broken = false;
  const done = (id, lods, fresh) => { if (st[id] === 2) return; GFX.defModel(id, lods); st[id] = 2; if (fresh && db) try { db.transaction('m', 'readwrite').objectStore('m').put({ v: VER, lods }, id); } catch { } };
  const open = new Promise(ok => { try { const q = indexedDB.open('deadangle-models', 1); q.onupgradeneeded = () => q.result.createObjectStore('m'); q.onsuccess = () => { db = q.result; ok(); }; q.onerror = () => ok(); setTimeout(ok, 1500); } catch { ok(); } }).then(() => { opened = true; run(); });
  // in the one-file version (tools/gift.ps1) the worker's code stands in the page itself
  const sculptor = () => { const t = k => (document.getElementById('s-' + k) || {}).textContent, me = t('sculptor'); return me ? sculptor.url || (sculptor.url = URL.createObjectURL(new Blob([t('maths') + '\n' + t('models') + '\n' + me.replace(/importScripts\(.*?\);/, '')], { type: 'text/javascript' }))) : 'sculptor.js'; };
  function hire() { crew = []; try { const n = clamp((navigator.hardwareConcurrency || 4) - 2, 1, 4); for (let i = 0; i < n; i++) { const w = new Worker(sculptor()); w.busy = null; w.onmessage = e => { const id = w.busy; w.busy = null; if (e.data.lods) done(id, e.data.lods, 1); else { broken = true; st[id] = 0; queue.unshift(id); } run(); }; w.onerror = () => { broken = true; if (w.busy) { queue.unshift(w.busy); w.busy = null; } run(); }; crew.push(w); } } catch { broken = true; } }
  function run() {
    if (!opened) return; while (queue.length) {
      const id = queue[0]; if (st[id] === 2 || !JOBS[id]) { queue.shift(); continue; }
      if (db && st[id] !== 3) { queue.shift(); st[id] = 3; let r; try { r = db.transaction('m').objectStore('m').get(id); } catch { queue.unshift(id); continue; } r.onsuccess = () => { if (r.result && r.result.v === VER) done(id, r.result.lods); else queue.unshift(id); run(); }; r.onerror = () => { queue.unshift(id); run(); }; continue; }
      if (broken) return; if (!crew) hire(); const w = crew.find(w => !w.busy); if (!w) return; queue.shift(); w.busy = id; w.postMessage(id);
    }
  }
  // ask for models; left(ids) says how many are still missing, and makes one on the spot if there are no workers
  const want = (ids, first) => { for (const id of ids) if (!st[id] && JOBS[id]) { st[id] = 1; first ? queue.unshift(id) : queue.push(id); } else if (first && queue.includes(id)) { queue.splice(queue.indexOf(id), 1); queue.unshift(id); } run(); };
  const left = ids => { const L = ids.filter(id => JOBS[id] && st[id] !== 2); if (L.length && opened && broken) { const id = L[0]; const q = queue.indexOf(id); if (q >= 0) { queue.splice(q, 1); done(id, JOBS[id]().map(Sculpt.pack), 1); } } return L.length; };
  const now = id => { if (st[id] !== 2 && JOBS[id]) { done(id, JOBS[id]().map(Sculpt.pack), 1); } };
  return { want, left, now, st, VER, all: () => Object.keys(JOBS), get queue() { return queue.length; }, get broken() { return broken; } };
})();
