'use strict';
/* world.js — the map (plain data), manipulable props, collision, ray casts, navigation, baked light.
   Nothing here is hand-annotated for the AI: cover, flank routes and lighting are all derived from
   the geometry, so changing MAP and calling World.build() is enough to change the whole level. */

const MAP = {
  w: 40, d: 28, h: 3.1,
  // [axis, fixed coordinate, from, to, [openings: [from, to, 'door' | 'win']]]
  walls: [
    ['x', 0, 0, 40, []], ['x', 28, 0, 40, []], ['z', 0, 0, 28, []], ['z', 40, 0, 28, []],
    ['x', 8, 0, 40, [[4, 5.5, 'door'], [17, 18.5, 'door'], [20, 24, 'win'], [31.5, 33, 'door']]],
    ['x', 20, 0, 40, [[6, 7.5, 'door'], [14, 15.5, 'door'], [18.5, 22.5, 'win'], [25.5, 27, 'door'], [34, 35.5, 'door']]],
    ['z', 12, 0, 8, [[3, 4.5, 'door']]], ['z', 27, 0, 8, [[2.5, 4, 'door']]],
    ['z', 10.5, 8, 20, [[10, 11.5, 'door'], [12.5, 15, 'win'], [16.5, 18, 'door']]],
    ['z', 29.5, 8, 20, [[9.5, 11, 'door'], [12.5, 14.5, 'win'], [16, 17.5, 'door']]],
    ['z', 11, 20, 28, [[23.5, 25, 'door']]], ['z', 28.5, 20, 28, [[22.5, 24, 'door']]],
  ],
  // [x0, z0, x1, z1, floor material, floor colour, lamp colour, lamp power, lamp positions, name]
  rooms: [
    [0, 0, 12, 8, MAT.CARPET, [.20, .15, .12], [1, .72, .42], 5, [[3, 3.4], [9, 4]], 'archive'],
    [12, 0, 27, 8, MAT.CARPET, [.12, .15, .20], [1, .86, .68], 7.5, [[15.5, 4], [19.5, 4], [23.5, 4]], 'conference'],
    [27, 0, 40, 8, MAT.TILE, [.42, .43, .40], [.80, 1, .78], 6.5, [[30.5, 4], [36.5, 4]], 'break room'],
    [0, 8, 10.5, 20, MAT.TILE, [.36, .33, .30], [1, .80, .56], 6.5, [[3, 11], [3, 16.5], [7.8, 14]], 'lounge'],
    [10.5, 8, 29.5, 20, MAT.CARPET, [.15, .18, .20], [.84, .93, 1], 8, [[14, 11], [20, 11], [26, 11], [14, 17], [20, 17], [26, 17]], 'office'],
    [29.5, 8, 40, 20, MAT.TILE, [.34, .36, .38], [.86, .93, 1], 5.5, [[33, 10.5], [36.5, 17]], 'east hall'],
    [0, 20, 11, 28, MAT.TILE, [.40, .38, .35], [1, .88, .70], 7, [[3, 24], [8, 24]], 'reception'],
    [11, 20, 28.5, 28, MAT.TILE, [.20, .24, .26], [.30, .80, 1], 4.5, [[14.5, 24.2], [20, 24.2], [25.5, 24.2]], 'server room'],
    [28.5, 20, 40, 28, MAT.WALL, [.30, .29, .28], [1, .30, .18], 5, [[31.5, 24], [37, 25]], 'storage'],
  ],
  // [look, x, z, size x, height, size z]   looks listed in KIND below
  props: [
    // office
    ['partition', 15, 11.5, 3.6, 1.4, .1], ['desk', 14.1, 10.9, 1.6, .76, 1], ['desk', 15.9, 12.1, 1.6, .76, 1],
    ['partition', 24.8, 11.5, 3.6, 1.4, .1], ['desk', 23.9, 10.9, 1.6, .76, 1], ['desk', 25.7, 12.1, 1.6, .76, 1],
    ['partition', 15, 16.7, 3.6, 1.4, .1], ['desk', 14.1, 17.3, 1.6, .76, 1], ['desk', 15.9, 16.1, 1.6, .76, 1],
    ['partition', 24.8, 16.7, 3.6, 1.4, .1], ['desk', 23.9, 17.3, 1.6, .76, 1], ['desk', 25.7, 16.1, 1.6, .76, 1],
    ['pillar', 17.9, 14, .7, 3.1, .7], ['pillar', 22.1, 14, .7, 3.1, .7],
    ['table', 20, 10.9, 1.9, .76, 1], ['table', 20, 17.1, 1.9, .76, 1], ['table', 12.6, 14.1, 1, .76, 1.9], ['table', 27.4, 14.1, 1, .76, 1.9],
    ['cabinet', 10.97, 9.3, .6, 1.9, .9], ['cabinet', 10.97, 18.75, .6, 1.9, .9], ['cabinet', 29.03, 11.7, .6, 1.9, .9], ['cabinet', 29.03, 15.3, .6, 1.9, .9],
    ['cabinet', 16.3, 8.47, .9, 1.9, .6], ['cabinet', 16.2, 19.53, .9, 1.9, .6], ['cabinet', 24.8, 19.53, .9, 1.9, .6],
    // conference
    ['table', 17.6, 4, 2.2, .76, 1], ['table', 21.2, 4, 2.2, .76, 1], ['table', 24.7, 4.6, 1, .76, 2],
    ['credenza', 19.5, .45, 2.6, .9, .55], ['cabinet', 12.47, 5.2, .6, 1.9, .9], ['cabinet', 26.53, 1.8, .6, 1.9, .9],
    // archive
    ['shelf', 2.9, 1.9, 2, 2.1, .5], ['shelf', 2.9, 4.9, 2, 2.1, .5], ['shelf', 6.4, 1.9, 2, 2.1, .5], ['shelf', 6.4, 4.9, 2, 2.1, .5],
    ['table', 10, 6.1, 1.9, .76, 1], ['cabinet', 11.53, 2.3, .6, 1.9, .9],
    // break room
    ['vending', 39.4, 2, .75, 1.9, 1], ['vending', 39.4, 3.2, .75, 1.9, 1], ['credenza', 32, .5, 4.4, .95, .65],
    ['table', 31, 4, 1.8, .76, 1], ['table', 35.5, 2.8, 1, .76, 1.8], ['table', 35.8, 6, 1.8, .76, 1], ['couch', 28, 6.2, .85, .8, 1.9],
    // lounge
    ['couch', 2.6, 11.6, 2, .8, .85], ['couch', 2.6, 15.6, 2, .8, .85], ['table', 2.6, 13.6, 1.6, .6, .9], ['pillar', 6.4, 14, .7, 3.1, .7],
    ['planter', 6.4, 10.6, 2.2, .85, .7], ['planter', 6.4, 17.3, 2.2, .85, .7], ['table', 8.9, 13.8, 1, .76, 1.8], ['cabinet', 3.3, 19.53, .9, 1.9, .6],
    // east hall
    ['copier', 39.2, 12, .9, 1.1, 1.3], ['crate', 33.4, 12, 1, 1, 1], ['crate', 34.5, 12.2, 1, 1, 1], ['pillar', 35, 15, .7, 3.1, .7],
    ['table', 32.4, 17.4, 1, .76, 1.8], ['table', 37.4, 14.6, 1.8, .76, 1], ['planter', 37, 10, .7, .85, 2.2], ['cabinet', 36.2, 19.53, .9, 1.9, .6],
    // reception
    ['counter', 5.4, 23.2, 3.4, 1.05, .6], ['couch', .75, 26, .85, .8, 2], ['table', 8.6, 25.9, 1.8, .76, 1], ['cabinet', 10.53, 22.8, .6, 1.9, .9],
    // server room
    ['rack', 14.5, 22.6, 2.4, 2.1, .9], ['rack', 18.3, 22.6, 2.4, 2.1, .9], ['rack', 22.6, 22.6, 2.4, 2.1, .9],
    ['rack', 14, 25.8, 2.4, 2.1, .9], ['rack', 17.8, 25.8, 2.4, 2.1, .9], ['rack', 22, 25.8, 2.4, 2.1, .9], ['desk', 25.9, 26, 1.6, .76, 1], ['cabinet', 28.03, 21.8, .6, 1.9, .9],
    // storage
    ['crate', 31.6, 22, 1, 1, 1], ['crate', 32.7, 22.1, 1, 1, 1], ['crate', 35, 24.6, 1, 1, 1], ['crate2', 35, 25.7, 1, 2, 1], ['shelf', 38.6, 21.7, 2, 2.1, .5], ['table', 31.8, 26, 1.8, .76, 1], ['shelf', 39.5, 25.5, .5, 2.1, 2],
  ],
  playerStart: [2.2, 24.6, -PI / 2],
};
// act: what can be done to it. tables flip on edge, tall things topple.
const KIND = {
  desk: { act: 'flip' }, table: { act: 'flip' }, cabinet: { act: 'topple' }, shelf: { act: 'topple' }, vending: { act: 'topple' },
  partition: {}, pillar: {}, credenza: {}, couch: {}, planter: {}, copier: {}, crate: {}, crate2: {}, counter: {}, rack: {},
};

