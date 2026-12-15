'use strict';
/* gfx.js — tiny instanced WebGL2 renderer.
   Everything on screen is one of five unit meshes stretched by a 3x4 transform, plus the odd stretch of terrain.
   No image files: twenty surface textures with normals are generated on the graphics card at start-up. */

const GFX = (() => {
  const cv = document.getElementById('c');
  const gl = cv.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
  gl.getExtension('OES_texture_float_linear');

  // --- meshes (non-indexed pos+normal) ---
  const faces = [[0, 1, 2], [1, 2, 0], [2, 0, 1]];
  function cubeMesh(grid, p) { // p = superellipsoid exponent; 0 = plain cube
    const out = [];
    const vert = (ax, s, u, v) => {
      const q = [0, 0, 0]; q[ax[0]] = s; q[ax[1]] = u; q[ax[2]] = v;
      if (!p) { const n = [0, 0, 0]; n[ax[0]] = s; out.push(q[0] / 2, q[1] / 2, q[2] / 2, ...n); return; }
      const l = (abs(q[0]) ** p + abs(q[1]) ** p + abs(q[2]) ** p) ** (1 / p);
      out.push(...q.map(c => c / l / 2), ...V.norm(q.map(c => Math.sign(c) * abs(c / l) ** (p - 1))));
    };
    for (const ax of faces) for (const s of [-1, 1])
      for (let i = 0; i < grid.length - 1; i++) for (let j = 0; j < grid.length - 1; j++) {
        const [a, b, c, d] = [grid[i], grid[i + 1], grid[j], grid[j + 1]];
        vert(ax, s, a, c); vert(ax, s, b, c); vert(ax, s, b, d); vert(ax, s, a, c); vert(ax, s, b, d); vert(ax, s, a, d);
      }
    return out;
  }
  function cylMesh(n) {
    const o = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI, A = [cos(a), sin(a)], B = [cos(b), sin(b)];
      const v = (p, y, nx, ny, nz) => o.push(p[0] / 2, y, p[1] / 2, nx, ny, nz);
      v(A, -.5, A[0], 0, A[1]); v(B, -.5, B[0], 0, B[1]); v(B, .5, B[0], 0, B[1]);
      v(A, -.5, A[0], 0, A[1]); v(B, .5, B[0], 0, B[1]); v(A, .5, A[0], 0, A[1]);
      for (const y of [-.5, .5]) { v(A, y, 0, y * 2, 0); v(B, y, 0, y * 2, 0); v([0, 0], y, 0, y * 2, 0); }
    }
    return o;
  }
  function shardMesh() { // a broken lump: a cube with bitten-off corners and a kinked middle, flat shaded
    const r = n => { const s = sin(n * 12.9898) * 43758.5453; return s - floor(s); }, ring = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]], P = [-1, .15, 1].map((y, j) => ring.map(([x, z], i) => { const k = (x && z ? .70 : .94) * (j === 1 ? 1.06 : .84) * (.82 + .26 * r(i * 3 + j * 11)); return [x * k / 2, (y + .34 * (r(i + j * 17) - .5)) / 2, z * k / 2]; })), out = [];
    const tri = (a, b, c) => { let n = V.norm(V.cross(V.sub(b, a), V.sub(c, a))); const m = V.mul(V.add(V.add(a, b), c), 1 / 3); if (V.dot(n, m) < 0) { n = V.mul(n, -1);[b, c] = [c, b]; } for (const p of [a, b, c]) out.push(...p, ...n); };
    for (let j = 0; j < 2; j++) for (let i = 0; i < 8; i++) { const k = (i + 1) % 8; tri(P[j][i], P[j][k], P[j + 1][k]); tri(P[j][i], P[j + 1][k], P[j + 1][i]); } for (const j of [0, 2]) { const c = [.04, (j - 1) * .52, -.05]; for (let i = 0; i < 8; i++) tri(P[j][i], P[j][(i + 1) % 8], c); } return out;
  }
  /* A saloon car in metres, nose to -Z: [painted body and roof, glass]. The body is drawn along its length with the wheel arches cut out of it;
     the cabin is a stack of rounded outlines that lean in towards the roof. */
  function carMesh() {
    const out = [], glass = [], sm = (a, b, t) => { t = clamp((t - a) / (b - a)); return t * t * (3 - 2 * t); };
    const sheet = (G, to) => { // a grid of points with smooth normals
      const n = G.length, m = G[0].length, N = G.map((R, i) => R.map((p, j) => { const a = V.sub(G[min(n - 1, i + 1)][j], G[max(0, i - 1)][j]), b = V.sub(G[i][min(m - 1, j + 1)], G[i][max(0, j - 1)]); let k = V.cross(a, b); if (V.len(k) < 1e-6) k = [0, 1, 0]; k = V.norm(k); return V.dot(k, [p[0], (p[1] - .62) * 1.6, (p[2] - .1) * .22]) < 0 ? V.mul(k, -1) : k; }));
      for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]; for (let t = 0; t < 6; t += 3) { let [a, b, c] = [q[t], q[t + 1], q[t + 2]]; const P = ([u, v]) => G[u][v]; if (V.dot(V.cross(V.sub(P(b), P(a)), V.sub(P(c), P(a))), N[a[0]][a[1]]) < 0) [b, c] = [c, b]; for (const [u, v] of [a, b, c]) to.push(...G[u][v], ...N[u][v]); } }
    };
    const W = [-1.32, 1.32], R = .385, zs = [-2.14, -2.11, -2.03, -1.9, -1.8, -.8, -.5, -.1, .3, .7, 1.84, 1.95, 2.05, 2.11, 2.14]; for (const w of W) { zs.push(w - R - .001, w + R + .001); for (let i = 0; i <= 10; i++) zs.push(w + R * sin((i / 10 - .5) * PI)); } zs.sort((a, b) => a - b);
    const top = z => z < -.9 ? .64 + .13 * sm(-2.14, -1.95, z) + .155 * sm(-2.0, -.9, z) : z < 1.4 ? .925 + .015 * sm(0, 1.4, z) : .94 - .03 * sm(1.4, 2.05, z) - .13 * sm(2.03, 2.14, z), half = z => .90 - .16 * (1 - sm(-2.14, -1.75, z)) - .04 * (1 - sm(-1.9, -.6, z)) - .11 * sm(1.8, 2.14, z);
    for (const s of [1, -1]) sheet(zs.map(z => { const h = half(z), t = top(z); let y = .22 + .10 * (1 - sm(-2.14, -2, z)) + .10 * sm(2, 2.14, z); for (const w of W) if (abs(z - w) < R) y = max(y, .33 + sqrt(R * R - (z - w) ** 2)); const a = max(.46, y + .02), b = max(.64, a + .02); return [[h * .82, y], [h * .972, y + .012], [h * .995, a], [h, b], [h * .985, lerp(b, t, .55)], [h * .93, t - .025], [h * .84, t - .002], [h * .5, t + .018], [0, t + .024]].map(([x, v]) => [x * s, v, z]); }), out);
    for (const e of [-1, 1]) { const z = 2.14 * e, h = half(z), t = top(z), P = [[-h * .82, .32], [h * .82, .32], [h, .5], [h, .6], [h * .9, t], [-h * .9, t], [-h, .6], [-h, .5]]; for (let i = 1; i < 7; i++) for (const k of e < 0 ? [0, i + 1, i] : [0, i, i + 1]) out.push(P[k][0], P[k][1], z, 0, 0, e); }
    const K = 48, ring = (t, o = 0) => { const f = lerp(-1.02, -.30, t), b = lerp(1.56, .82, t), h = lerp(.835, .60, t) + .03 * sin(t * PI) + o, y = lerp(.90, 1.375, t), L = []; for (let i = 0; i <= K; i++) { const a = i / K * 2 * PI, c = cos(a), s = sin(a), p = 2 / 7, x = Math.sign(c) * abs(c) ** p, z = Math.sign(s) * abs(s) ** p; L.push([x * h, y, (f + b) / 2 + z * ((b - f) / 2 + o) + (z < 0 ? -.07 : .05) * (1 - x * x) * abs(z)]); } return L; };
    const T = [0, .2, .4, .6, .8, .95]; sheet(T.map(t => ring(t)), glass);
    const part = (a, b) => sheet(T.concat(1).map(t => ring(t, .008).slice(a, b + 1)), out), q = K / 8; for (const k of [1, 3]) { part(q * k - 1, q * k + 2 - (k === 3 ? 1 : 0)); } for (const k of [5, 7]) part(q * k - 1, q * k + 1); for (const k of [0, K / 2]) { const R2 = T.concat(1).map(t => { const L = ring(t, .007), p = k ? [L[k - 1], L[k], L[k + 1]] : [L[K - 1], L[0], L[1]], m = p[1]; return [[m[0], m[1], m[2] - .05], [m[0], m[1], m[2] + .05]]; }); sheet(R2, out); }
    const crown = (k, y) => ring(1).map(p => [p[0] * k, y, .26 + (p[2] - .26) * k]); sheet([ring(.9, .010), ring(.97, .006), crown(.985, 1.392), crown(.93, 1.408), crown(.7, 1.425), crown(.35, 1.434), crown(.001, 1.436)], out);
    return [out, glass];
  }
  // a weathered boulder that just fills a unit box: a rounded cube pushed in and out, with a few ledges
  function boulderMesh(N = 14) {
    const r = n => { const s = sin(n * 127.1) * 43758.5453; return s - floor(s); }, n3 = p => { const i = p.map(floor), f = p.map((v, k) => { const t = v - i[k]; return t * t * (3 - 2 * t); }), q = (a, b, c) => r((i[0] + a) * 1.7 + (i[1] + b) * 57.3 + (i[2] + c) * 113.9); let s = 0; for (const a of [0, 1]) for (const b of [0, 1]) for (const c of [0, 1]) s += q(a, b, c) * (a ? f[0] : 1 - f[0]) * (b ? f[1] : 1 - f[1]) * (c ? f[2] : 1 - f[2]); return s; };
    const at = d => { const l = (abs(d[0]) ** 4 + abs(d[1]) ** 4 + abs(d[2]) ** 4) ** .25, u = V.mul(d, 1 / l), big = n3([u[0] * 1.3 + 5, u[1] * 1.3 + 5, u[2] * 1.3 + 5]), mid = n3([u[0] * 3 + 9, u[1] * 5 + 9, u[2] * 3 + 9]), ledge = abs(((u[1] * 2.2 + big * 1.6) % 1 + 1) % 1 - .5); return V.mul(u, .5 * (.70 + .30 * big + .12 * mid - .09 * smooth(1 - ledge * 5))); };
    const out = [], g = []; for (let i = 0; i <= N; i++) g.push(tan((i / N * 2 - 1) * PI / 4));
    for (const ax of faces) for (const s of [-1, 1]) { const P = (i, j) => { const q = [0, 0, 0]; q[ax[0]] = s; q[ax[1]] = i; q[ax[2]] = j; return V.norm(q); }, nr = d => { const a = V.norm(V.cross(d, abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), b = V.cross(d, a), e = .05, k = V.norm(V.cross(V.sub(at(V.norm(V.add(d, a, e))), at(V.norm(V.add(d, a, -e)))), V.sub(at(V.norm(V.add(d, b, e))), at(V.norm(V.add(d, b, -e)))))); return V.dot(k, d) < 0 ? V.mul(k, -1) : k; }, G = g.map(i => g.map(j => { const d = P(i, j); return [...at(d), ...nr(d)]; })); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) out.push(...G[i + a][j + b]); }
    return out;
  }
  function tuftMesh() { // a dozen bent blades of grass
    const r = n => { const s = sin(n * 12.9898) * 43758.5453; return s - floor(s); }, out = []; for (let i = 0; i < 13; i++) { const a = i * 2.4, R = .42 * sqrt(r(i + 1)), x = cos(a) * R, z = sin(a) * R, t = a + r(i + 20) * 2, dx = cos(t), dz = sin(t), h = .55 + .45 * r(i + 40), b = .10 + .24 * r(i + 60), w = .034, at = k => [x + dx * b * k * k, h * k, z + dz * b * k * k], L = (k, s) => { const p = at(k), q = w * (1 - k); return [p[0] - dz * q * s, p[1], p[2] + dx * q * s, dx * .25, .95, dz * .25]; }; for (const [k, m] of [[0, .5], [.5, 1]]) { out.push(...L(k, -1), ...L(k, 1), ...L(m, 1)); if (m < 1) out.push(...L(k, -1), ...L(m, 1), ...L(m, -1)); } } return out;
  }
  function leafMesh(K = 210) { // a clump of foliage: leaves scattered over a ball, lit as if it were one round thing
    const r = n => { const s = sin(n * 12.9898) * 43758.5453; return s - floor(s); }, out = []; for (let i = 0; i < K; i++) { const y = 1 - 2 * (i + .5) / K, a = i * 2.39996, q = sqrt(1 - y * y), n = [cos(a) * q, y, sin(a) * q], R = .5 * (.62 + .38 * r(i + 3)), c = V.mul(n, R), t = V.norm(V.add(V.cross(n, [r(i) - .5, r(i + 9) - .5, r(i + 17) - .5]), n, .5 * (r(i + 31) - .5))), b = V.norm(V.cross(t, V.add(n, [r(i + 50) - .5, r(i + 51) - .5, r(i + 52) - .5], 1.3))), L = (.072 + .034 * r(i + 70)) * sqrt(210 / K), W = L * .42, N = V.norm(V.add(n, [0, .35, 0])), P = [V.add(c, t, -L), V.add(c, b, W), V.add(c, t, L), V.add(c, b, -W)]; for (const k of [0, 1, 2, 0, 2, 3]) out.push(...P[k], ...N); } return out;
  }
  const ball = n => cubeMesh(Array.from({ length: n + 1 }, (_, i) => Math.tan((i / n * 2 - 1) * PI / 4)), 2), rbox = [-1, -.8, .8, 1];
  const meshes = [cubeMesh([-1, 1], 0), cylMesh(12), ball(6), cubeMesh([-1, -.82, -.5, 0, .5, .82, 1], 6), shardMesh(), ...carMesh(), boulderMesh(), tuftMesh(), leafMesh()];
  // Coarser versions of the round shapes, for what is small or far away: [near, middle, far, very far]
  const LODS = meshes.map(m => [m, m, m, m]); { const b = [ball(4), ball(3), ball(2)], q = cubeMesh(rbox, 6), c = [cylMesh(8), cylMesh(6)], k = [boulderMesh(8), boulderMesh(5), boulderMesh(4)]; LODS[BALL] = [meshes[BALL], ...b]; LODS[RBOX] = [meshes[RBOX], q, q, meshes[BOX]]; LODS[CYL] = [meshes[CYL], meshes[CYL], ...c]; LODS[BOULD] = [meshes[BOULD], ...k]; // fewer triangles for anything: corners that are close together become one
    const fewer = (m, g) => { const out = [], at = new Map(), q = i => { const k = [0, 1, 2].map(j => Math.round(m[i + j] / g)).join(); let v = at.get(k); if (!v) at.set(k, v = [0, 0, 0, 0, k]); v[0] += m[i]; v[1] += m[i + 1]; v[2] += m[i + 2]; v[3]++; return v; }, V3 = []; for (let i = 0; i < m.length; i += 6) V3.push(q(i)); for (let i = 0; i < V3.length; i += 3) { const [a, b, c] = [V3[i], V3[i + 1], V3[i + 2]]; if (a === b || b === c || a === c) continue; [a, b, c].forEach((v, j) => out.push(v[0] / v[3], v[1] / v[3], v[2] / v[3], ...m.slice((i + j) * 6 + 3, (i + j) * 6 + 6))); } return out; };
    for (const c of [CARB, CARG]) LODS[c] = [meshes[c], meshes[c], fewer(meshes[c], .13), fewer(meshes[c], .28)]; LODS[LEAFS] = [meshes[LEAFS], leafMesh(150), leafMesh(90), leafMesh(45)]; }

  // --- instance batches ---
  // Corners that are the same are sent once and shared: {vb, ib, n: how many corners are drawn, t: size of the numbers in ib}
  function shared(data) {
    const f = data instanceof Float32Array ? data : new Float32Array(data), u = new Int32Array(f.buffer, f.byteOffset, f.length), N = f.length / 6, cap = 1 << Math.ceil(Math.log2(N * 2 + 2)), tab = new Int32Array(cap).fill(-1), out = new Float32Array(f.length), w = new Int32Array(out.buffer), ix = new Uint32Array(N); let k = 0;
    for (let i = 0; i < N; i++) { const a = i * 6; let h = 0; for (let j = 0; j < 6; j++) h = Math.imul(h ^ u[a + j], 0x9E3779B1) ^ h >>> 15; h &= cap - 1; for (;;) { const t = tab[h]; if (t < 0) { tab[h] = k; for (let j = 0; j < 6; j++) w[k * 6 + j] = u[a + j]; ix[i] = k++; break; } let same = true; const b = t * 6; for (let j = 0; j < 6; j++) if (w[b + j] !== u[a + j]) { same = false; break; } if (same) { ix[i] = t; break; } h = h + 1 & cap - 1; } }
    const vb = gl.createBuffer(), ib = gl.createBuffer(), small = k < 65536; gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, out.subarray(0, k * 6), gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, small ? new Uint16Array(ix) : ix, gl.STATIC_DRAW); return { vb, ib, n: N, t: small ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT };
  }
  const STR = 20, SEEN = new Map(), geo = data => { let v = SEEN.get(data); if (!v) SEEN.set(data, v = shared(data)); return v; };
  const M0 = meshes.length, KIND = 4; // every mesh has four kinds of piece: ordinary, small, tiny and huge (see put)
  function vaoOf(ib, g) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, g.vb);
    for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.ib); gl.bindBuffer(gl.ARRAY_BUFFER, ib);
    [[3, 0], [3, 3], [3, 6], [3, 9], [4, 12], [4, 16]].forEach(([n, o], i) => {
      gl.enableVertexAttribArray(i + 2); gl.vertexAttribPointer(i + 2, n, gl.FLOAT, false, STR * 4, o * 4); gl.vertexAttribDivisor(i + 2, 1);
    }); return vao;
  }
  const slot = (mesh, g) => ({ ib: gl.createBuffer(), g, n: 0, mesh: mesh % M0, kind: floor(mesh / M0), v: [] });
  const many = (g, n) => gl.drawElementsInstanced(gl.TRIANGLES, g.n, g.t, 0, n);
  function bind(s, lv) { // the version of this shape for a level of detail
    if (s.g) { gl.bindVertexArray(s.v[0] = s.v[0] || vaoOf(s.ib, s.g)); return s.g; }
    const L = LODS[s.mesh]; lv = clamp(s.kind === 3 ? lv - 2 : lv + s.kind, 0, 3); while (lv && L[lv] === L[lv - 1]) lv--;
    const g = geo(L[lv]); gl.bindVertexArray(s.v[lv] = s.v[lv] || vaoOf(s.ib, g)); return g;
  }
  function mesh(data, col, mat) { // one free-form surface (terrain): positions and normals, already in world space. In tiles of 24 m, so that only those in view are drawn
    const T = new Map(); for (let i = 0; i < data.length; i += 18) { const k = floor((data[i] + data[i + 6] + data[i + 12]) / 72) * 4096 + floor((data[i + 2] + data[i + 8] + data[i + 14]) / 72); let t = T.get(k); if (!t) T.set(k, t = []); t.push(i); }
    const D = new Float32Array(data.length), tiles = []; let o = 0; for (const t of T.values()) { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9], from = o / 6; for (const i of t) { for (let j = 0; j < 18; j += 6) for (let k = 0; k < 3; k++) { const v = data[i + j + k]; if (v < a[k]) a[k] = v; if (v > b[k]) b[k] = v; } D.set(data.subarray(i, i + 18), o); o += 18; } tiles.push({ from, n: o / 6 - from, c: V.mix(a, b, .5), r: V.dist(a, b) / 2 }); }
    const s = slot(0, shared(D)); s.n = 1; s.tiles = tiles;
    gl.bindBuffer(gl.ARRAY_BUFFER, s.ib); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, ...col, 0, mat, 1, 0, 1]), gl.STATIC_DRAW); gl.bindVertexArray(null); return { g: [{ 0: s }, {}, {}, {}] };
  }
  const grid4 = f => [0, 1, 2, 3].map(() => Array.from({ length: M0 * KIND }, (_, m) => f(m)));
  const batches = grid4(m => ({ ...slot(m), a: new Float32Array(STR * 16) })); // rebuilt every frame
  const stage = grid4(() => ({ a: new Float32Array(STR * 16), n: 0 })); let cur = batches;
  gl.bindVertexArray(null);
  // Chunks hold geometry that rarely changes: draw into one between into() and seal(), then show it by passing it to frame()
  const into = () => { cur = stage; for (const l of stage) for (const b of l) b.n = 0; };
  function seal(ch) {
    ch = ch || { ver: 0 }; ch.ver++; ch.d = stage.map(l => { const o = []; l.forEach((b, m) => { if (b.n) o.push({ mesh: m % M0, kind: floor(m / M0), a: b.a.slice(0, b.n * STR), n: b.n }); }); return o; }); cur = batches; return ch;
  }
  const free = ch => { for (const k in pools) pools[k].at.clear(); if (ch && ch.g) for (const l of ch.g) for (const m in l) { for (const v of l[m].v) if (v) gl.deleteVertexArray(v); gl.deleteBuffer(l[m].ib); if (l[m].g) { gl.deleteBuffer(l[m].g.vb); gl.deleteBuffer(l[m].g.ib); } } };
  /* Every order to the graphics card costs time, whatever its size. So the chunks in view are poured together: one buffer for each shape,
     kept until something new comes into view, changes, or comes close enough to need a finer shape. */
  const pools = {}; let big = new Float32Array(STR * 4096);
  const far2 = ch => ch.at ? max(0, hypot(ch.at[0] - eyeP[0], ch.at[1] - eyeP[2]) - 12) * lodK * api.coarse : 0, level = d => d < 8 ? 0 : d < 24 ? 1 : d < 55 ? 2 : 3;
  const bits = [], shapeOf = (mesh, kind, lv) => { const g = LODS[mesh][clamp(kind === 3 ? lv - 2 : lv + kind, 0, 3)]; return g === meshes[BOX] && (mesh !== BOX || kind === 1 || kind === 2) ? bits : g; };
  function pool(key, list, up) {
    const P = pools[key] || (pools[key] = { at: new Map(), g: [new Map(), new Map(), new Map(), new Map()], age: 0 }); let ok = P.coarse === api.coarse && P.at.size > 0 || !list.length; P.age++;
    for (const ch of list) { const e = P.at.get(ch); if (!e || e.ver !== ch.ver || e.lv > level(far2(ch))) { ok = false; break; } } if (ok && !(P.age > 60 && P.at.size > list.length * 2.2 + 8)) return P;
    P.age = 0; P.ver = (P.ver || 0) + 1; P.coarse = api.coarse; P.at.clear(); const all = list.wide || list; for (const ch of all) P.at.set(ch, { ver: ch.ver, d: far2(ch), lv: level(far2(ch) * .86 - 1.5) });
    for (let i = 0; i < 3; i++) {
      const G = P.g[i], got = new Map(); for (const b of G.values()) b.n = 0;
      for (const ch of i === BLEND ? [...all].reverse() : all) { const e = P.at.get(ch); for (const s of ch.d[i]) { if (s.mesh !== CYL && (s.kind === 2 && e.d > 22 || s.kind === 1 && e.d > 120)) continue; const n = s.mesh === TUFT && e.d > 40 ? Math.ceil(s.n * (e.d > 75 ? .3 : .6)) : s.n, k = shapeOf(s.mesh, s.kind, e.lv + up); let l = got.get(k); if (!l) got.set(k, l = { n: 0, p: [] }); l.n += n; l.p.push(n === s.n ? s.a : s.a.subarray(0, n * STR)); } }
      for (const [k, l] of got) { let b = G.get(k); if (!b) { const ib = gl.createBuffer(), g = geo(k === bits ? meshes[BOX] : k); G.set(k, b = { ib, g, vao: vaoOf(ib, g), solid: k === meshes[BOX] }); } if (l.n * STR > big.length) big = new Float32Array(l.n * STR * 1.5 | 0); let o = 0; for (const a of l.p) { big.set(a, o); o += a.length; } b.n = l.n; gl.bindBuffer(gl.ARRAY_BUFFER, b.ib); gl.bufferData(gl.ARRAY_BUFFER, big.subarray(0, o), gl.DYNAMIC_DRAW); }
    } gl.bindVertexArray(null); return P;
  }

  /* put(layer, mesh, transform, size, colour, {m: material, e: emissive, a: alpha, t: taper}) */
  let ghost = 0; // while set, solid things are drawn as a faint shimmer (cloaks)
  function put(layer, mesh, m, s, c, o = {}) {
    if (ghost && layer !== BLEND) { layer = BLEND; o = { m: MAT.GLASS, a: ghost }; c = V.mix(c, [.6, .8, .9], .8); }
    const q = layer === VIEW ? 0 : mesh === CYL ? max(abs(s[0]), abs(s[2])) : max(abs(s[0]), abs(s[1]), abs(s[2])), k = !q || mesh === LEAFS ? 0 : q < .07 ? 2 : q < .3 ? 1 : q > 5 ? 3 : 0;
    const b = cur[layer][mesh + k * M0];
    if ((b.n + 1) * STR > b.a.length) { const n = new Float32Array(b.a.length * 2); n.set(b.a); b.a = n; }
    const a = b.a; let i = b.n++ * STR;
    a[i] = m[0] * s[0]; a[i + 1] = m[1] * s[0]; a[i + 2] = m[2] * s[0];
    a[i + 3] = m[3] * s[1]; a[i + 4] = m[4] * s[1]; a[i + 5] = m[5] * s[1];
    a[i + 6] = m[6] * s[2]; a[i + 7] = m[7] * s[2]; a[i + 8] = m[8] * s[2];
    a[i + 9] = m[9]; a[i + 10] = m[10]; a[i + 11] = m[11];
    a[i + 12] = c[0]; a[i + 13] = c[1]; a[i + 14] = c[2]; a[i + 15] = o.e || 0;
    a[i + 16] = o.m || 0; a[i + 17] = o.a === undefined ? 1 : o.a; a[i + 18] = o.add || 0; a[i + 19] = o.t === undefined ? 1 : o.t;
  }
  // Tapered cylinder between two points
  function limb(layer, p, q, r1, r2, c, o = {}) {
    const d = V.sub(q, p), l = V.len(d) || 1e-4, y = V.mul(d, 1 / l);
    const x = V.norm(V.cross(y, abs(y[1]) > .95 ? [1, 0, 0] : [0, 1, 0])), z = V.cross(x, y);
    put(layer, CYL, [...x, ...y, ...z, ...V.mix(p, q, .5)], [r1 * 2, l, r1 * 2], c, { ...o, t: r2 / r1 });
  }
  // --- sculpted models (see models.js): smooth skinned meshes with a colour and a material in every vertex ---
  const models = {}, mq = [[], [], [], []]; let cu = null, eyeP = [0, 0, 0], lodK = 1, vpN = null, reach = 0, mid = [0, 0];
  function defModel(id, lods) { // each lod: {p, n, c (rgb as square roots, material), bi, bw, i}
    if (models[id]) dropModel(id); models[id] = lods.map(d => {
      const { buf, i, N } = d.buf ? d : Sculpt.pack(d);
      const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
      [[0, 3, gl.FLOAT, false, 0], [1, 3, gl.FLOAT, false, 12], [8, 4, gl.UNSIGNED_BYTE, true, 24], [9, 4, gl.UNSIGNED_BYTE, false, 28], [10, 4, gl.UNSIGNED_BYTE, true, 32]].forEach(([l, n, t, z, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t, z, 36, o); });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW); gl.bindVertexArray(null);
      return { vao, vb, ib, n: i.length, t: N < 65536 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT };
    });
  }
  const dropModel = id => { for (const m of models[id] || []) { gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); } delete models[id]; };
  // ids: one model or several sharing the same bones (3x4 matrices). o: {t: cloth colour, e: glow, a: alpha, c: centre, r: radius, g: strength of glowing parts, f: finer or coarser lod, far: draw no further}
  function model(layer, ids, bones, o = {}) {
    const B = new Float32Array(bones.length * 12); bones.forEach((m, i) => { for (let j = 0; j < 3; j++) { const k = i * 12 + j * 4; B[k] = m[j]; B[k + 1] = m[3 + j]; B[k + 2] = m[6 + j]; B[k + 3] = m[9 + j]; } });
    let t = o.t || [1, 1, 1], x = [o.e || 0, o.a === undefined ? 1 : o.a, -1, o.g === undefined ? 2.5 : o.g]; if (ghost && layer !== BLEND) { layer = BLEND; t = [.6, .8, .9]; x = [0, ghost, MAT.GLASS, 0]; }
    mq[layer].push({ ids: typeof ids === 'string' ? [ids] : ids, B, t, x, c: o.c || [bones[0][9], bones[0][10], bones[0][11]], r: o.r || 1.3, f: o.f || 1, far: o.far || 1e9 });
  }
  function drawModels(i) {
    const q = mq[i]; if (!q.length || !cu) return; const u = cu.u; gl.uniform1f(u.mdl, 1);
    for (const m of q) {
      const d = V.dist(m.c, eyeP); if (d > m.far) continue;
      if (vpN) { const c = m.c, w = vpN[3] * c[0] + vpN[7] * c[1] + vpN[11] * c[2] + vpN[15]; if (w < -m.r) continue; const x = vpN[0] * c[0] + vpN[4] * c[1] + vpN[8] * c[2] + vpN[12], y = vpN[1] * c[0] + vpN[5] * c[1] + vpN[9] * c[2] + vpN[13], k = max(w, .1) + m.r * 2.6; if (abs(x) > k || abs(y) > k) continue; }
      else if (hypot(m.c[0] - mid[0], m.c[2] - mid[1]) > reach) continue;
      gl.uniform4fv(u.BN, m.B); if (u.tint) { gl.uniform4f(u.tint, m.t[0], m.t[1], m.t[2], 0); gl.uniform4fv(u.mx, m.x); }
      const k = d * lodK * m.f, lv = i === VIEW ? 0 : k < 3.4 ? 0 : k < 12 ? 1 : k < 32 ? 2 : 3;
      for (const id of m.ids) { const L = models[id]; if (!L) continue; const g = L[min(lv + (vpN || i === VIEW ? 0 : 1), L.length - 1)]; if (!g.n) continue; gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.n, g.t, 0); }
    }
    gl.uniform1f(u.mdl, 0);
  }
  const clear = () => { for (const l of batches) for (const b of l) b.n = 0; for (const q of mq) q.length = 0; };
  let shown = null; // the pool to draw from
  function drawLayer(i, upload, part = 3) {
    const sh = cu === shadow, pre = cu !== main && !sh, up = i === VIEW ? 0 : sh ? 1 : 0;
    if (part & 1 && shown && i !== VIEW) for (const s of shown.g[i].values()) if (s.n && (!pre || s.solid)) { gl.bindVertexArray(s.vao); many(s.g, s.n); }
    if (part & 2) for (const b of batches[i]) if (b.n) {
      if (upload) { gl.bindBuffer(gl.ARRAY_BUFFER, b.ib); gl.bufferData(gl.ARRAY_BUFFER, b.a.subarray(0, b.n * STR), gl.DYNAMIC_DRAW); }
      many(bind(b, up), b.n);
    }
    if (part & 2) drawModels(i);
  }

  const sendAll = () => { for (const b of batches[SOLID]) if (b.n) { gl.bindBuffer(gl.ARRAY_BUFFER, b.ib); gl.bufferData(gl.ARRAY_BUFFER, b.a.subarray(0, b.n * STR), gl.DYNAMIC_DRAW); } };
  // --- shaders ---
  const H = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2DShadow;precision highp sampler2DArray;\n';
  const VS = H + `
layout(location=0) in vec3 p; layout(location=1) in vec3 n;
layout(location=2) in vec3 ax; layout(location=3) in vec3 ay; layout(location=4) in vec3 az; layout(location=5) in vec3 at;
layout(location=6) in vec4 col; layout(location=7) in vec4 ex;
layout(location=8) in vec4 vcm; layout(location=9) in vec4 vbi; layout(location=10) in vec4 vbw;
uniform vec4 BN[120],tint,mx; uniform float mdl; // sculpted models: up to 40 bones, and a colour and material for every vertex
uniform mat4 VP; out vec3 wp,wn,lp,sz,ln; out vec4 vc; flat out vec4 vx; invariant gl_Position;
void main(){ if(mdl>.5){ vec4 a=vec4(0),b=vec4(0),c=vec4(0); for(int i=0;i<4;i++){ int k=int(vbi[i]+.5)*3; float w=vbw[i]; a+=BN[k]*w; b+=BN[k+1]*w; c+=BN[k+2]*w; } vec4 P4=vec4(p,1.); vec3 W=vec3(dot(a,P4),dot(b,P4),dot(c,P4)); wp=W; wn=normalize(vec3(dot(a.xyz,n),dot(b.xyz,n),dot(c.xyz,n))); sz=vec3(1.); lp=p; ln=n;
  float mt=floor(vcm.a*255.+.5); bool gw=mt==36.,cl=mt==6.||mt==29.; if(gw) mt=0.; vc=vec4(vcm.rgb*vcm.rgb*(cl?tint.rgb:vec3(1.)),gw?mx.w:mx.x); if(mx.z>=0.){ mt=mx.z; vc=tint; } vx=vec4(mt,mx.y,0.,1.); gl_Position=VP*vec4(wp,1.); return; }
 vec3 q=p; q.xz*=mix(1.,ex.w,p.y+.5);
 wp=ax*q.x+ay*q.y+az*q.z+at; vec3 l2=vec3(dot(ax,ax),dot(ay,ay),dot(az,az))+1e-9;
 wn=normalize(ax*n.x/l2.x+ay*n.y/l2.y+az*n.z/l2.z); sz=sqrt(l2); lp=p; ln=n; vc=col; vx=ex; gl_Position=VP*vec4(wp,1.); }`;
  // ---------- surface textures, painted once by the graphics card at start-up ----------
  // Twenty tileable layers. TA: r brightness (.5 = neutral), g how much of the second colour shows (rust, mortar, dirt), b roughness, a height. TN: normal.
  const GEN = H + `in vec2 uv; out vec4 O; uniform int L;
float h1(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
vec2 h2(vec2 p){return vec2(h1(p),h1(p+17.3));}
float n(vec2 p,vec2 per){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(h1(mod(i,per)),h1(mod(i+vec2(1,0),per)),f.x),mix(h1(mod(i+vec2(0,1),per)),h1(mod(i+vec2(1,1),per)),f.x),f.y);}
float fb(vec2 u,vec2 per,int o){float a=.5,s=0.,t=0.;for(int i=0;i<o;i++){s+=a*n(u*per+float(i)*per*3.,per);t+=a;a*=.55;per*=2.;}return s/t;}
float fb(vec2 u,float p,int o){return fb(u,vec2(p),o);}
vec4 vo(vec2 u,vec2 per){vec2 p=u*per,i=floor(p),f=fract(p);float a=9.,b=9.;vec2 id=vec2(0);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y),c=mod(i+g,per),o=h2(c);float d=length(g+o-f);if(d<a){b=a;a=d;id=c;}else if(d<b)b=d;}return vec4(a,b,h1(id+5.),b-a);}
float crack(vec2 u,float per,float w){vec2 q=u+(vec2(fb(u,8.,4),fb(u+.5,8.,4))-.5)*.16;return 1.-smoothstep(0.,w,vo(q,vec2(per)).w);}
float scr(vec2 u,vec2 per){return smoothstep(.86,.97,n(u*per,per))*smoothstep(.45,.75,fb(u,5.,3));}
void main(){ vec2 u=uv; float a=.5,m=0.,r=.7,z=.5; float f=fb(u,6.,6),g=fb(u+.37,24.,4),e=n(u*256.,vec2(256)),e2=n(u*512.,vec2(512));
 if(L==0){ float tr=fb(u+vec2(g*.02),vec2(14.,9.),5); float ck=crack(u,3.,.045)*smoothstep(.5,.62,fb(u+.2,3.,3)); float ch=smoothstep(.665,.69,f*.7+g*.3+.04*e); z=.6+.22*tr+.05*e-.5*ck-.35*ch; a=.5*(.84+.26*tr+.07*e); a*=1.-.6*ck; m=ch; r=.78-.12*tr; }
 else if(L==1){ vec2 p=u*vec2(128.,64.);p.x+=.5*mod(floor(p.y),2.);vec2 q=fract(p)-.5;float t=1.-smoothstep(.1,.62,length(q*vec2(1.,.9)));float id=h1(mod(floor(p),vec2(128.,64.))); z=.3+.5*t+.2*e2; a=.5*(.62+.5*t+.28*id+.1*e); a*=.82+.3*f; m=smoothstep(.62,.8,f)*.35; r=1.; }
 else if(L==2){ vec2 p=u*vec2(2.,4.),q=abs(fract(p)-.5)/vec2(2.,4.);float gr=smoothstep(.0,.006,min(.25-q.x,.125-q.y)-.004);vec4 v=vo(u,vec2(56.));float ho=smoothstep(.22,.12,v.x)*step(.45,v.z);float fis=smoothstep(.66,.72,fb(u,vec2(40.,26.),3)); z=.35+.5*gr-.35*ho-.25*fis; a=.5*(.9+.12*h1(floor(p))+.08*e)*mix(.45,1.,gr)*(1.-.55*ho)*(1.-.3*fis); float st=fb(u+.6,3.,4);m=smoothstep(.6,.7,st)*.55-smoothstep(.72,.8,st)*.25; r=.95; }
 else if(L==3){ vec2 w=vec2(u.x+(fb(u,vec2(3.,2.),4)-.5)*.10,u.y);float k=0.;for(int i=0;i<3;i++){vec2 c=vec2(h1(vec2(i,3)),h1(vec2(i,9)));vec2 d=fract(u-c+.5)-.5;d.y*=.45;float l=length(d);k=max(k,smoothstep(.045,.0,l));w.x+=d.x*.6*smoothstep(.16,0.,l);}
   float ri=.5+.5*sin((w.x*16.+fb(w,vec2(4.,1.),3)*1.6)*6.2832);float gr=fb(w,vec2(90.,3.),4),po=smoothstep(.62,.85,n(w*vec2(220.,9.),vec2(220.,9.))); z=.6+.2*gr-.35*po+.1*ri; a=.5*(.66+.34*ri+.36*gr)*(1.-.45*po)*(1.-.5*k); m=k*.5; r=.42+.2*gr+.2*po; }
 else if(L==4){ float st=n(u*vec2(6.,420.),vec2(6.,420.)),s=max(scr(u,vec2(9.,260.)),scr(u.yx+.3,vec2(7.,300.)));float ru=smoothstep(.60,.70,f*.75+g*.3),de=fb(u+.7,5.,3); z=.6+.08*st+.12*de-.22*s-.2*ru*g; a=.5*(.80+.16*st+.16*de+.35*s); a*=1.-.2*smoothstep(.5,.7,fb(u,vec2(30.,3.),4)); m=ru*(.55+.45*g); r=mix(.30+.12*st+.12*de,.92,ru); }
 else if(L==5){ vec2 p=u*110.;float w=mod(floor(p.x)+floor(p.y),2.);vec2 q=abs(fract(p)-.5);float t=mix(1.-q.x*q.x*3.,1.-q.y*q.y*3.,w);vec2 rp=abs(fract(u*11.)-.5);float rs=smoothstep(.46,.5,max(rp.x,rp.y)); float ca=fb(u+vec2(g*.03),7.,4); z=.35+.3*t+.25*rs+.25*fb(u,4.,3); a=.5*(.72+.3*t+.12*rs); a*=ca>.56?.62:ca>.44?1.:1.35; r=.95; }
 else if(L==6){ vec2 p=u*72.;float w=mod(floor(p.x)+floor(p.y),2.);vec2 q=fract(p)-.5;float t=w>.5?(1.-q.x*q.x*3.6):(1.-q.y*q.y*3.6);float id=h1(mod(floor(p*vec2(1.,.25)),vec2(72.,18.))); z=.2+.7*t; a=.5*(.55+.5*t+.2*id+.12*e); r=1.; }
 else if(L==7){ vec2 p=u*4.,i=floor(p),q=abs(fract(p)-.5);float d=.5-max(q.x,q.y),gr=smoothstep(.010,.024,d+.006*(g-.5));float id=h1(i+3.);vec2 w=u+id*3.7;w=fract(w);float ve=1.-smoothstep(0.,.10,abs(fb(w+vec2(fb(w,5.,4)*.16),4.,5)-.5));float ch=smoothstep(.72,.75,f*.5+n(u*40.,vec2(40.))*.5)*smoothstep(.08,.0,d); z=.2+.6*gr*(1.-.5*ch)+.06*(id-.5); a=.5*(.86+.24*id+.14*(f-.5)-.30*ve*step(.25,id)); a*=mix(.8,1.,smoothstep(0.,.07,d)); m=max(1.-gr,ch); r=mix(.8,.16+.30*smoothstep(.4,.7,fb(u,9.,5)),gr); }
 else if(L==8){ vec2 b=u*vec2(4.,16.);float ro=floor(b.y);b.x+=.5*mod(ro,2.);vec2 id=vec2(mod(floor(b.x),4.),ro),q=fract(b);vec2 d2=min(q,1.-q)/vec2(4.,16.);float d=min(d2.x,d2.y)+.0035*(g-.5)+.002*(e-.5);float br=smoothstep(.0028,.0075,d);float hi=h1(id),pit=smoothstep(.66,.8,n(u*90.,vec2(90.)));float ck=crack(u,5.,.05)*step(.7,hi); z=.12+br*(.62+.12*hi+.14*(fb(u,40.,3)-.5)-.2*pit-.3*ck)+(1.-br)*.1*e; a=.5*mix(.8+.2*e,(.60+.62*hi)*(.82+.3*g)*(1.-.4*pit)*(1.-.5*ck),br); a*=mix(.75,1.1,f); m=1.-br; r=.9-.1*br; }
 else if(L==9){ vec2 q=abs(u-.5);float se=smoothstep(.0035,.0015,abs(.498-max(q.x,q.y)));vec2 hq=abs(fract(u*2.)-.5);float hl=smoothstep(.030,.022,length(hq));vec4 v=vo(u,vec2(64.));float po=smoothstep(.20,.10,v.x)*step(.72,v.z);float ck=crack(u+.1,2.,.018)*smoothstep(.48,.6,fb(u+.8,3.,3));float wd=n(u*vec2(150.,3.),vec2(150.,3.)); float sk=smoothstep(.52,.8,fb(vec2(u.x,u.y*.25),vec2(26.,4.),4)); z=.65+.12*f+.05*wd-.5*se-.5*hl-.4*po-.5*ck; a=.5*(.78+.30*f+.10*wd+.08*e)*(1.-.55*se)*(1.-.6*hl)*(1.-.45*po)*(1.-.6*ck)*(1.-.22*sk); m=smoothstep(.66,.8,fb(u+.43,vec2(18.,3.),4))*.5; r=.62+.3*g; }
 else if(L==10){ vec4 v=vo(u,vec2(90.)),w=vo(u+.3,vec2(44.));float st=smoothstep(.55,.15,v.x),sb=smoothstep(.45,.1,w.x)*step(.55,w.z);float ck=crack(u,3.,.03)*smoothstep(.45,.55,f); z=.3+.35*max(st*.8,sb)-.6*ck; a=.5*(.55+.45*st*v.z+.5*sb*w.z+.2*e)*(1.-.7*ck); m=smoothstep(.62,.64,fb(u+.5,2.,3))*.5; r=.9; }
 else if(L==11){ vec4 v=vo(u+vec2(g*.03),vec2(12.)),w=vo(u,vec2(60.));float ag=smoothstep(.5,.2,w.x)*step(.5,w.z);z=.35+.5*fb(u,10.,6)-.3*smoothstep(.1,0.,v.w)+.16*ag; a=.5*(.55+.5*f+.28*g+.35*ag*w.z); a*=1.-.35*smoothstep(.08,0.,v.w); r=.95; }
 else if(L==12){ float s=max(scr(u,vec2(12.,330.)),scr(u.yx+.1,vec2(9.,280.)));float ch=smoothstep(.735,.75,fb(u+.11,9.,5)+.06*e),op=fb(u,70.,2); z=.7+.08*op-.2*s-.5*ch; a=.5*(.88+.10*op+.16*(f-.5)+.22*s); a*=1.-.22*smoothstep(.5,.8,fb(u,vec2(22.,3.),4)); m=max(ch,s*.35); r=.42+.25*f+.2*s; }
 else if(L==13){ vec2 w=u+vec2(fb(u,3.,4),fb(u+.4,3.,4))*.16;float am=smoothstep(.25,.7,fb(u+.2,3.,3));float s=w.y*26.+(fb(w,vec2(4.,3.),3)-.5)*2.6;float ri=fract(s);ri=ri<.72?ri/.72:(1.-ri)/.28;ri=smoothstep(0.,1.,ri);vec4 v=vo(u,vec2(50.));float pe=smoothstep(.3,.1,v.x)*step(.93,v.z); z=.25+.4*ri*am+.07*e+.05*e2+.35*pe+.15*f; a=.5*(.86+.16*ri*am+.10*e+.10*e2+.1*f); m=pe*.8; r=.95; }
 else if(L==14){ float l=fb(u,4.,6),dr=fb(u,vec2(5.,22.),4);vec4 v=vo(u,vec2(120.)); z=.3+.5*l+.15*dr+.06*e2; a=.5*(.90+.12*l+.05*dr+.35*step(.985,v.z)*smoothstep(.3,.1,v.x)); m=smoothstep(.58,.78,fb(u+.3,3.,4))*.5; r=.75-.4*m; }
 else if(L==15){ vec2 w=u+vec2(0.,(fb(u,vec2(3.,4.),4)-.5)*.14);float s=fb(vec2(w.x*.12,w.y),vec2(8.,22.),4),st=floor(s*9.)/9.;vec4 v=vo(u+vec2(fb(u,5.,4)-.5,fb(u+.4,5.,4)-.5)*.5,vec2(3.,2.));float ck=smoothstep(.035,0.,v.w)*smoothstep(.42,.62,fb(u+.7,4.,3)); z=.1+.5*st+.25*fb(u,16.,5)-.4*ck+.12*v.z; a=.5*(.58+.5*s+.30*g+.1*v.z)*(1.-.5*ck); m=smoothstep(.6,.75,f)*.45; r=.9; }
 else if(L==16){ float b=0.,c=0.;for(int i=0;i<4;i++){float k=float(i);vec2 d=vec2(cos(k*2.1),sin(k*2.1));vec2 q=u*vec2(60.+8.*k)+k*7.;float t=n(vec2(q.x,q.y*.22+floor(q.x)*1.7+k),vec2(60.+8.*k,64.));float x=1.-abs(fract(q.x)-.5)*2.;t=t*x;if(t>b){b=t;c=h1(vec2(mod(floor(q.x),60.+8.*k),k));}} z=.1+.85*b; a=.5*(.38+.95*b*(.6+.6*c)); m=smoothstep(.56,.7,f)*smoothstep(.5,.2,b); r=.9; }
 else if(L==17){ vec2 p=u*vec2(4.,3.);p.y+=.5*mod(floor(p.x),2.);vec2 q=fract(p)-.5;q.x=abs(q.x);float an=atan(q.y,q.x),l=length(q*vec2(1.25,1.));float pe=.23+.09*cos(an*5.)+.05*cos(an*9.+1.);float mo=smoothstep(.02,.0,abs(l-pe)-.012)+smoothstep(.015,0.,l-.07-.025*cos(an*6.));mo+=smoothstep(.014,.0,abs(abs(q.x)-.49+.035*sin(q.y*12.566))-.004); mo=min(mo,1.);float tear=smoothstep(.70,.715,f*.6+fb(u,11.,4)*.4); z=.5+.14*mo+.04*e-.3*tear; a=.5*(.92+.08*e)*(.86+.24*f)*(1.-.25*smoothstep(.5,.8,fb(u,vec2(20.,2.),4))); a=mix(a,.42,tear); m=mo*.62*(1.-tear); r=mix(.8,.5,mo); }
 else if(L==18){ vec2 p=u*8.,i=floor(p);float al=mod(i.x+i.y,2.);vec2 q=fract(p);q=al>.5?q.yx:q;float pl=floor(q.x*4.),id=h1(mod(i,8.)*7.+pl);float x=fract(q.x*4.);float d=min(min(x,1.-x)*.25,min(q.y,1.-q.y));float gp=smoothstep(.006,.016,d);vec2 w=fract(vec2(q.x*.5+id*3.,q.y*.12+id*5.));float gr=fb(w,vec2(60.,6.),4); z=.2+.6*gp+.08*gr; a=.5*(.62+.36*id+.42*gr)*mix(.4,1.,gp); m=0.; r=mix(.8,.24+.3*fb(u,7.,4),gp); }
 else { vec2 b=u*vec2(3.,6.);float ro=floor(b.y);b.x+=.5*mod(ro,2.);vec2 id=vec2(mod(floor(b.x),3.),ro),q=fract(b);vec2 d2=min(q,1.-q)/vec2(3.,6.);float d=min(d2.x,d2.y)+.012*(g-.5);float br=smoothstep(.002,.016,d),hi=h1(id+2.);float er=fb(u,vec2(10.,34.),5),pit=smoothstep(.62,.75,fb(u+.2,36.,3)); z=.08+br*(.5+.14*hi+.25*(er-.5)-.25*pit); a=.5*(.70+.34*hi+.34*(er-.4))*(1.-.3*pit)*mix(.6,1.,br); m=(1.-br)*.6; r=.92; }
 O=vec4(clamp(a,0.,1.),clamp(m,0.,1.),clamp(r,0.,1.),clamp(z,0.,1.)); }`;
  const GNR = H + `in vec2 uv; out vec4 O; uniform sampler2DArray TA; uniform int L; uniform float px;
float z(vec2 o){return textureLod(TA,vec3(uv+o*px,float(L)),0.).a;}
void main(){ vec2 d=vec2(z(vec2(-1,0))-z(vec2(1,0)),z(vec2(0,-1))-z(vec2(0,1)))*1.5+vec2(z(vec2(-3,0))-z(vec2(3,0)),z(vec2(0,-3))-z(vec2(0,3)))*.5; d*=px*1024.*2.2; O=vec4(d/sqrt(1.+dot(d,d))*.5+.5,0,1); }`;

  const FS = H + `
in vec3 wp,wn,lp,sz,ln; in vec4 vc; flat in vec4 vx; out vec4 O;
uniform vec4 cut,zr,zl; uniform vec2 scr; uniform float zo,pv,mdl; uniform sampler2D PT; // seeing only one dream at a time, and through a door into the next
uniform vec3 eye,fdir,fogc,skya,sund,sunf; uniform float cl[256],cn,flash,time,bevel,fogd,vm,stB,stT,shb; uniform mat4 SM; uniform vec2 mapS;
uniform sampler2DArray LM,LD,TA,TN; uniform sampler2DShadow SH; uniform vec4 dp[8]; uniform vec3 dc[8];
const int TL[36]=int[36](12,0,1,2,3,4,5,6,-1,-1,7,-1,8,9,10,-1,-1,11,13,14,15,16,17,18,19,-1,-1,-1,-1,6,4,12,10,-1,-1,5);
const float TS[36]=float[36](.9,.4,1.,.5,1.,.8,2.2,2.2,0.,0.,.3125,0.,.5,.33333,.5,0.,0.,.9,.25,.25,.16,1.35,.55,.42,.33333,0.,0.,0.,0.,8.,2.2,5.,4.,0.,0.,8.);
const float NS[36]=float[36](.30,.55,.8,.5,.5,.35,.8,.8,0.,0.,.55,0.,1.1,.85,1.,0.,0.,1.3,1.1,.9,1.5,1.2,.35,.6,1.2,0.,0.,0.,0.,.4,.14,.3,.4,0.,0.,.5);
const vec3 T2[36]=vec3[36](vec3(.26,.26,.26),vec3(.36,.33,.29),vec3(.10,.09,.08),vec3(.26,.18,.10),vec3(.05,.03,.02),vec3(.21,.085,.03),vec3(.1),vec3(.1),vec3(0),vec3(0),vec3(.13,.12,.11),vec3(0),vec3(.30,.28,.25),vec3(.17,.11,.06),vec3(.03),vec3(0),vec3(0),vec3(.2),vec3(.22,.15,.10),vec3(.40,.55,.70),vec3(.22,.21,.14),vec3(.10,.07,.04),vec3(.46,.33,.13),vec3(.03),vec3(.34,.24,.15),vec3(0),vec3(0),vec3(0),vec3(0),vec3(.1),vec3(.1),vec3(.02),vec3(.03),vec3(0),vec3(0),vec3(.1));
float pw(vec2 p){ vec2 q=mod(floor(p/24.),cn); return cl[int(q.y)*int(cn)+int(q.x)]; }
float h(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec4 a=fract(sin(vec4(0.,57.,113.,170.)+dot(mod(i,97.),vec3(1.,57.,113.)))*43758.5453),b=fract(sin(vec4(1.,58.,114.,171.)+dot(mod(i,97.),vec3(1.,57.,113.)))*43758.5453); vec4 x=mix(a,b,f.x); return mix(mix(x.x,x.y,f.y),mix(x.z,x.w,f.y),f.z); }
float h2(vec2 p){p=mod(p,199.);return fract(sin(dot(p,vec2(12.9898,78.233)))*4375.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return ns(p)*.5+ns(p*2.1)*.3+ns(p*4.3)*.2;}
vec2 at3(vec3 p){return vec2(p.x+p.z,p.y);}
void main(){
 vec3 N=normalize(wn),E=normalize(eye-wp); int m=int(vx.x+.5); if(m==9&&dot(N,E)<0.) discard; float D=length(eye-wp);
 float ly=clamp(floor((wp.y+N.y*.15+.02)/3.6),0.,2.);
 if(dot(vec4(wp,1.),cut)<0.||(zo>.5&&(wp.x<zr.x||wp.z<zr.y||wp.x>zr.z||wp.z>zr.w))) discard;
 if(m==28){ if(ln.z<.5||dot(N,E)<0.) discard; O=vec4(mix(pv>.5&&vx.y>.5?texture(PT,gl_FragCoord.xy/scr).rgb:vc.rgb*(.6+.5*smoothstep(1.2,.1,length(lp.xy)*1.6)),fogc,1.-exp(-D*fogd)),1.); return; }
 if(m==8){ float f=abs(dot(N,E)); float a=f*f*f*f*vx.y*smoothstep(0.,.25,wp.y+.05); vec3 c=vc.rgb;
   if(vc.a<=0.){ c*=texture(LM,vec3(wp.xz/mapS,ly)).rgb*pw(wp.xz)*.8+.03+skya*.3; for(int i=0;i<8;i++){vec3 d=dp[i].xyz-wp;c+=vc.rgb*dc[i]*max(0.,1.-length(d)/dp[i].w)*.4;} } else c*=vc.a;
   O=vec4(c*a,a*(1.-vx.z)); return; }
 if(m==27){ float f=1.-abs(dot(N,E)); vec2 q=vec2(atan(ln.z,ln.x)*3.,asin(clamp(ln.y,-1.,1.))*3.6)*2.; vec2 s=vec2(1.,1.732),a1=mod(q,s)-s*.5,b1=mod(q+s*.5,s)-s*.5; vec2 g=dot(a1,a1)<dot(b1,b1)?a1:b1; float e=smoothstep(.40,.5,max(abs(g.x),dot(abs(g),vec2(.5,.866)))); float w=.5+.5*sin(wp.y*5.-time*5.); float a=(f*f*.55+e*(.14+.25*w)+.03)*vx.y; O=vec4(vc.rgb*a*(1.2+vc.a),a*.15); return; }
 vec3 an=abs(ln); bool M=mdl>.5; bool world=!M&&(m==1||m==2||m==3||m==10||m==12||m==13||m==14||(m>17&&m<25)||m==26||m==37);
 vec3 P=M?lp:world?wp:lp*sz+(m<25?fract(vc.rgb*7.3)*2.:vec3(0)); vec3 aw=world?abs(N):an;
 bool ay=aw.y>.6,ax2=!ay&&aw.x>aw.z; vec3 gx=dFdx(P),gy=dFdy(P); vec2 uv=ay?P.xz:ax2?P.zy:P.xy,ux=ay?gx.xz:ax2?gx.zy:gx.xy,uy=ay?gy.xz:ax2?gy.zy:gy.xy;
 vec3 c=vc.rgb; float rough=.7,spec=.04,edge=0.;
 vec2 mu=clamp(wp.xz+N.xz*.36,zl.xy,zl.zw)/mapS; vec4 lm=texture(LM,vec3(mu,ly)); float fy=wp.y-(lm.a>.5?3.6*clamp(floor((wp.y+.02)/3.6),0.,2.):0.);
 if(bevel>0.&&!world&&!M&&max(an.x,max(an.y,an.z))>.999&&sz.x*sz.y*sz.z>1e-7){ vec3 d=(.5-abs(lp))*sz; vec3 k=(1.-an)*smoothstep(.014,0.,d); edge=max(k.x,max(k.y,k.z)); }
 int tl=m<36?TL[m]:-1; vec3 win=vec3(0.); if(tl>=0){ float s=TS[m]*(M&&(m==6||m==7)?7.:1.); if(m==4&&sz.x>sz.z){uv=uv.yx;ux=ux.yx;uy=uy.yx;} vec2 q=uv*s,qx=ux*s,qy=uy*s; float l=float(tl);
   vec3 p1=dFdx(wp),p2=dFdy(wp),c1=cross(p2,N),c2=cross(N,p1),T=c1*qx.x+c2*qy.x,B=c1*qx.y+c2*qy.y; float im=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20)); T*=im;B*=im;
   if((m==12||m==18||m==20||m==24||m==17||m==13)&&D<14.){ float z=textureGrad(TA,vec3(q,l),qx,qy).a; vec2 v=vec2(dot(E,T),dot(E,B))/max(dot(E,N),.3); q+=v*(z-.62)*s*(m==20?.10:m==18?.05:.030); }
   vec4 t=textureGrad(TA,vec3(q,l),qx,qy); vec2 nm=textureGrad(TN,vec3(q,l),qx,qy).rg*2.-1.;
   float nr=smoothstep(7.,1.5,D)*(m==12||m==10||m==22||m==23?.45:.8); if(nr>.01&&m!=2&&m!=6&&m!=7){ vec2 q2=q*(m==18||m==19?7.3:4.7)+.37; vec4 d=textureGrad(TA,vec3(q2,l),qx*4.7,qy*4.7); c*=mix(1.,.62+.76*d.r,nr*(m==12||m==10||m==3||m==22||m==23?.35:.6)); nm+=(textureGrad(TN,vec3(q2,l),qx*4.7,qy*4.7).rg*2.-1.)*nr*(m==12||m==10||m==3||m==22||m==23?.18:.5); }
   if(m==30) t=mix(vec4(.5,0.,.4,.5),t,.3); c=mix(c*t.r*2.,T2[m]*(.4+1.2*t.r),t.g*(M?.12:m==0||m==5?clamp(sz.x+sz.y+sz.z,0.,1.):1.)); rough=t.b; N=normalize((T*nm.x+B*nm.y)*NS[m]*(M&&(m==6||m==7)?.45:1.)+N);
   if(world) c*=.78+.44*fb(uv*.21+3.); }
 if(m==1||m==22){ float y=fy; if(aw.y<.5){ c=mix(c,m==22?vec3(.14,.075,.04):vec3(.075,.085,.09),step(y,m==22?.95:.14)); if(m==22&&y<.95){ vec2 q=abs(fract(vec2(uv.x/.62,y/.95))-.5); float f=smoothstep(.40,.42,max(q.x,q.y)); c*=mix(.8,1.25,f)*(.8+.4*ns(vec2(uv.x*3.,y*40.))); rough=.4; c*=1.-.5*smoothstep(.90,.93,y)*step(y,.935); } c*=mix(.62,1.,smoothstep(0.,.8,y))*mix(.75,1.,smoothstep(3.1,2.5,y)); c*=1.-.25*smoothstep(.55,.8,fb(vec2(uv.x*3.,uv.y*.35))); } spec=.04; }
 else if(m==5){ spec=mix(.35,.04,smoothstep(.1,.5,1.-smoothstep(.95,.6,rough))); c=mix(c,c*1.8+.03,edge*.6); }
 else if(m==4){ spec=.05; } else if(m==10||m==23) spec=.055;
 else if(m==12) c*=mix(.6,1.,smoothstep(0.,.9,fy+aw.y*9.));
 else if(m==13) c*=1.-.3*smoothstep(.55,.85,fb(vec2(uv.x*2.5,uv.y*.3)));
 else if(m==14){ float w=smoothstep(.5,.62,fb(wp.xz*.35+3.)); c*=mix(1.,.45,w); rough=mix(.85,.06,w); spec=mix(.02,.12,w); if(wn.y>.5&&w>.01) N=normalize(mix(N,normalize(wn),w)+w*.07*vec3(ns(wp.xz*7.+time*1.3)-.5,0.,ns(wp.zx*8.+20.-time*1.1)-.5)); }
 else if(m==18){ spec=.03; c*=.92+.16*smoothstep(.35,.7,fb(wp.xz*.05)); } else if(m==19){ spec=.12; float gl=step(.992,h(floor(wp.xz*70.)+floor(E.xz*9.))); spec+=gl*2.*smoothstep(14.,4.,D); }
 else if(m==0){ rough=clamp(rough,.3,.8); spec=.06; c=mix(c,c*1.35+.01,edge*.5); }
 else if(m==29){ vec2 q=M?vec2(atan(lp.z,lp.x)*.22+lp.x*.5,lp.y):uv; float k1=fb(q*9.+3.),k2=fb(q*vec2(13.,17.)+40.),k3=fb(q*vec2(20.,26.)+80.); vec3 b0=c; c=mix(c,b0*vec3(.52,.50,.46),smoothstep(.50,.54,k1)); c=mix(c,b0*vec3(1.55,1.42,1.22)+.008,smoothstep(.56,.60,k2)); c=mix(c,b0*vec3(.24,.22,.21),smoothstep(.62,.66,k3)); rough=.95; spec=.02; }
 else if(m==30){ float w=fb(P.zy*38.)*.6+fb(P.xy*90.)*.4; rough=.36+.18*w; spec=.15; c*=.8+.4*w; }
 else if(m==31){ float st=h2(floor(P.zy*900.)+floor(P.xx*900.)); rough=.62+.1*st; spec=.045; if(D<1.6) N=normalize(N+(vec3(h2(floor(P.zy*750.)),h2(floor(P.yx*750.)+7.),h2(floor(P.xz*750.)+3.))-.5)*.16); }
 else if(m==32){ rough=.52; spec=.05; c*=.85+.3*fb(uv*30.); } else if(m==35){ float y=abs(fract(uv.y*40.)-.5); c*=.75+.5*y; rough=.9; spec=.02; }
 else if(m==33){ vec2 q=vec2(atan(lp.x,-lp.z+.02)*46.,lp.y*14.); float s=n2(q)*.5+n2(q*vec2(2.7,1.6)+9.)*.5; c*=.35+1.3*s; N=normalize(N+(s-.5)*.6*normalize(cross(N,vec3(0,1,0))+1e-4)); rough=.60; spec=.032; }
 else if(m==34){ rough=.10; spec=.22; }
 else if(m==25&&M){ float a1=fb(uv*46.),a2=n2(uv*420.),a3=n2(uv*900.+7.); c*=.90+.12*a1+.10*(a2-.5)*smoothstep(6.,1.,D); c=mix(c,c*vec3(1.08,.86,.80),.4*fb(uv*21.+5.)); if(D<5.) N=normalize(N+(vec3(a2,a3,n2(uv*640.+3.))-.5)*.16*smoothstep(5.,.8,D)); rough=.56+.14*a3; spec=.030; }
 else if(m==25){ c*=.9+.16*fb(uv*40.); c=mix(c,c*vec3(1.1,.75,.7),.25*fb(uv*9.)); rough=.55; spec=.035; }
 else if(m==26){ vec2 w=wp.xz; vec3 k=vec3(ns(w*1.3+time*.5)-.5+(ns(w*4.1-time*.8)-.5)*.5,0.,ns(w.yx*1.4-time*.45)-.5+(ns(w.yx*4.4+time*.7)-.5)*.5); N=normalize(N+k*.12); rough=.04; spec=.5; }
 else if(m==11){ vec2 q=lp.xy+.5; float l=step(.35,h(vec2(floor(q.y*14.),floor(q.x*9.+h(vec2(floor(q.y*14.),2.))*5.)))); c*=an.z>.5?.25+.9*l*step(.08,q.x)*step(q.x,.92)+.1*sin(wp.y*700.+time*9.):.02; }
 else if(m==39){ vec3 q=wp*vc.a; float k=n3(q*11.)*.62+n3(q*27.)*.38, rim=1.-abs(dot(N,E)); if(D<60.&&k<.34+.24*rim*rim) discard; c*=.45+1.5*smoothstep(.35,.75,k); N=normalize(N+(vec3(n3(q*19.),n3(q*19.+7.),n3(q*19.+15.))-.5)*1.5); rough=.75; spec=.03; }
 else if(m==40){ if(sz.y<.75&&ln.y>.94){ c*=(.45+1.3*clamp(lp.y,0.,1.))*(.75+.5*ns(wp.xz*.7)); } else { float R=length(lp)*2.; c*=(.25+1.15*R*R)*(.7+.6*h(floor(lp.xz*9.)+floor(lp.y*9.))); } rough=.75; spec=.03; }
 else if(m==38){ c*=.78; float gl=step(max(c.r,max(c.g,c.b)),.018); rough=mix(.20,.07,gl); spec=mix(.06,.16,gl); float dirt=smoothstep(.62,.2,lp.y)*(.35+.65*fb(P.zy*3.)); c=mix(c,vec3(.055,.048,.04),dirt*.75); rough=mix(rough,.8,dirt); }
 else if(m==37){ rough=.8; c*=.7+.5*fb(uv*.6+vc.rg*90.); c*=1.-.35*smoothstep(.5,.85,fb(vec2(uv.x*1.5,uv.y*.14))); if(aw.y<.5){ vec2 sh=fract(floor(vc.rg*400.+.5)*.47925), g=vec2(sh.x>.5?2.2:1.7,3.6), u=uv/g, id=floor(u), f=(fract(u)-vec2(.5,.52))*g, fw=fwidth(uv)+.004; vec2 hw=sh.y>.6?vec2(g.x*.5-.12,1.05):vec2(g.x*.27,.95); vec2 k=smoothstep(hw+fw,hw-fw,abs(f)); float w=k.x*k.y; vec2 fr2=smoothstep(hw-.07-fw,hw-.07+fw,abs(f)); float bar=max(max(fr2.x,fr2.y),smoothstep(.04+fw.x,.03,abs(f.x))*step(sh.y,.6)); float r1=h2(id+floor(vc.rg*400.+.5)+(ax2?31.:0.)), r2=h2(id*1.7+9.+floor(vc.gb*400.+.5)), r3=h2(vec2(floor(id.x*.25),id.y)+51.+floor(vc.rb*400.+.5)); float on=step(r1,vc.a)+step(r3,vc.a*.35); on=min(on,1.);
   vec3 tint=r2<.62?vec3(1.,.66,.34):r2<.86?vec3(.85,.90,1.):r2<.95?vec3(.45,.70,1.):vec3(1.,.40,.30); float blind=step(f.y/hw.y,1.-2.*fract(r2*7.3)*step(.5,fract(r2*13.1))); float inr=(.45+.55*fract(r1*91.))*(.55+.45*smoothstep(-1.2,.9,f.y))*(.35+.65*blind)*(.75+.5*ns(f*2.5+id*7.)); win=tint*on*inr*w*(1.-bar*.9)*1.15; c=mix(c,mix(vec3(.012,.015,.02),vec3(.05),bar),w); c*=1.-.35*smoothstep(1.5,1.65,f.y)*(1.-w); rough=mix(.8,.12,w); spec=mix(.03,.12,w); } }
 else if(tl<0){ c*=.86+.2*fb(uv*11.); rough=.5; spec=.06; }
 float gs=0.; if(wn.y>.9&&(fy<.1||m==26)) gs=m==26?.93:(m==10||m==23)?clamp((1.-rough)*1.15,0.,.9):m==14?clamp((.85-rough)*1.15,0.,.92):m==13?(1.-rough)*.6:0.;
 // baked room light with a dominant direction
 float PW=pw(clamp(wp.xz+N.xz*.36,zl.xy,zl.zw)); vec3 L=lm.rgb*PW; vec4 ld=texture(LD,vec3(mu,ly)); vec3 dl=normalize(ld.xyz+vec3(0,.001,0));
 vec4 sp=SM*vec4(wp+wn*(abs(wn.y)<.5?.11:.05)*max(1.,shb/.0018),1.); sp.xyz=sp.xyz*.5+.5; float sh=0.; vec2 px=1./vec2(textureSize(SH,0));
 float ra=h(floor(gl_FragCoord.xy)*.0371)*6.283; for(int i=0;i<8;i++){ float an2=ra+float(i)*2.4; sh+=texture(SH,vec3(sp.xy+vec2(cos(an2),sin(an2))*sqrt(float(i)+.5)*.95*px,sp.z-shb)); } sh/=8.; if(lm.a>-.5&&world&&abs(wn.y)<.5) sh=1.; if(max(abs(sp.x-.5),abs(sp.y-.5))>.495||wp.y>stT||wp.y<stB) sh=1.;
 float nd=max(dot(N,dl),0.),sk=0.; if(m==25){ float q=dot(N,dl); sk=smoothstep(-.4,.1,q)*smoothstep(.65,.1,q); nd=max((q+.25)/1.25,0.); } float op=clamp(-lm.a,0.,1.); float di=nd*mix(mix(.22,.04,op),1.,sh);
 float ao=N.y>.5&&fy<.1?ld.a:1.;
 vec3 lit=L*(.17+.07*N.y+.86*di)*ao+skya*op*(.55+.45*N.y)*ao+vec3(.010,.013,.018); if(m==25) lit+=L*sk*vec3(.09,.018,.008)*mix(.3,1.,sh);
 float gl=exp2(10.*(1.-rough)+1.); vec3 Hh=normalize(dl+E); vec3 sc=L*pow(max(dot(N,Hh),0.),gl)*spec*(gl*.12+1.)*sh;
 float fr=pow(1.-max(dot(N,E),0.),5.); sc+=(L+skya*op*2.)*fr*(1.-rough)*.35; if(M&&spec>.04){ vec3 rr=reflect(-E,N); float hz=smoothstep(-.25,.75,rr.y+.25*sin(rr.x*5.+rr.z*3.)); sc+=(L*.8+skya*op*1.3+.02)*hz*hz*spec*(1.15-rough)*1.5*ao; }
 if(m==26){ c=mix(c,vec3(0),fr); sc+=mix(fogc,skya*3.,max(reflect(-E,N).y,0.))*(.08+.8*fr); }
 for(int i=0;i<8;i++){ if(dp[i].w<=0.)continue; vec3 d=dp[i].xyz-wp; float r=length(d); d/=r; float a=max(0.,1.-r/dp[i].w); a*=a/(1.+r*r*.35);
   lit+=dc[i]*a*(max(dot(N,d),0.)*.9+.1); sc+=dc[i]*a*pow(max(dot(N,normalize(d+E)),0.),gl)*spec*2.; }
 if(flash>0.){ vec3 lo=eye+vec3(0,-.12,0); vec3 d=lo-wp; float r=length(d); d/=r; float k=dot(-d,fdir); float co=smoothstep(.86,.965,k)*(.75+.25*smoothstep(.995,.97,k)); float a=flash*co*6./(1.+r*r*.16);
   vec3 fc=vec3(1.,.94,.82); lit+=fc*a*max(dot(N,d),0.)*.55; sc+=fc*a*pow(max(dot(N,normalize(d+E)),0.),gl)*spec*1.5; }
 float vc2=vc.a; vec3 o=c*lit+sc*(m==30?vec3(.34):m==5?mix(vec3(1),c*3.,.5):vec3(1)); if(m==15) vc2*=step(.0,sin(time*(2.+5.*h(floor(at3(wp)*9.)))+40.*h(floor(at3(wp)*9.)+3.))); if(m==16) vc2*=PW; if(m==37||m==39||m==40) vc2=0.; o+=win+vc.rgb*vc2*(m==11?c/max(vc.rgb,vec3(.01)):vec3(1));
 float fg=1.-exp(-D*fogd); vec3 fgc=fogc+(op>.5?vec3(0):L*.022); if(op>.5){ fg=1.-exp(-D*fogd*mix(1.7,.75,smoothstep(0.,16.,wp.y))); float sd=max(dot(-E,sund),0.); fgc+=sunf*(pow(sd,5.)*.30+pow(sd,28.)*.35); } o=mix(o,fgc,fg);
 if(m==9){ float a=(.10+.5*fr)*min(1.,vx.y); O=vec4(vc.rgb*L*.15+sc*4.+L*fr*.25,a); return; }
 O=vec4(o*vx.y,vx.y<.999?vx.y:vm>.5?1.:gs);
}`;
  // What is above and beyond: gradient, sun, stars, clouds, aurora, and a world too close for comfort
  const SKF = H + `in vec2 uv; out vec4 O; uniform vec3 R,U,F,zen,hor,gnd,sund,sunc,moond; uniform vec4 k; uniform float time; // k: clouds, stars, aurora, planet size
float h(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+7.;a*=.5;}return s;}
float f3(vec2 p){return .5*ns(p)+.25*ns(p*2.03+7.)+.17*ns(p*4.12+21.2)+.03;}
void main(){ vec2 q=uv*2.-1.; vec3 d=normalize(F+R*q.x+U*q.y); bool sp=k.y>1.5; float y=sp?abs(d.y):max(d.y,0.); vec3 c=mix(hor,zen,pow(y,.55)); float s=max(dot(d,sund),0.); c+=sunc*(pow(s,6.)*.10+pow(s,40.)*.22);
 float mk=1.; if(k.w>0.){ float b=dot(d,moond); vec3 r=normalize(cross(moond,vec3(0,1,0))),u=cross(r,moond); vec2 p=vec2(dot(d,r),dot(d,u))/k.w; float l=length(p); if(b>0.&&l<1.){ vec3 n=vec3(p,sqrt(1.-l*l)); float li=max(dot(n,normalize(vec3(.75,.45,.35))),0.); float t=fb(p*3.+vec2(n.z*2.,4.)); float ba=fb(vec2(p.x*1.2+t*.7,p.y*7.+t*1.3)); vec3 mc=mix(vec3(.55,.42,.36),vec3(.75,.68,.62),ba)*(.7+.5*t); vec3 pc=mc*li*1.25+hor*.35*pow(1.-n.z,2.); c=mix(pc+c*.30,c,smoothstep(.985,1.,l)); mk=0.; } vec2 pr=vec2(p.x*.94+p.y*.34,(-p.x*.34+p.y*.94)*4.2); float rl=length(pr); float rg=smoothstep(1.35,1.4,rl)*smoothstep(2.1,2.0,rl)*(.35+.65*ns(vec2(rl*38.,2.)))*step(.0,b); if(l>1.||p.y<(p.x*.36)) c=mix(c,vec3(.85,.72,.6)*(.5+hor*.6),rg*.5); }
 if(k.y>0.){ vec3 a=abs(d); vec2 g=a.x>a.y&&a.x>a.z?d.yz/d.x:a.y>a.z?d.xz/d.y:d.xy/d.z; g*=110.; vec2 i=floor(g),f=fract(g)-.5; float r=h(i+3.); vec2 o=(vec2(h(i),h(i+9.))-.5)*.7; c+=mk*k.y*step(.90,r)*smoothstep(.12,.0,length(f-o))*(.4+3.*pow(h(i+5.),6.))*(sp?1.:smoothstep(0.,.25,d.y))*(.75+.25*sin(time*3.+r*400.)); }
 if(sp){ float n=fb(d.xz*2.1+d.y*1.3+5.),m=fb(d.zy*3.+n*2.+9.); c+=mk*(vec3(.20,.06,.28)*pow(n*m*2.,3.)+vec3(.03,.11,.17)*smoothstep(.45,.8,m)*.6); }
 if(k.z>0.&&d.y>0.03){ vec3 a=vec3(0); float jt=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); for(int i=0;i<9;i++){ float ht=1.+(float(i)+jt)*.0856; vec2 p=d.xz/(d.y+.14)*ht; float w=f3(p*.55+vec2(time*.015,0.)); float v=1.-smoothstep(0.,.085,abs(w-.5)); v*=v*(.5+.5*ns(p*vec2(9.,9.)+time*.2)); a+=v*mix(vec3(.10,1.,.45),vec3(.55,.2,1.),(float(i)+jt)/9.)*(1.-(float(i)+jt)/9.7); } c+=a*k.z*.125*smoothstep(.03,.25,d.y); }
 if(k.x>0.&&d.y>0.01){ vec2 p=d.xz/(d.y+.12); float n=fb(p*.9+vec2(time*.006,0.)+fb(p*2.2)*.5); float a=smoothstep(.48,.80,n)*k.x*smoothstep(0.01,.22,d.y); vec3 cc=mix(hor*1.15,zen*1.2+.08,.35)+sunc*pow(s,4.)*.14; c=mix(c,cc,a*.85); }
 c+=sunc*smoothstep(.99935,.99965,s)*9.*mk; if(d.y<0.&&!sp) c=mix(c,gnd,smoothstep(0.,-.06,d.y)); O=vec4(c,1.); }`;
  // Screen-space pass at half size: rgb = what polished or wet floors reflect, a = how enclosed a point is
  const AFS = H + `in vec2 uv; out vec4 O; uniform sampler2D T,DZ; uniform vec2 pr,px; uniform vec3 up; uniform float ey,time,far;
float h(vec2 p){p=fract(floor(p*4096.)*vec2(.12334,.34545));p+=dot(p,p+34.345);return fract(p.x*p.y*91.7);}
vec3 P(vec2 u){ u=(floor(u/px+.25)+.5)*px; float d=texture(DZ,u).r*2.-1.; float z=.1*far/(far+.05-d*(far-.05)); return vec3((u*2.-1.)*pr*z,-z); }
void main(){ if(texture(DZ,uv).r>=1.){O=vec4(0,0,0,1);return;} vec3 p=P(uv); vec3 l=p-P(uv-vec2(px.x,0)),r=P(uv+vec2(px.x,0))-p,b=p-P(uv-vec2(0,px.y)),t=P(uv+vec2(0,px.y))-p; vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
 float rn=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))),o=0.,rs=min(.95/(-p.z)/pr.y*.5,.2); for(int i=0;i<12;i++){ float a=rn*6.283+float(i)*2.4,q=rs*sqrt((float(i)+.5)/12.); vec3 v=P(uv+vec2(cos(a)*pr.y/pr.x,sin(a))*q)-p; float vv=dot(v,v); o+=max(0.,dot(v,n)-.012+p.z*.0025)/(vv+.02)*(1.-smoothstep(0.,1.1,vv)); }
 float ao=clamp(1.-o/12.*1.15,.16,1.); vec3 s=vec3(0); float g=texture(T,uv).a;
 if(g>.03&&g<.96&&dot(n,up)>.85){ vec3 e=normalize(p),d=reflect(e,up); float tt=.12; for(int i=0;i<36;i++){ tt*=1.16; vec3 q=p+d*tt*(.92+.16*rn); if(q.z>-.06) break; vec2 u=q.xy/(-q.z)/pr*.5+.5; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) break; float dz=P(u).z-q.z; if(dz>0.&&dz<.18+tt*.22){ u+=(vec2(h(uv+3.1),h(uv+7.7))-.5)*(1.-g)*.035; vec2 m=smoothstep(vec2(0),vec2(.12),u)*smoothstep(vec2(1),vec2(.88),u); s=min(texture(T,u).rgb,vec3(5.))*m.x*m.y; break; } }
  s*=g*(.14+1.25*pow(1.-max(0.,dot(-e,up)),2.1)); }
 O=vec4(s,ao); }`;
  const SVS = H + `
layout(location=0) in vec3 p; layout(location=2) in vec3 ax; layout(location=3) in vec3 ay; layout(location=4) in vec3 az; layout(location=5) in vec3 at; layout(location=7) in vec4 ex; layout(location=9) in vec4 vbi; layout(location=10) in vec4 vbw;
uniform vec4 BN[120]; uniform float mdl; uniform mat4 VP; out float wy; void main(){ if(mdl>.5){ vec4 a=vec4(0),b=vec4(0),c=vec4(0); for(int i=0;i<4;i++){ int k=int(vbi[i]+.5)*3; float w=vbw[i]; a+=BN[k]*w; b+=BN[k+1]*w; c+=BN[k+2]*w; } vec4 P4=vec4(p,1.); vec3 W=vec3(dot(a,P4),dot(b,P4),dot(c,P4)); wy=W.y; gl_Position=VP*vec4(W,1.); return; } vec3 q=p; q.xz*=mix(1.,ex.w,p.y+.5); vec4 w=vec4(ax*q.x+ay*q.y+az*q.z+at,1.); wy=w.y; gl_Position=VP*w; }`;
  const QVS = H + `out vec2 uv; void main(){ uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(uv*2.-1.,0,1); }`;
  const BFS = H + `in vec2 uv; out vec4 O; uniform sampler2D T; uniform vec2 d; uniform float th;
void main(){ vec3 c=vec3(0); float w=0.; for(int i=-5;i<=5;i++){ float g=exp(-float(i*i)/9.); vec3 s=min(texture(T,uv+d*float(i)).rgb,vec3(20.)); if(th>0.) s=max(s-th,0.); c+=s*g; w+=g; } O=vec4(c/w,1.); }`;
  const PFS = H + `in vec2 uv; out vec4 O; uniform sampler2D T,B,A; uniform vec4 sh[4]; uniform vec2 apx; uniform float slow,hurt,time,asp,dead,limbo,hq,ray,tint; uniform vec3 sun,gA,gB; uniform vec2 tpx;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){ vec2 q=uv-.5; vec2 u=uv;
 for(int i=0;i<4;i++){ if(sh[i].w<=0.)continue; vec2 d=uv-sh[i].xy; d.x*=asp; float r=length(d); float k=smoothstep(.07,.0,abs(r-sh[i].z))*sh[i].w; u-=d/(r+.001)*k*.05; }
 u-=q*dot(q,q)*.10*slow; float ca=(.0006+.006*slow+.006*hurt)*dot(q,q)*4.;
 vec3 c=vec3(texture(T,u+q*ca).r,texture(T,u).g,texture(T,u-q*ca).b);
 if(slow>0.01){ vec3 z=c; for(int i=1;i<5;i++) z+=texture(T,u-q*float(i)*.006*slow).rgb; c=mix(c,z/5.,slow*.7); }
 if(hq>.5&&texture(T,u).a<.97){ vec4 a=vec4(0); for(int i=0;i<9;i++) a+=texture(A,u+(vec2(i%3,i/3)-1.)*apx*1.1); a/=9.; float lu=dot(c,vec3(.3,.6,.1)); c=c*mix(a.a,1.,smoothstep(.8,2.5,lu))+a.rgb; }
 { vec3 n=texture(T,u+vec2(tpx.x,0)).rgb+texture(T,u-vec2(tpx.x,0)).rgb+texture(T,u+vec2(0,tpx.y)).rgb+texture(T,u-vec2(0,tpx.y)).rgb; c+=clamp((c-n*.25)*.55,-.18*c-.01,.18*c+.01); c=max(c,vec3(0)); }
 if(ray>.5&&sun.z>.01){ vec3 ry=vec3(0); vec2 s=sun.xy-u; float w=1.,j=h(uv+fract(time)); for(int i=0;i<14;i++){ vec2 p=u+s*((float(i)+j)/14.)*.92; if(p.x>0.&&p.y>0.&&p.x<1.&&p.y<1.) ry+=min(texture(B,p).rgb,vec3(2.))*w; w*=.93; } c+=ry*sun.z*.055; }
 c+=texture(B,u).rgb*(.5+.5*slow); if(tint>0.) c=mix(c,c*vec3(1.08,.98,.80)+vec3(.006,.004,0.),tint);
 c*=1.-dot(q,q)*(.9+.7*slow);
 float g=dot(c,vec3(.3,.6,.1)); c=mix(c,vec3(g)*vec3(.86,1.,1.12),slow*.55);
 c=mix(c,vec3(g*1.1,g*.12,g*.1),clamp(hurt*dot(q,q)*3.2,0.,.9)); c=mix(c,vec3(g*.7,g*.06,g*.06),dead*.8); c=mix(c,g*vec3(.93,1.,1.1),limbo*.88);
 c*=.94; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2));
 c=mix(c,c*c*(3.-2.*c),.22); { float l=dot(c,vec3(.3,.6,.1)); c*=mix(gA,gB,smoothstep(.05,.8,l)); c=mix(vec3(l),c,1.06); } c+=(h(uv+fract(time))-.5)*.035; O=vec4(c,1.); }`;

  function prog(vs, fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o));
      gl.attachShader(p, o);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  // Depth first: finds out what is in front, so that the expensive shader above runs once for every point instead of once for everything behind it
  // (Foliage and the glass of a rift are left out: they have holes, and are simply drawn afterwards.)
  const EVS = VS.replace(/gl_Position=VP\*vec4\(wp,1\.\); }$/, 'gl_Position=VP*vec4(wp,1.); if(ex.x>38.5&&ex.x<39.5||ex.x>27.5&&ex.x<28.5) gl_Position=vec4(2.,2.,2.,1.); }'), ZFS = H + 'void main(){}',
    ZFC = H + 'in vec3 wp; uniform vec4 cut,zr; uniform float zo; void main(){ if(dot(vec4(wp,1.),cut)<0.||(zo>.5&&(wp.x<zr.x||wp.z<zr.y||wp.x>zr.z||wp.z>zr.w))) discard; }';
  const main = prog(VS, FS), early0 = prog(EVS, ZFS), earlyC = prog(EVS, ZFC), shadow = prog(SVS, H + 'in float wy;uniform float top;void main(){if(wy>top)discard;}'), sky = prog(QVS, SKF), blur = prog(QVS, BFS), post = prog(QVS, PFS), aop = prog(QVS, AFS);
  const emptyVao = gl.createVertexArray();

  // --- paint the surface textures ---
  const TX = (() => {
    const n = (navigator.deviceMemory || 8) >= 8 && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 8192 ? 1024 : 512, N = 20, lv = Math.log2(n) + 1, g1 = prog(QVS, GEN), g2 = prog(QVS, GNR), an = gl.getExtension('EXT_texture_filter_anisotropic');
    const mk = f => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, lv, f, n, n, N); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); return t; };
    const A = mk(gl.RGBA8), B = mk(gl.RG8), f = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE0); gl.bindVertexArray(emptyVao); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, n, n); gl.disable(gl.DEPTH_TEST);
    for (const [g, t] of [[g1, A], [g2, B]]) { gl.useProgram(g.p); if (g === g2) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, A); gl.uniform1i(g.u.TA, 0); gl.uniform1f(g.u.px, 1 / n); } for (let i = 0; i < N; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, i); gl.uniform1i(g.u.L, i); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
    gl.deleteFramebuffer(f); gl.bindFramebuffer(gl.FRAMEBUFFER, null); for (const g of [g1, g2]) gl.deleteProgram(g.p); return { A, B };
  })();
  // --- targets ---
  const tex = (w, h, ifmt, fmt, type, filt, data = null) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const fbo = t => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; };
  const shT = tex(2048, 2048, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  const shF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shF);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shT, 0); gl.drawBuffers([gl.NONE]);
  // Shadows of what stands still are kept from frame to frame (one set for here, one for beyond an open door); only what moves is added anew
  const still = {}; function stillOf(id) { if (still[id]) return still[id]; const f = gl.createFramebuffer(), r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, shadowN, shadowN); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return still[id] = { f, r, key: '' }; }

  let W = 0, HH = 0, R = null, scale = 1, samples = 4, shadowN = 2048, shadowOn = true, redo = false;
  function set(ms, sh) { // edge smoothing and the size of the shadow picture
    if (ms !== samples) { samples = ms; redo = true; } shadowOn = sh > 0; if (sh && sh !== shadowN) { shadowN = sh; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, sh, sh, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); for (const k in still) { gl.bindRenderbuffer(gl.RENDERBUFFER, still[k].r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, sh, sh); still[k].key = ''; } }
  }
  function resize() {
    const r = min((devicePixelRatio || 1) * api.over, api.sharp / max(1, innerHeight)) * scale, w = max(2, floor(innerWidth * r)), h = max(2, floor(innerHeight * r));
    if (w === W && h === HH && !redo) return; redo = false;
    W = cv.width = w; HH = cv.height = h;
    if (R && R.pt) { gl.deleteTexture(R.pt); gl.deleteFramebuffer(R.pf); gl.deleteRenderbuffer(R.pd); }
    if (R) { R.t.forEach(t => gl.deleteTexture(t)); R.f.forEach(f => gl.deleteFramebuffer(f)); R.rb.forEach(b => gl.deleteRenderbuffer(b)); }
    const fmt = hdr ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];
    const ms = gl.createFramebuffer(), rb = [gl.createRenderbuffer(), gl.createRenderbuffer()], S = min(samples, gl.getParameter(gl.MAX_SAMPLES));
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    [[fmt[0], gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([f, a], i) => {
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb[i]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, S, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, rb[i]);
    });
    const bw = max(1, w >> 2), bh = max(1, h >> 2);
    const t = [tex(w, h, ...fmt, gl.LINEAR), tex(bw, bh, ...fmt, gl.LINEAR), tex(bw, bh, ...fmt, gl.LINEAR)];
    const f = t.map(fbo), dt = tex(w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, f[0]); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dt, 0);
    const aw = max(1, w >> 1), ah = max(1, h >> 1), at = tex(aw, ah, ...fmt, gl.LINEAR); R = { t: [...t, dt, at], f: [...f, ms, fbo(at)], rb, bw, bh, dt, at, aw, ah, af: 4 };
    R.f.length === 5 || console.warn('targets');
  }

  // --- baked light textures (see world.js) ---
  let LM = null, LD = null, mapW = 1, mapH = 1, shadowM = null; const AR = gl.TEXTURE_2D_ARRAY;
  function setLight(w, m) { // one layer per storey
    if (LM) { gl.deleteTexture(LM); gl.deleteTexture(LD); } gl.activeTexture(gl.TEXTURE0);
    [LM, LD] = [0, 1].map(() => { const t = gl.createTexture(); gl.bindTexture(AR, t); gl.texStorage3D(AR, 1, gl.RGBA16F, w, w, 3); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(AR, a, b); return t; }); mapW = mapH = m;
  }
  const patchLight = (x, y, n, col, dir, l) => [[LM, col], [LD, dir]].forEach(([t, d]) => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(AR, t); gl.texSubImage3D(AR, 0, x, y, l, n, n, 1, gl.RGBA, gl.FLOAT, d); });

  const inSight = (c, r) => { const w = vpN[3] * c[0] + vpN[7] * c[1] + vpN[11] * c[2] + vpN[15]; if (w < -r) return false; const x = vpN[0] * c[0] + vpN[4] * c[1] + vpN[8] * c[2] + vpN[12], y = vpN[1] * c[0] + vpN[5] * c[1] + vpN[9] * c[2] + vpN[13], k = max(w, .1) + r * 2.6; return abs(x) < k && abs(y) < k; };
  const only = (ch, i) => { for (const m in ch.g[i]) { const s = ch.g[i][m]; if (!s.n) continue; const g = bind(s, 0), z = g.t === gl.UNSIGNED_SHORT ? 2 : 4; let a = -1, e = 0; const out = () => { if (a >= 0) gl.drawElementsInstanced(gl.TRIANGLES, e - a, g.t, a * z, s.n); a = -1; }; for (const t of s.tiles) if (inSight(t.c, t.r)) { if (a >= 0 && e === t.from) e += t.n; else { out(); a = t.from; e = a + t.n; } } else out(); out(); } };
  // One complete view: shadows, sky, everything solid, everything see-through. fb: where to; up: instance data still has to be sent; cut: plane in front of which nothing is drawn
  function scene(cam, fx, fb, up, cut, pv) {
    const SH = fx.shadow || 46, far = fx.far || 90, zk = fx.sun ? .02 : .08;
    { const q = SH / shadowN * (shadowN / 2048 * 96), l = xfLook([Math.round(fx.center[0] / q) * q, fx.sun ? Math.round((fx.base || 0) / 4) * 4 : 0, Math.round(fx.center[1] / q) * q], fx.sun ? V.mul(fx.sun, -1) : [.2, -1, .13], [0, 0, 1]); shadowM = m4mul([2 / SH, 0, 0, 0, 0, 2 / SH, 0, 0, 0, 0, -zk, 0, 0, 0, 0, 1], viewFrom(l)); }
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.useProgram(shadow.p); gl.uniformMatrix4fv(shadow.u.VP, false, shadowM); gl.uniform1f(shadow.u.top, fx.top === undefined ? 1e3 : fx.top); gl.uniform1f(shadow.u.mdl, 0); cu = shadow; vpN = null; mid = fx.center; reach = SH * .5 + 3; eyeP = [cam.m[9], cam.m[10], cam.m[11]]; lodK = cam.fov / 1.2; const id = fx.box ? 'peer' : 'main'; shown = pool(id + 'S', fx.cast || fx.chunks, 1); {
      if (!shadowOn && up) sendAll(); const st = stillOf(id), k = shown.ver + '|' + fx.top + '|' + shadowM.map(v => v.toFixed(5)).join(); gl.viewport(0, 0, shadowN, shadowN); if (!shadowOn) { gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.clear(gl.DEPTH_BUFFER_BIT); } else { if (st.key !== k) { st.key = k; gl.bindFramebuffer(gl.FRAMEBUFFER, st.f); gl.clear(gl.DEPTH_BUFFER_BIT); drawLayer(SOLID, 0, 1); }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, st.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, shF); gl.blitFramebuffer(0, 0, shadowN, shadowN, 0, 0, shadowN, shadowN, gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, shF); drawLayer(SOLID, up, 2); }
    } shown = pool(id, fx.chunks, 0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, W, HH); if (fx.box) { gl.enable(gl.SCISSOR_TEST); gl.scissor(...fx.box); }
    gl.clearColor(fx.fog[0], fx.fog[1], fx.fog[2], 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const u = main.u, view = viewFrom(cam.m), asp = W / HH;
    const VP = m4mul(perspective(cam.fov, asp, .05, far), view), tfv = Math.tan(cam.fov / 2);
    if (fx.sky) {
      const k = fx.sky, s = sky.u, m = cam.m, v = (n, a) => gl.uniform3f(s[n], a[0], a[1], a[2]); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.useProgram(sky.p); gl.bindVertexArray(emptyVao); v('R', V.mul([m[0], m[1], m[2]], tfv * asp)); v('U', V.mul([m[3], m[4], m[5]], tfv)); v('F', [-m[6], -m[7], -m[8]]); v('zen', k.zen); v('hor', k.hor); v('gnd', k.gnd || k.hor); v('sund', V.norm(k.dir)); v('sunc', k.sun); v('moond', V.norm(k.moonAt || [0, 1, 0]));
      gl.uniform4f(s.k, k.clouds || 0, k.stars || 0, k.aurora || 0, k.moon || 0); gl.uniform1f(s.time, fx.time); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    }
    gl.useProgram(main.p); gl.uniform1f(main.u.mdl, 0); cu = main; vpN = VP;
    [[LM, 'LM', AR], [LD, 'LD', AR], [shT, 'SH', gl.TEXTURE_2D], [TX.A, 'TA', AR], [TX.B, 'TN', AR]].forEach(([t, n, k], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(k, t); gl.uniform1i(u[n], i); });
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, pv ? R.pt : null); gl.uniform1i(u.PT, 5); gl.uniform1f(u.pv, pv ? 1 : 0); gl.uniform2f(u.scr, W, HH); gl.uniform4fv(u.cut, cut || [0, 0, 0, 1]); { const z = fx.zone; gl.uniform1f(u.zo, z ? 1 : 0); gl.uniform4fv(u.zr, z ? [z.x0 - .25, z.z0 - .25, z.x1 + .25, z.z1 + .25] : [0, 0, 0, 0]); gl.uniform4fv(u.zl, z ? [z.x0 + .13, z.z0 + .13, z.x1 - .13, z.z1 - .13] : [-1e6, -1e6, 1e6, 1e6]); }
    { const a = fx.skya || [0, 0, 0]; gl.uniform3f(u.skya, a[0], a[1], a[2]); { const k = fx.sky, d = k ? V.norm(k.dir) : [0, 1, 0], c = k ? k.sun : [0, 0, 0]; gl.uniform3f(u.sund, d[0], d[1], d[2]); gl.uniform3f(u.sunf, c[0], c[1], c[2]); } gl.uniform1f(u.cn, fx.cn || 3); gl.uniform1f(u.stT, fx.top === undefined ? 1e3 : fx.top); gl.uniform1f(u.stB, (fx.sun ? -99 : fx.base || 0) - .4); gl.uniform1f(u.shb, .0018 * zk / .08 * max(1, SH / 46) * max(1, 1800 / shadowN)); }
    gl.uniformMatrix4fv(u.VP, false, VP); gl.uniformMatrix4fv(u.SM, false, shadowM);
    gl.uniform3f(u.eye, cam.m[9], cam.m[10], cam.m[11]); gl.uniform3f(u.fdir, -cam.m[6], -cam.m[7], -cam.m[8]);
    gl.uniform3f(u.fogc, fx.fog[0], fx.fog[1], fx.fog[2]); gl.uniform1f(u.fogd, fx.fog[3]); gl.uniform1fv(u.cl, fx.power); gl.uniform1f(u.flash, fx.flash); gl.uniform1f(u.time, fx.time); gl.uniform2f(u.mapS, mapW, mapH); gl.uniform1f(u.bevel, 1); gl.uniform1f(u.vm, 0);
    const dp = new Float32Array(32), dc = new Float32Array(24);
    fx.lights.slice(-8).forEach((l, i) => { dp.set([...l.p, l.r], i * 4); dc.set(l.c, i * 3); });
    gl.uniform4fv(u.dp, dp); gl.uniform3fv(u.dc, dc);
    const solids = w => { drawLayer(SOLID); if (fx.land) { gl.uniform1f(w.zo, 0); only(fx.land, SOLID); gl.uniform1f(w.zo, fx.zone ? 1 : 0); } drawLayer(NOCAST, up); };
    if (!api.noEarly) { const z = fx.zone, early = cut || z ? earlyC : early0, e = early.u; gl.useProgram(early.p); cu = early; gl.uniform1f(e.mdl, 0); gl.uniformMatrix4fv(e.VP, false, VP); gl.uniform4fv(e.cut, cut || [0, 0, 0, 1]); gl.uniform1f(e.zo, z ? 1 : 0); gl.uniform4fv(e.zr, z ? [z.x0 - .25, z.z0 - .25, z.x1 + .25, z.z1 + .25] : [0, 0, 0, 0]);
      gl.colorMask(false, false, false, false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(0, 2); drawLayer(SOLID, 0, 1); drawLayer(NOCAST, 0, 1); gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true); gl.useProgram(main.p); cu = main; }
    solids(u);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false); drawLayer(BLEND, up); gl.depthMask(true); gl.disable(gl.BLEND); gl.uniform1f(u.zo, 0); if (fx.box) gl.disable(gl.SCISSOR_TEST);
    return { u, view, asp, VP, far };
  }
  function frame(cam, fx) {
    resize(); const q = fx.peer; if (q) { // what lies beyond an open door, drawn from where you would be standing over there
      if (!R.pt) { const f = hdr ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE]; gl.activeTexture(gl.TEXTURE0); R.pt = tex(W, HH, ...f, gl.LINEAR); R.pf = fbo(R.pt); R.pd = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, R.pd); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, HH); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, R.pd); }
      const M = m4mul(perspective(cam.fov, W / HH, .05, 400), viewFrom(cam.m)), c = q.quad.map(p => project(M, p)); let box = [0, 0, W, HH]; if (c.every(Boolean)) { const X = c.map(p => clamp(p[0]) * W), Y = c.map(p => (1 - clamp(p[1])) * HH), x = max(0, floor(min(...X)) - 2), y = max(0, floor(min(...Y)) - 2); box = [x, y, max(1, min(W - x, Math.ceil(max(...X)) - x + 4)), max(1, min(HH - y, Math.ceil(max(...Y)) - y + 4))]; }
      scene(q.cam, { ...q.fx, box }, R.pf, true, q.cut, 0);
    }
    const { u, view, asp, VP, far } = scene(cam, fx, R.f[3], !q, null, q ? 1 : 0);
    if (fx.hq) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, R.f[3]); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, R.f[0]); gl.blitFramebuffer(0, 0, W, HH, 0, 0, W, HH, gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, R.f[3]); }
    gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniform1f(u.vm, 1);
    gl.uniformMatrix4fv(u.VP, false, m4mul(perspective(.95, asp, .01, 10), view)); gl.uniform1f(u.flash, fx.flash * .12);
    shown = null; vpN = null; mid = [cam.m[9], cam.m[11]]; reach = 1e9; drawLayer(VIEW, true);

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, R.f[3]); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, R.f[0]);
    gl.blitFramebuffer(0, 0, W, HH, 0, 0, W, HH, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(emptyVao); gl.useProgram(blur.p); gl.viewport(0, 0, R.bw, R.bh); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(blur.u.T, 0);
    if (fx.hq) {
      const a = aop.u, tf = Math.tan(cam.fov / 2), m = cam.m; gl.useProgram(aop.p); gl.bindFramebuffer(gl.FRAMEBUFFER, R.f[4]); gl.viewport(0, 0, R.aw, R.ah); gl.bindTexture(gl.TEXTURE_2D, R.t[0]); gl.uniform1i(a.T, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, R.dt); gl.uniform1i(a.DZ, 1); gl.uniform2f(a.pr, tf * asp, tf); gl.uniform2f(a.px, 1 / W, 1 / HH); gl.uniform3f(a.up, m[1], m[4], m[7]); gl.uniform1f(a.far, far); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE0); gl.useProgram(blur.p); gl.viewport(0, 0, R.bw, R.bh);
    }
    const pass = (src, dst, x, y, th) => { gl.bindFramebuffer(gl.FRAMEBUFFER, R.f[dst]); gl.bindTexture(gl.TEXTURE_2D, R.t[src]); gl.uniform2f(blur.u.d, x / R.bw, y / R.bh); gl.uniform1f(blur.u.th, th); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    pass(0, 1, 1, 0, .85); pass(1, 2, 0, 1, 0); pass(2, 1, 2.2, 0, 0); pass(1, 2, 0, 2.2, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, HH); gl.useProgram(post.p);
    gl.bindTexture(gl.TEXTURE_2D, R.t[0]); gl.uniform1i(post.u.T, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, R.t[2]); gl.uniform1i(post.u.B, 1); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, R.at); gl.uniform1i(post.u.A, 2); gl.uniform2f(post.u.apx, 1 / R.aw, 1 / R.ah); gl.uniform1f(post.u.hq, fx.hq ? 1 : 0); gl.uniform1f(post.u.ray, fx.rays ? 1 : 0); gl.uniform1f(post.u.tint, fx.tint || 0); gl.uniform2f(post.u.tpx, 1 / W, 1 / HH); { const k = fx.sky, g = fx.grade || [[1, 1, 1], [1, 1, 1]], m = cam.m, d = k && k.sun2 && max(...k.sun) > .3 ? V.norm(k.dir) : null, q = d && project(VP, [m[9] + d[0] * 50, m[10] + d[1] * 50, m[11] + d[2] * 50]); gl.uniform3f(post.u.sun, q ? q[0] : 0, q ? 1 - q[1] : 0, q ? clamp(1.5 - hypot(q[0] - .5, q[1] - .5) * 1.1) : 0); gl.uniform3f(post.u.gA, ...g[0]); gl.uniform3f(post.u.gB, ...g[1]); }
    for (let i = 0; i < 5; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(AR, null); } gl.activeTexture(gl.TEXTURE2);
    const sh = new Float32Array(16);
    fx.shocks.slice(-4).forEach((s, i) => { const q = project(VP, s.p); if (q) sh.set([q[0], 1 - q[1], s.t * s.s / max(q[2], 1), (1 - s.t) * s.k], i * 4); });
    gl.uniform4fv(post.u.sh, sh);
    for (const k of ['slow', 'hurt', 'time', 'dead', 'limbo']) gl.uniform1f(post.u[k], fx[k] || 0); gl.uniform1f(post.u.asp, asp);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    api.VP = VP;
  }
  // World point -> [x 0..1, y 0..1 from top, depth], or null when behind the camera
  function project(m, p) {
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; if (w < .05) return null;
    return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * .5 + .5, .5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * .5, w];
  }
  const api = { coarse: 1, sharp: 1200, over: 1, set, put, limb, mesh, defModel, dropModel, model, models, clear, into, seal, free, frame, setLight, patchLight, project, VP: null, set ghost(v) { ghost = v; }, get scale() { return scale; }, set scale(s) { scale = s; } };
  return api;
})();