const World = (() => {
  const CS = .5; // nav cell size
  const W = { solids: [], props: [], loose: [], lamps: [], broken: [], ver: 0 };
  let NX, NZ, walk, cells, vis;
  const ci = (x, z) => clamp(floor(z / CS), 0, NZ - 1) * NX + clamp(floor(x / CS), 0, NX - 1);
  const cx = i => (i % NX + .5) * CS, cz = i => (floor(i / NX) + .5) * CS;
  const solid = (x0, y0, z0, x1, y1, z1, o = {}) => { const s = { x0, y0, z0, x1, y1, z1, ...o }; W.solids.push(s); return s; };

  // ---------- construction ----------
  const T = .15; // half wall thickness
  function build() {
    W.solids = []; W.props = []; W.loose = []; W.lamps = []; W.broken = [];
    NX = MAP.w / CS; NZ = MAP.d / CS; walk = new Uint8Array(NX * NZ); vis = new Uint8Array(NX * NZ);
    GFX.clear(true);
    const P = (l, m, x, y, z, sx, sy, sz, c, o) => GFX.put(l, m, xf(x, y, z), [sx, sy, sz], c, o);
    const wallC = [.50, .50, .47], frame = [.10, .11, .12];
    for (const [ax, at, a, b, ops] of MAP.walls) {
      const seg = (u0, u1, y0, y1, o) => {
        const s = ax === 'x' ? solid(u0, y0, at - T, u1, y1, at + T, o) : solid(at - T, y0, u0, at + T, y1, u1, o);
        if (!o.glass) P(SOLID, BOX, (s.x0 + s.x1) / 2, (y0 + y1) / 2, (s.z0 + s.z1) / 2, s.x1 - s.x0, y1 - y0, s.z1 - s.z0, wallC, { m: MAT.WALL });
      };
      const trim = (u, y, su, sy, th = T * 2 + .06) => ax === 'x' ? P(SOLID, BOX, u, y, at, su, sy, th, frame, { m: MAT.METAL }) : P(SOLID, BOX, at, y, u, th, sy, su, frame, { m: MAT.METAL });
      let u = a - T;
      for (const [o0, o1, type] of ops) {
        const top = type === 'win' ? 2.45 : 2.25, mid = (o0 + o1) / 2, len = o1 - o0;
        seg(u, o0, 0, MAP.h, { wall: 1 }); seg(o0, o1, top, MAP.h, { wall: 2 });
        trim(mid, top, len + .12, .08);
        if (type === 'win') {
          seg(o0, o1, 0, .9, { wall: 2 }); trim(mid, .9, len + .12, .07);
          for (let g = o0; g < o1 - .01; g += 1) seg(g, min(g + 1, o1), .93, top, { glass: 1, thin: ax });
          for (let g = o0; g <= o1 + .01; g += 1) trim(min(g, o1), .9 + (top - .9) / 2, .05, top - .9, .08);
        } else { trim(o0, top / 2, .08, top); trim(o1, top / 2, .08, top); }
        u = o1;
      }
      seg(u, b + T, 0, MAP.h, { wall: 1 });
    }
    for (const s of W.solids) if (s.glass) { const k = s.thin === 'x' ? ['z0', 'z1'] : ['x0', 'x1'], m = (s[k[0]] + s[k[1]]) / 2; s[k[0]] = m - .02; s[k[1]] = m + .02; }
    for (const [x0, z0, x1, z1, mat, col, lc, pw, lamps] of MAP.rooms) {
      P(SOLID, BOX, (x0 + x1) / 2, -.05, (z0 + z1) / 2, x1 - x0, .1, z1 - z0, col, { m: mat });
      for (const [x, z] of lamps) {
        W.lamps.push({ x, z, c: V.mul(lc, pw) });
        P(NOCAST, BOX, x, MAP.h - .02, z, 1.3, .05, .42, V.mul(lc, .9), { e: 2.6 }); P(NOCAST, BOX, x, MAP.h - .01, z, 1.42, .05, .54, [.2, .2, .2], { m: MAT.METAL });
      }
    }
    P(NOCAST, BOX, MAP.w / 2, MAP.h + .05, MAP.d / 2, MAP.w, .1, MAP.d, [.46, .46, .44], { m: MAT.CEIL });
    // dressing: exit signs, conduit, projector screen, vents
    for (const [x, z, r] of [[17.75, 8.19, 0], [26.25, 19.81, 0], [10.69, 10.75, 1], [29.31, 16.75, 1], [6.75, 20.19, 0]]) P(NOCAST, BOX, x, 2.5, z, r ? .04 : .5, .2, r ? .5 : .04, [.1, .9, .35], { e: .8 });
    for (const z of [8.3, 19.7]) GFX.limb(NOCAST, [.2, 2.92, z], [39.8, 2.92, z], .045, .045, [.22, .22, .22], { m: MAT.METAL });
    P(NOCAST, BOX, 12.18, 1.7, 1.6, .03, 1.2, 2, [.5, .6, .7], { e: .35, m: MAT.PAINT });
    for (const [x, z] of [[17, 13], [23, 15], [5, 13], [33, 14], [21, 2]]) for (let i = 0; i < 5; i++) P(NOCAST, BOX, x, MAP.h - .01, z - .24 + i * .12, .6, .03, .05, [.12, .12, .12], { m: MAT.METAL });
    GFX.freeze();

    for (const [k, x, z, w, h, d] of MAP.props) {
      const p = { k, x, z, w, h, d, act: KIND[k].act, state: 0, t: 0, dir: null, hp: 26, seed: rnd(1000), box: null };
      p.box = solid(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2, { prop: p });
      if (p.act === 'flip') p.box.shotY = h - .07; // you can shoot under a standing table: it is not cover until it is flipped
      W.props.push(p);
      const on = (kind, ox, oz, yaw) => W.loose.push({ kind, x: x + ox, y: h, z: z + oz, v: [0, 0, 0], r: [yaw, 0, 0], w: [0, 0, 0], on: p, c: rnd() });
      const chair = (cx, cz, yaw) => W.loose.push({ kind: 'chair', x: cx, y: 0, z: cz, v: [0, 0, 0], r: [yaw, 0, 0], w: [0, 0, 0], on: null, c: rnd() });
      if (k === 'desk') { const s = p.seed % 2 < 1 ? 1 : -1; on('monitor', -.2, -.15 * s, s > 0 ? 0 : PI); on('keys', -.2, .2 * s, 0); on('mug', .5, .1, 0); chair(x - .1, z + .85 * s, s > 0 ? 0 : PI); }
      else if (k === 'table' && h > .7) { on('paper', rnd(-.3, .3), rnd(-.2, .2), rnd(3)); on('mug', rnd(-.4, .4), rnd(-.3, .3), 0); if (w > d) { chair(x - .5, z + .8, 0); chair(x + .5, z - .8, PI); } else chair(x + .8, z, PI / 2); }
      else if (k === 'credenza') { on('mug', -.6, 0, 0); on('paper', .4, 0, .3); on('mug', -.2, .1, 1); }
      else if (k === 'counter') { on('monitor', .8, .05, PI); on('paper', -.4, 0, .2); }
    }
    refresh(); bakeLight();
  }

  // Re-derives navigation from solids. Cheap; runs whenever a prop moves.
  function refresh() {
    cells = Array.from({ length: NX * NZ }, () => []); walk.fill(0);
    const R = .22;
    for (const s of W.solids) {
      for (let j = max(0, floor(s.z0 / CS)); j <= min(NZ - 1, floor(s.z1 / CS)); j++) for (let i = max(0, floor(s.x0 / CS)); i <= min(NX - 1, floor(s.x1 / CS)); i++) cells[j * NX + i].push(s);
      if (s.glass || s.y0 > 1.8) continue;
      const v = s.y1 <= 1.1 ? 1 : 2;
      for (let j = max(0, floor((s.z0 - R) / CS)); j <= min(NZ - 1, floor((s.z1 + R) / CS)); j++) for (let i = max(0, floor((s.x0 - R) / CS)); i <= min(NX - 1, floor((s.x1 + R) / CS)); i++) {
        const x = (i + .5) * CS, z = (j + .5) * CS;
        if (x > s.x0 - R && x < s.x1 + R && z > s.z0 - R && z < s.z1 + R) walk[j * NX + i] = max(walk[j * NX + i], v);
      }
    }
    W.ver++;
  }

  // ---------- ray casts (3D boxes, accelerated by the nav grid) ----------
  let stamp = 0;
  function ray(o, d, maxT, opt = {}) { // opt.glass: hit glass; opt.any: just report a hit
    let best = maxT, hit = null, nx = 0, ny = 0, nz = 0; stamp++;
    if (d[1] < 0) { const t = -o[1] / d[1]; if (t > 0 && t < best) { best = t; hit = 'floor'; ny = 1; } }
    else if (d[1] > 0) { const t = (MAP.h - o[1]) / d[1]; if (t > 0 && t < best) { best = t; hit = 'ceiling'; ny = -1; } }
    const ix = 1 / (d[0] || 1e-9), iy = 1 / (d[1] || 1e-9), iz = 1 / (d[2] || 1e-9);
    let i = floor(o[0] / CS), j = floor(o[2] / CS); const si = ix > 0 ? 1 : -1, sj = iz > 0 ? 1 : -1;
    let tx = ((i + (si > 0)) * CS - o[0]) * ix, tz = ((j + (sj > 0)) * CS - o[2]) * iz, t = 0;
    while (t < best && i >= 0 && j >= 0 && i < NX && j < NZ) {
      for (const s of cells[j * NX + i]) {
        if (s.st === stamp || (s.glass && !opt.glass)) continue; s.st = stamp;
        const ya = s.shotY || s.y0;
        let a = (s.x0 - o[0]) * ix, b = (s.x1 - o[0]) * ix, c = (ya - o[1]) * iy, e = (s.y1 - o[1]) * iy, f = (s.z0 - o[2]) * iz, g = (s.z1 - o[2]) * iz;
        const x1 = min(a, b), y1 = min(c, e), z1 = min(f, g), n = max(x1, y1, z1), far = min(max(a, b), max(c, e), max(f, g));
        if (n > far || far < 0 || n < 0 || n >= best) continue;
        if (opt.any) return { t: n, s };
        best = n; hit = s; nx = ny = nz = 0;
        if (n === x1) nx = -si; else if (n === y1) ny = d[1] > 0 ? -1 : 1; else nz = -sj;
      }
      if (tx < tz) { t = tx; tx += CS * abs(ix); i += si; } else { t = tz; tz += CS * abs(iz); j += sj; }
    }
    return hit ? { t: best, s: hit, n: [nx, ny, nz] } : null;
  }
  const los = (a, b) => { const d = V.sub(b, a), l = V.len(d); return l < .01 || !ray(a, V.mul(d, 1 / l), l, { any: 1 }); };

  // What can a given eye see? Bit 1: a standing body in this cell, bit 2: a crouched one.
  function computeVis(eye) {
    for (let i = 0; i < walk.length; i++) {
      if (walk[i] === 2) { vis[i] = 0; continue; }
      const x = cx(i), z = cz(i);
      const c = los(eye, [x, .7, z]);
      vis[i] = c ? 3 : los(eye, [x, 1.5, z]) ? 1 : 0;
    }
    return vis;
  }

  // ---------- path search: one Dijkstra flood answers "cheapest place that satisfies X" ----------
  const cost = [], from = []; let heapI = [], heapC = [];
  const push = (i, c) => { let k = heapI.length; heapI.push(i); heapC.push(c); while (k) { const p = (k - 1) >> 1; if (heapC[p] <= c) break; heapI[k] = heapI[p]; heapC[k] = heapC[p]; k = p; } heapI[k] = i; heapC[k] = c; };
  const pop = () => { const r = heapI[0], li = heapI.pop(), lc = heapC.pop(), n = heapI.length; if (n) { let k = 0; for (; ;) { let c = 2 * k + 1; if (c >= n) break; if (c + 1 < n && heapC[c + 1] < heapC[c]) c++; if (heapC[c] >= lc) break; heapI[k] = heapI[c]; heapC[k] = heapC[c]; k = c; } heapI[k] = li; heapC[k] = lc; } return r; };
  function nearestFree(x, z) {
    const i = ci(x, z); if (!walk[i]) return i; let b = -1, bd = 1e9;
    const a = i % NX, c = floor(i / NX);
    for (let r = 1; r < 9 && b < 0; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const I = a + di, J = c + dj; if (I < 0 || J < 0 || I >= NX || J >= NZ) continue; const k = J * NX + I;
      if (!walk[k]) { const d = hypot(cx(k) - x, cz(k) - z); if (d < bd) { bd = d; b = k; } }
    }
    return b < 0 ? i : b;
  }
  /* flood(x, z, penalty(i) -> extra cost, score(i, cost) -> lower is better / null) -> best {i, cost, path} */
  function flood(x, z, penalty, score, maxCost = 90) {
    const n = NX * NZ, s = nearestFree(x, z);
    for (let i = 0; i < n; i++) { cost[i] = 1e9; from[i] = -1; } heapI = []; heapC = [];
    cost[s] = 0; push(s, 0); let best = -1, bs = 1e9; const done = new Uint8Array(n);
    while (heapI.length) {
      const i = pop(); if (done[i]) continue; done[i] = 1; const c = cost[i]; if (c > maxCost || c > bs + 25) break;
      if (!walk[i]) { const v = score(i, c); if (v !== null && v < bs) { bs = v; best = i; } }
      const a = i % NX, b = floor(i / NX), vi = walk[i];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const I = a + di, J = b + dj; if (I < 0 || J < 0 || I >= NX || J >= NZ) continue;
        const k = J * NX + I; if (walk[k] === 2 || done[k]) continue;
        if (di && dj && (vi || walk[k] || walk[b * NX + I] || walk[J * NX + a])) continue;
        const nc = c + (di && dj ? .707 : .5) + (walk[k] ? 1.1 : 0) + (penalty ? penalty(k) : 0);
        if (nc < cost[k]) { cost[k] = nc; from[k] = i; push(k, nc); }
      }
    }
    if (best < 0) return null;
    const raw = []; for (let i = best; i >= 0; i = from[i]) raw.push(i); raw.reverse();
    return { i: best, cost: cost[best], score: bs, path: simplify(raw, penalty) };
  }
  const clearLine = (a, b, pen) => { // straight walk between two cells through free, unpenalised ones
    const x0 = cx(a), z0 = cz(a), x1 = cx(b), z1 = cz(b), n = Math.ceil(hypot(x1 - x0, z1 - z0) / .2);
    for (let k = 0; k <= n; k++) {
      const x = lerp(x0, x1, k / n), z = lerp(z0, z1, k / n), i = ci(x, z);
      if (walk[i] || (pen && pen(i) > .3)) return false;
      if (walk[ci(x + .16, z)] || walk[ci(x - .16, z)] || walk[ci(x, z + .16)] || walk[ci(x, z - .16)]) return false;
    } return true;
  };
  function simplify(raw, pen) { // -> [{x, z, vault?}]
    const out = []; let k = 0;
    while (k < raw.length - 1) {
      let j = k + 1;
      if (walk[raw[j]]) { while (j < raw.length - 1 && walk[raw[j]]) j++; out.push({ x: cx(raw[j]), z: cz(raw[j]), vault: 1 }); }
      else { for (let q = min(raw.length - 1, k + 24); q > j; q--) if (clearLine(raw[k], raw[q], pen)) { j = q; break; } out.push({ x: cx(raw[j]), z: cz(raw[j]) }); }
      k = j;
    } return out;
  }
  const pathOK = (x, z, p) => { // has the world changed under this leg?
    if (p.vault) return true; const n = Math.ceil(hypot(p.x - x, p.z - z) / .25) || 1;
    for (let k = 1; k <= n; k++) if (walk[ci(lerp(x, p.x, k / n), lerp(z, p.z, k / n))] && hypot(lerp(x, p.x, k / n) - x, lerp(z, p.z, k / n) - z) > .5) return false;
    return true;
  };

  // ---------- manipulating props ----------
  const overlap = (a, b, e = .04) => a.x0 < b.x1 - e && a.x1 > b.x0 + e && a.z0 < b.z1 - e && a.z1 > b.z0 + e && a.y0 < b.y1 - e && a.y1 > b.y0 + e;
  function finalBox(p, dir) {
    const [dx, dz] = dir, a = dx ? p.w : p.d, half = a / 2; // a: extent along the fall direction
    const along = p.act === 'flip' ? [half - .1, half] : [half, half + p.h];
    const b = { y0: 0, y1: a };
    const cxp = p.x + dx * (along[0] + along[1]) / 2, czp = p.z + dz * (along[0] + along[1]) / 2, hl = (along[1] - along[0]) / 2;
    b.x0 = cxp - (dx ? hl : p.w / 2); b.x1 = cxp + (dx ? hl : p.w / 2); b.z0 = czp - (dz ? hl : p.d / 2); b.z1 = czp + (dz ? hl : p.d / 2);
    return b;
  }
  function canShove(p, dir) {
    if (!p.act || p.state) return false;
    if (p.act === 'flip') return !!(dir[0] ? p.w <= p.d : p.d <= p.w); // only over the long edge
    const b = finalBox(p, dir); if (b.x0 < 0 || b.z0 < 0 || b.x1 > MAP.w || b.z1 > MAP.d) return false;
    return !W.solids.some(s => s !== p.box && !s.glass && overlap(b, s));
  }
  // Direction to shove p so that it ends up facing (tx, tz)
  function shoveDir(p, tx, tz) {
    const c = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(d => canShove(p, d)); if (!c.length) return null;
    const v = V.norm([tx - p.x, 0, tz - p.z]); return c.sort((a, b) => (b[0] * v[0] + b[1] * v[2]) - (a[0] * v[0] + a[1] * v[2]))[0];
  }
  function shove(p, dir) {
    if (!canShove(p, dir)) return false;
    p.state = 1; p.t = 0; p.dir = dir;
    for (const l of W.loose) if (l.on === p) { l.on = null; l.v = [dir[0] * rnd(2, 4.5) + rnd(-1, 1), rnd(1.5, 3.5), dir[1] * rnd(2, 4.5) + rnd(-1, 1)]; l.w = [rnd(-8, 8), rnd(-8, 8), rnd(-8, 8)]; }
    Object.assign(p.box, finalBox(p, dir)); delete p.box.shotY; refresh();
    return true;
  }
  function breakProp(p) { W.solids.splice(W.solids.indexOf(p.box), 1); W.props.splice(W.props.indexOf(p), 1); W.broken.push(p); refresh(); }
  function restore(p) { // put a moved or broken prop back, if its place is still free
    const o = { x0: p.x - p.w / 2, y0: 0, z0: p.z - p.d / 2, x1: p.x + p.w / 2, y1: p.h, z1: p.z + p.d / 2 };
    if (W.solids.some(s => s !== p.box && !s.glass && overlap(o, s))) return;
    if (p.gone) { W.broken.splice(W.broken.indexOf(p), 1); W.props.push(p); W.solids.push(p.box); p.gone = 0; }
    Object.assign(p.box, o); if (p.act === 'flip') p.box.shotY = p.h - .07;
    Object.assign(p, { state: 0, t: 0, dir: null, hp: 26, thud: 0, claim: null }); refresh();
  }
  function breakGlass(s) { const i = W.solids.indexOf(s); if (i >= 0) { W.solids.splice(i, 1); refresh(); return true; } return false; }
  // Current transform of a prop, including the flip/topple animation
  function propXf(p) {
    if (!p.state) return xf(p.x, 0, p.z);
    const flip = p.act === 'flip', T = flip ? .42 : .62, k = clamp(p.t / T);
    const after = p.t - T, th = PI / 2 * (p.t < T ? k * k * (flip ? 1 : k) : 1 - .07 * exp(-after * 7) * abs(sin(after * 13)) * (after < 1 ? 1 : 0));
    const [dx, dz] = p.dir, a = (dx ? p.w : p.d) / 2, s = sin(th), c = cos(th);
    const o = a - c * a - (flip ? p.h * smooth(th / PI * 2) : 0), hop = flip ? .25 * sin(k * PI) : 0;
    const R = v => { const u = v[0] * dx + v[2] * dz, sx = v[0] - dx * u, sz = v[2] - dz * u, U = u * c + v[1] * s, Y = v[1] * c - u * s; return [sx + dx * U, Y, sz + dz * U]; };
    return [...R([1, 0, 0]), ...R([0, 1, 0]), ...R([0, 0, 1]), p.x + dx * o, s * a + hop, p.z + dz * o];
  }

  // ---------- bodies ----------
  // Axis-separated box movement with step-up. b: {p:[x,y,z] feet, v, r, h, ground}
  function moveBody(b, dt, onGlass) {
    const test = () => W.solids.find(s => b.p[0] + b.r > s.x0 && b.p[0] - b.r < s.x1 && b.p[2] + b.r > s.z0 && b.p[2] - b.r < s.z1 && b.p[1] + b.h > s.y0 && b.p[1] < s.y1 - .001);
    for (const a of [0, 2]) {
      const step = b.v[a] * dt; b.p[a] += step; let s = test(), guard = 0;
      while (s && guard++ < 6) {
        if (s.glass && onGlass(s)) { s = test(); continue; }
        const rise = s.y1 - b.p[1];
        if (rise > 0 && rise < (b.ground ? .36 : .5) && b.v[1] < 4.5) { const y = b.p[1]; b.p[1] = s.y1; if (!test()) { b.lift = (b.lift || 0) + rise; s = null; break; } b.p[1] = y; }
        if (!b.ground && b.h > 1.1 && rise < .6) { // tuck the legs up to dive through a window
          const y = b.p[1], h = b.h; b.h = 1.05; if (rise > 0) b.p[1] = s.y1; if (!test()) { b.lift = (b.lift || 0) + max(0, rise); s = null; break; } b.p[1] = y; b.h = h;
        }
        const lo = a ? s.z0 : s.x0, hi = a ? s.z1 : s.x1;
        // push out toward whichever side we came from
        b.p[a] = (step > 0 || (step === 0 && b.p[a] < (lo + hi) / 2)) ? lo - b.r - .001 : hi + b.r + .001;
        b.hit = abs(b.v[a]); b.v[a] = 0; s = test();
      }
    }
    b.p[1] += b.v[1] * dt; b.ground = false;
    const s = test();
    if (s && !s.glass) { if (b.v[1] <= 0) { b.p[1] = s.y1; b.ground = true; } else b.p[1] = s.y0 - b.h - .001; b.land = min(b.land || 0, b.v[1]); b.v[1] = 0; }
    if (b.p[1] <= 0) { b.p[1] = 0; b.ground = true; b.land = min(b.land || 0, b.v[1]); b.v[1] = 0; }
    b.p[0] = clamp(b.p[0], .5, MAP.w - .5); b.p[2] = clamp(b.p[2], .5, MAP.d - .5);
  }
  const roof = (b, h) => W.solids.some(s => b.p[0] + b.r > s.x0 && b.p[0] - b.r < s.x1 && b.p[2] + b.r > s.z0 && b.p[2] - b.r < s.z1 && b.p[1] + h > s.y0 && b.p[1] + .05 < s.y1 && s.y0 > b.p[1] + .1);

  function update(dt) {
    for (const p of W.props) if (p.state === 1) { p.t += dt; const T = p.act === 'flip' ? .42 : .62; if (!p.thud && p.t >= T) { p.thud = 1; Fx.thud(p); } if (p.t > T + 1) p.state = 2; }
    for (const l of W.loose) {
      if (l.on || l.sleep) continue;
      l.v[1] -= 12 * dt; l.x += l.v[0] * dt; l.z += l.v[2] * dt; l.y += l.v[1] * dt;
      const w = walk[ci(l.x, l.z)];
      if (w === 2 || (w === 1 && l.y < .5)) { l.x -= l.v[0] * dt * 1.5; l.z -= l.v[2] * dt * 1.5; l.v[0] *= -.4; l.v[2] *= -.4; }
      for (let i = 0; i < 3; i++) l.r[i] += l.w[i] * dt;
      const fl = l.kind === 'chair' ? .0 : .04;
      if (l.y < fl) {
        l.y = fl; if (l.v[1] < -1.5) Fx.clatter(l); l.v[1] *= -.3; const f = exp(-6 * dt); l.v[0] *= f; l.v[2] *= f; for (let i = 0; i < 3; i++) l.w[i] *= exp(-9 * dt);
        for (const i of [1, 2]) l.r[i] = damp(l.r[i], Math.round(l.r[i] / (PI / 2)) * PI / 2, 12, dt);
        if (abs(l.v[0]) + abs(l.v[2]) + abs(l.v[1]) < .06) l.sleep = 1;
      }
    }
  }
  function kickLoose(p, r, f, up = 1) {
    for (const l of W.loose) { const d = V.sub([l.x, l.y + .2, l.z], p), n = V.len(d); if (n > r) continue; const k = f * (1 - n / r); l.on = null; l.sleep = 0; l.v[0] += d[0] / (n + .1) * k; l.v[2] += d[2] / (n + .1) * k; l.v[1] += k * .5 * up; for (let i = 0; i < 3; i++) l.w[i] += rnd(-1, 1) * k * 2 * (up ? 1 : i ? 0 : .5); }
  }

  // ---------- baked lighting: every texel asks each lamp "can I see you past the walls?" ----------
  function bakeLight() {
    const S = 4, w = MAP.w * S, h = MAP.d * S, col = new Float32Array(w * h * 4), dir = new Float32Array(w * h * 4), walls = W.solids.filter(s => s.wall === 1);
    const blocked = (x0, z0, x1, z1) => { for (const s of walls) { const dx = x1 - x0 || 1e-9, dz = z1 - z0 || 1e-9, a = (s.x0 - x0) / dx, b = (s.x1 - x0) / dx, c = (s.z0 - z0) / dz, d = (s.z1 - z0) / dz; const n = max(min(a, b), min(c, d)), f = min(max(a, b), max(c, d)); if (n < f && f > 0 && n < 1) return 1; } return 0; };
    const near = W.lamps.map(() => 0);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = (i + .5) / S, z = (j + .5) / S, k = (j * w + i) * 4; let r = 0, g = 0, b = 0, X = 0, Y = 0, Z = 0;
      for (const l of W.lamps) {
        const dx = l.x - x, dz = l.z - z, q = dx * dx + dz * dz; if (q > 110) continue; let v = 0;
        for (const [ox, oz] of [[-.5, -.15], [.5, .15], [-.2, .4], [.2, -.4]]) v += 1 - blocked(x, z, l.x + ox, l.z + oz); if (!v) continue;
        const d2 = q + 4.4, I = v / 4 * max(0, 1 - q / 110) / d2, m = I / sqrt(d2);
        r += l.c[0] * I; g += l.c[1] * I; b += l.c[2] * I; X += dx * m; Y += 2.1 * m; Z += dz * m;
      }
      let open = 0; for (let a = 0; a < 8; a++) { const A = a * PI / 4; for (const q of [.3, .6]) open += blocked(x, z, x + cos(A) * q, z + sin(A) * q) ? 0 : 1; }
      col.set([r, g, b, 1], k); const L = hypot(X, Y, Z) || 1; dir.set([X / L, Y / L || 1, Z / L, .45 + .55 * open / 16], k);
    }
    GFX.setLight(w, h, MAP.w, MAP.d, col, dir); W.lm = { col, w, h, S };
  }
  const lightAt = (x, z) => { const l = W.lm, k = (clamp(floor(z * l.S), 0, l.h - 1) * l.w + clamp(floor(x * l.S), 0, l.w - 1)) * 4; return l.col[k] * .3 + l.col[k + 1] * .6 + l.col[k + 2] * .1; };

  // ---------- drawing ----------
  function draw(t) {
    const G = GFX.put;
    for (const p of W.props) {
      const M = propXf(p), { w, h, d, k } = p, rs = p.seed;
      const b = (mesh, x, y, z, sx, sy, sz, c, o) => G(SOLID, mesh, xfMul(M, [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z]), [sx, sy, sz], c, o);
      const metal = { m: MAT.METAL }, wood = { m: MAT.WOOD }, cloth = { m: MAT.CLOTH };
      if (p.act === 'flip') {
        const c = k === 'desk' ? [.46, .42, .36] : [.36, .21, .11];
        b(BOX, 0, h - .03, 0, w, .06, d, c, wood); b(BOX, 0, h - .09, 0, w - .2, .06, d - .2, [.1, .1, .1], metal);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) b(BOX, sx * (w / 2 - .07), h / 2 - .03, sz * (d / 2 - .07), .06, h - .06, .06, [.13, .13, .14], metal);
      } else if (k === 'cabinet') {
        const fx = w < d, c = [[.30, .33, .33], [.24, .27, .24], [.35, .32, .26]][floor(rs) % 3], open = p.state ? clamp(p.t * 1.6 - .5) : 0; b(BOX, 0, h / 2, 0, w, h, d, c, metal);
        for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
          const y = h * (i + .5) / 4, o = open * [.3, .12, .22, .05][i] * (s > 0 ? 1 : 0), L = (fx ? w : d) / 2 + .012 + o / 2, f = (fx ? d : w) - .08, c2 = V.mul(c, 1.12);
          fx ? b(BOX, s * L, y, 0, .024 + o, h / 4 - .05, f, c2, metal) : b(BOX, 0, y, s * L, f, h / 4 - .05, .024 + o, c2, metal);
          fx ? b(BOX, s * (L + o / 2 + .02), y + .08, 0, .03, .03, .2, [.6, .6, .6], metal) : b(BOX, 0, y + .08, s * (L + o / 2 + .02), .2, .03, .03, [.6, .6, .6], metal);
        }
      } else if (k === 'shelf') {
        const c = [.28, .26, .24], fx = w < d; for (const sx of [-1, 1]) for (const sz of [-1, 1]) b(BOX, sx * (w / 2 - .03), h / 2, sz * (d / 2 - .03), .05, h, .05, c, metal);
        b(BOX, 0, h / 2, 0, fx ? .03 : w, h, fx ? d : .03, V.mul(c, .7), metal);
        for (let i = 0; i < 5; i++) { const y = .08 + i * (h - .14) / 4; b(BOX, 0, y, 0, w, .04, d, c, metal); if (i < 4) for (let j = 0; j < 4; j++) { const q = sin(rs + i * 7.3 + j * 3.1); if (q < -.5) continue; const u = (j - 1.5) * .46, H = .24 + .1 * q; b(BOX, fx ? 0 : u, y + .02 + H / 2, fx ? u : 0, fx ? .4 : .38, H, fx ? .38 : .4, q > .4 ? [.40, .29, .17] : [.33, .31, .28], wood); } }
      } else if (k === 'vending') {
        b(BOX, 0, h / 2, 0, w, h, d, [.30, .04, .04], metal); const s = -1, broke = p.state && sin(t * 30 + rs) > 0 ? .2 : 1; b(BOX, s * (w / 2 + .005), h * .58, -.1, .02, h * .62, d * .62, [.55, .8, 1], { e: .9 * broke });
        for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) b(CYL, s * (w / 2 + .03), .72 + i * .3, -.34 + j * .12, .06, .14, .06, [[.8, .1, .1], [.1, .5, .2], [.9, .6, .1], [.1, .2, .7]][(i + j) % 4]);
        b(BOX, s * (w / 2 + .02), .28, 0, .04, .2, d * .7, [.02, .02, .02]);
      } else if (k === 'partition') { b(BOX, 0, h / 2, 0, w, h - .06, d * .7, [.20, .26, .30], { m: MAT.FABRIC }); b(BOX, 0, h - .02, 0, w + .04, .05, d, [.3, .3, .3], metal); for (const s of [-1, 1]) b(BOX, s * w / 2, h / 2, 0, .06, h, d, [.3, .3, .3], metal); }
      else if (k === 'pillar') { b(BOX, 0, h / 2, 0, w, h, d, [.44, .43, .41], { m: MAT.WALL }); b(BOX, 0, .5, 0, w + .03, 1, d + .03, [.13, .15, .16], metal); }
      else if (k === 'credenza' || k === 'counter') { b(BOX, 0, h / 2, 0, w - .04, h, d - .06, k === 'counter' ? [.20, .22, .23] : [.28, .17, .10], k === 'counter' ? metal : wood); b(BOX, 0, h - .02, 0, w + .06, .05, d + .04, [.40, .38, .35], { m: MAT.PAINT }); for (let i = 0; i < w - .5; i += .8) b(BOX, -w / 2 + .5 + i, h / 2, 0, .012, h * .8, d + .004, [.05, .05, .05]); }
      else if (k === 'couch') { const c = [.17, .10, .08], al = w > d, o = { m: MAT.PAINT }; b(RBOX, 0, .24, 0, w, .4, d, c, o); al ? b(RBOX, 0, .5, -d / 2 + .13, w, .62, .26, c, o) : b(RBOX, -w / 2 + .13, .5, 0, .26, .62, d, c, o); for (const s of [-1, 1]) al ? b(RBOX, s * (w / 2 - .12), .36, 0, .24, .5, d, c, o) : b(RBOX, 0, .36, s * (d / 2 - .12), w, .5, .24, c, o); for (const s of [-.4, .4]) al ? b(RBOX, s * (w - .45) * .95 / 1.0 * .62, .45, .1, (w - .5) / 2, .18, d - .3, V.mul(c, 1.25), o) : b(RBOX, .1, .45, s * (d - .45) * .6, w - .3, .18, (d - .5) / 2, V.mul(c, 1.25), o); }
      else if (k === 'planter') { b(BOX, 0, h / 2 - .1, 0, w, h - .2, d, [.34, .33, .31], { m: MAT.WALL }); b(BOX, 0, h - .22, 0, w - .1, .08, d - .1, [.07, .05, .03]); const al = w > d; for (let i = 0; i < 16; i++) { const u = (i / 15 - .5) * ((al ? w : d) - .3), q = sin(rs + i * 12.9), r = cos(rs + i * 4.1), B = [al ? u : q * .15, h - .2, al ? q * .15 : u], E = V.add(B, [q * .25, .42 + .2 * r, r * .25]); GFX.limb(SOLID, xfPt(M, B), xfPt(M, E), .05, .004, [.07, .16 + .05 * r, .05]); } }
      else if (k === 'copier') { b(BOX, 0, .5, 0, w, 1, d, [.5, .5, .48]); b(BOX, 0, 1.05, 0, w - .05, .1, d - .05, [.12, .12, .13]); b(BOX, -w / 2 - .01, .8, -.2, .03, .15, .4, [.2, .9, .7], { e: .5 }); }
      else if (k === 'crate' || k === 'crate2') for (let i = 0; i < h; i++) { b(BOX, 0, i + .5, 0, w - .05, .95, d - .05, [.34, .25, .14], wood); for (const s of [-1, 1]) for (const q of [-1, 1]) { b(BOX, s * (w / 2 - .05), i + .5, q * (d / 2 - .05), .1, 1, .1, [.27, .19, .10], wood); b(BOX, 0, i + .5 + s * .45, q * (d / 2 - .02), w, .1, .05, [.27, .19, .10], wood); b(BOX, q * (w / 2 - .02), i + .5 + s * .45, 0, .05, .1, d, [.27, .19, .10], wood); } }
      else if (k === 'rack') { b(BOX, 0, h / 2, 0, w, h, d, [.06, .065, .07], metal); for (const s of [-1, 1]) for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) { b(BOX, (j - 1) * .78, .25 + i * .27, s * (d / 2 + .01), .7, .2, .02, [.10, .11, .12], metal); const on = sin(t * (2 + (i * 7 + j * 3) % 5) + i * 5 + j * 9 + rs) > 0; b(BOX, (j - 1) * .78 - .25, .25 + i * .27, s * (d / 2 + .025), .03, .03, .01, on ? [.1, 1, .5] : [.1, .4, 1], { e: 2.2 }); } }
    }
    for (const l of W.loose) {
      const M = xf(l.x, l.y, l.z, l.r[0], l.r[1], l.r[2]), b = (mesh, x, y, z, sx, sy, sz, c, o) => G(SOLID, mesh, xfMul(M, [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z]), [sx, sy, sz], c, o);
      if (l.draw) l.draw(M);
      else if (l.kind === 'chair') { const c = [.07, .08, .10]; b(RBOX, 0, .46, 0, .46, .1, .46, c, { m: MAT.FABRIC }); b(RBOX, 0, .78, .21, .42, .5, .07, c, { m: MAT.FABRIC }); b(CYL, 0, .25, 0, .06, .36, .06, [.2, .2, .2], { m: MAT.METAL }); b(BOX, 0, .06, 0, .5, .05, .06, [.1, .1, .1]); b(BOX, 0, .06, 0, .06, .05, .5, [.1, .1, .1]); }
      else if (l.kind === 'monitor') { b(BOX, 0, .27, 0, .54, .34, .04, [.05, .05, .055]); if (!l.dead) b(BOX, 0, .27, .022, .5, .3, .005, l.c > .5 ? [.25, .6, .8] : [.3, .75, .45], { m: MAT.SCREEN, e: l.on ? .8 : .25 }); b(BOX, 0, .06, 0, .05, .12, .04, [.05, .05, .05]); b(BOX, 0, .01, .02, .22, .02, .16, [.05, .05, .05]); }
      else if (l.kind === 'keys') b(BOX, 0, .015, 0, .42, .025, .15, [.08, .08, .085]);
      else if (l.kind === 'mug') b(CYL, 0, .05, 0, .075, .1, .075, l.c > .5 ? [.5, .12, .08] : [.6, .6, .56]);
      else b(BOX, 0, .004, 0, .21, .008, .3, [.62, .61, .56]);
    }
    for (const s of W.solids) if (s.glass) G(BLEND, BOX, xf((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, (s.z0 + s.z1) / 2), [s.x1 - s.x0, s.y1 - s.y0, s.z1 - s.z0], [.5, .7, .7], { m: MAT.GLASS });
  }
  const roomAt = (x, z) => MAP.rooms.findIndex(r => x >= r[0] && x < r[2] && z >= r[1] && z < r[3]);

  Object.defineProperties(W, Object.getOwnPropertyDescriptors({ get walk() { return walk; }, get vis() { return vis; }, get NX() { return NX; }, get NZ() { return NZ; } }));
  return Object.assign(W, { restore, build, refresh, ray, los, computeVis, flood, ci, cx, cz, nearestFree, pathOK, canShove, shoveDir, shove, finalBox, breakProp, breakGlass, propXf, moveBody, roof, update, kickLoose, lightAt, draw, roomAt, CS });
})();
