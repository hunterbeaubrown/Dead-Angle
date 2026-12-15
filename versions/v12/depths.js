'use strict';
/* depths.js — what lies under a level. Most outdoor missions have a second map below them: an old cistern under the desert, a closed
   station under the city, a pump hall under the snow. It sits beside the main map in the same grid (World.zones, as the odd doors do),
   so only the map you are in is drawn, and a hatch with a moment of black between leads from one to the other.
   Two hatches go down to two ladders: one way in, another way out somewhere else. */

// ---------- places below ----------
// A hall two storeys high: a floor with water or rails below, galleries round the walls above, two stairs between
function hall(B, o) {
  const { c } = B, two = 2 * ST; Object.assign(c, { name: o.name, h: two, two: 1, tiers: 2, style: o.wall, floor: o.floor, ceil: o.ceil, fog: o.fog, flick: o.flick || .2 });
  B.deck(1, [[4, 4, 20, 20]], { floor: o.gal, bot: o.ceil, stuff: o.stuff || 'slab' });
  B.stairs(10, 5, 4, 5, 2, { style: o.wall }); B.stairs(14, 17, 20, 17, 2, { style: o.wall });
  B.up(1); B.rail(4, 4, 20, 4); B.rail(4, 20, 20, 20); B.rail(4, 7, 4, 20); B.rail(20, 4, 20, 17); B.up(0);
  for (const [x, z] of o.pillars) B.pillar(x, z, .9, { h: two - .25, style: o.wall, stuff: 'concrete' });
}
Object.assign(AREAS, {
  cistern(B) { // a drowned hall of pillars: under the desert it is old stone, under the snow a pump hall, under the garden a crypt
    const { c } = B, k = World.level.look || 'cistern', T = {
      cistern: { name: pick(['The old cistern', 'The well hall', 'Under the sand']), wall: WALLS.brick([.42, .33, .22]), floor: { mat: MAT.CONC, col: [.30, .25, .18] }, gal: { mat: MAT.CONC, col: [.34, .28, .20] }, ceil: { mat: MAT.CONC, col: [.24, .20, .15] }, lamp: [1, .62, .30], fog: [.010, .008, .006, .03] },
      bunker: { name: pick(['Pump hall', 'Boiler deck', 'The low station']), wall: WALLS.conc([.30, .32, .33]), floor: { mat: MAT.CONC, col: [.20, .21, .22] }, gal: { mat: MAT.METAL, col: [.16, .17, .18] }, ceil: { mat: MAT.CONC, col: [.18, .19, .20] }, lamp: [.80, .90, 1], fog: [.008, .010, .013, .03], stuff: 'steel' },
      crypt: { name: pick(['The crypt', 'Under the chapel', 'The ossuary']), wall: WALLS.brick([.25, .22, .20]), floor: { mat: MAT.CONC, col: [.16, .15, .14] }, gal: { mat: MAT.CONC, col: [.20, .18, .16] }, ceil: { mat: MAT.CONC, col: [.13, .12, .11] }, lamp: [1, .55, .25], fog: [.010, .008, .007, .04] },
    }[k] || {};
    hall(B, { ...T, pillars: [[7.5, 10], [16.5, 10], [7.5, 14], [16.5, 14]] });
    B.deco(SOLID, BOX, 12, .02, 12, 2.2, .04, 12, k === 'bunker' ? [.05, .07, .08] : [.06, .07, .05], { m: MAT.WATER }); for (const s of [-1, 1]) B.deco(SOLID, BOX, 12 + s * 1.2, .08, 12, .25, .16, 12.2, V.mul(T.floor.col, 1.3), { m: MAT.CONC });
    if (k === 'bunker') for (const z of [8.5, 15.5]) { B.prop('boiler', 6.5, z, 1.8, 2.3, 1.8); B.pipe(4.2, z, 19.8, z, 3.2, .16, [.22, .24, .25]); } else for (const [x, z] of [[6.5, 12], [17.5, 12]]) B.prop('crate', x, z, 1, 1, 1);
    B.scatter(8, (x, z) => rnd() < .5 ? B.prop('barrel', x, z, .6, .9, .6) : B.prop('crate', x, z, 1, rnd() < .4 ? 2 : 1, 1));
    B.lamps([[7, 7], [17, 7], [7, 17], [17, 17]], T.lamp, 3.6, { look: 'bulb', y: 3.2, dead: .3, r: 9 });
    B.up(1); B.scatter(5, (x, z) => B.prop('crate', x, z, 1, 1, 1)); B.lamps([[2, 2], [22, 2], [2, 22], [22, 22], [12, 2], [12, 22]], T.lamp, 3, { look: 'bulb', y: 3.1, dead: .3, r: 8 }); B.spot('upper', 2, 12, 0); B.up(0);
    B.spot('in', 12, 20, 0); B.spot('obj', 12, 12, 0);
  },
  station(B) { // a platform nobody uses: a car left standing, the concourse above
    const { c } = B, tile = WALLS.plaster([.50, .52, .48]); hall(B, { name: pick(['Closed station', 'Platform four', 'Harbour line']), wall: tile, floor: { mat: MAT.TILE, col: [.30, .30, .28] }, gal: { mat: MAT.TILE, col: [.26, .25, .23] }, ceil: { mat: MAT.PAINT, col: [.30, .31, .30] }, fog: [.007, .009, .011, .03], flick: .3, pillars: [[8, 9], [16, 9], [8, 15], [16, 15]] });
    const car = WALLS.plaster([.32, .36, .40]); B.block(5.6, 10.6, 18.4, 13.4, 2.7, { style: car, stuff: 'steel', th: .12, ops: [[7.5, 9, 'door'], [11.25, 12.75, 'door'], [15, 16.5, 'door'], [9.5, 11, 'win'], [13, 14.6, 'win']] });
    B.deco(SOLID, BOX, 12, 2.78, 12, 12.9, .14, 2.9, [.26, .29, .32], { m: MAT.METAL }); B.deco(NOCAST, BOX, 12, 2.6, 12, 11, .05, .3, [1, .95, .8], { e: 1.4 }); for (const z of [10, 14]) B.deco(SOLID, BOX, 12, .03, z, 23, .06, .12, [.30, .28, .25], { m: MAT.METAL });
    for (const z of [8.7, 15.3]) B.prop('bench', 12, z, 2, .5, .6); B.scatter(5, (x, z) => B.prop(rnd() < .5 ? 'crate' : 'vending', x, z, rnd() < .5 ? 1 : .75, rnd() < .5 ? 1 : 1.9, 1));
    B.lamps([[8, 6], [16, 6], [8, 18], [16, 18], [12, 12]], [.85, .95, 1], 3.6, { y: 3.3, dead: .3, r: 9 });
    B.up(1); for (const z of [2, 22]) B.prop('bench', 12, z, 2.4, .5, .6); B.scatter(4, (x, z) => B.prop('crate', x, z, 1, 1, 1)); B.lamps([[2, 2], [22, 2], [2, 22], [22, 22], [12, 2], [12, 22]], [.85, .95, 1], 3, { y: 3.1, dead: .3, r: 8 }); B.spot('upper', 2, 12, 0); B.up(0);
    B.spot('in', 12, 21, 0); B.spot('obj', 12, 12, 0);
  },
});

const DEEP = { // which missions have something underneath, and what it is
  city: { look: 'station', mid: 'station', cells: ['tunnels', 'tunnels', 'server', 'station', 'garage'] },
  giant: { look: 'station', mid: 'station', cells: ['tunnels', 'tunnels', 'server', 'garage'] },
  desert: { look: 'cistern', mid: 'cistern', cells: ['tunnels', 'cistern', 'vault', 'tunnels'] },
  mail: { look: 'cistern', mid: 'cistern', cells: ['tunnels', 'cistern', 'tunnels', 'vault'] },
  snow: { look: 'bunker', mid: 'cistern', cells: ['tunnels', 'server', 'warehouse', 'containers'] },
  march: { look: 'bunker', mid: 'cistern', cells: ['tunnels', 'server', 'cistern', 'containers'] },
  plum: { look: 'crypt', mid: 'cistern', cells: ['tunnels', 'cistern', 'library', 'tunnels'] },
};
const Depths = {
  list: [], zone: null,
  // the map below, to be joined beside the main one
  pocket(M) { const d = DEEP[M.id]; if (!d || M.stages) return []; return [{ ...floors(d.cells, { n: 3, mid: d.mid }), kind: 'deep', deep: 1, look: d.look }]; },
  // two hatches above, two ladders below, joined in pairs
  build(S) {
    this.list = []; this.zone = null; this.seen = 0; const Z = World.zones && World.zones.find(z => z.L.deep); if (!Z) return; this.zone = Z;
    const L = S.M, home = World.home0 || World.main()[0], cands = shuffle(World.main().filter(c => c.field !== false && !c.wild && !c.rim && c !== home && hypot(c.x - home.x, c.z - home.z) > 30)), ups = [];
    for (const c of cands) { if (ups.length > 1) break; if (ups.some(u => hypot(u.p[0] - c.x - 12, u.p[2] - c.z - 12) < 70)) continue; if (!c.field) continue; const s = Rifts.open(c); if (s) ups.push(s); }
    if (ups.length < 2) for (const c of cands) { if (ups.length > 1) break; if (!c.field || ups.some(u => u.c === c)) continue; const s = Rifts.open(c, 1); if (s) ups.push(s); }
    const cells = Rifts.cells(Z), corner = (i, j) => cells.find(c => c.I === Z.I + i && c.J === Z.J + j), downs = [corner(0, 0), corner(2, 2)].map(c => { const p = freeAt(c, 0); return { p, yaw: 0, c }; });
    ups.forEach((u, i) => { const d = downs[i]; if (!d) return; const a = this.hatch(u.p, u.yaw, 1), b = this.hatch(d.p, 0, 0); a.to = b; b.to = a; });
    if (!this.list.length) return;
    // who keeps it, and what they keep there
    const put = (k, c, n) => { const q = Game.free(c, 80); if (q) Game.putItem(k, [q[0], q[2] + .05, q[1]], GUNS[k] ? { ammo: GUNS[k].mag, res: GUNS[k].mag * 2 } : n ? { n } : {}); };
    let bands = 0; for (const c of shuffle(cells)) { const end = downs.some(d => d.c === c); if (bands < 4 && (!end && rnd() < .7 || c.type === 'cistern' || c.type === 'station')) { bands++; const s = Game.band(freeAt(c, floor(rnd(c.tiers))), crew(S.lv || 0), 6); if (s && S.dress) S.dress(s); } put('med', c); if (rnd() < .6) put('nade', c); if (rnd() < .5) put('c4', c, 2); if (rnd() < .3) put(pick(['shotgun', 'smg', 'rifle', 'smartp']), c); }
  },
  hatch(p, yaw, top) {
    p = [...p]; const r = { x: p[0], z: p[2], p, yaw, top, reach: 1.7, any: 1, tall: top ? 2 : 4,
      tip: () => top ? `<kbd>E</kbd> Climb down` : `<kbd>E</kbd> Climb up`,
      use: () => this.go(r),
      draw() {
        const M = xf(p[0], p[1], p[2], yaw), b = (m, x, y, z, a, h, d, c, q) => GFX.put(q && q.e ? NOCAST : SOLID, m, xfMul(M, xf(x, y, z)), [a, h, d], c, q), mt = { m: MAT.METAL }, iron = [.12, .12, .13], li = (a, e, w = .03) => GFX.limb(SOLID, xfPt(M, a), xfPt(M, e), w, w, iron, mt);
        if (top) {
          b(BOX, 0, .06, 0, 1.5, .12, 1.5, [.30, .29, .27], { m: MAT.CONC }); b(BOX, 0, .125, 0, 1.0, .01, 1.0, [.01, .01, .01]);
          GFX.put(SOLID, BOX, xfMul(M, xfMul(xf(0, .14, -.55, 0, -1.75), xf(0, 0, .5))), [1.0, .06, 1.0], [.16, .15, .14], mt);
          for (const s of [-.3, .3]) li([s, -.5, 0], [s, 1.0, 0]); li([-.3, 1.0, 0], [.3, 1.0, 0], .025);
          li([.75, 0, .6], [.75, 1.7, .6], .025); b(BALL, .75, 1.75, .6, .16, .16, .16, [1, .55, .2], { e: 3.5 });
        } else {
          const H = World.ceil(p[0], p[2]) - p[1]; for (const s of [-.3, .3]) li([s, 0, .7], [s, H, .7]); for (let y = .3; y < H; y += .32) li([-.3, y, .7], [.3, y, .7], .018);
          b(BOX, 0, H - .02, .7, 1.0, .03, 1.0, [.85, .8, .7], { e: 1.6 }); b(BOX, 0, .02, .7, 1.4, .02, 1.0, [.05, .05, .05]);
        }
      } };
    World.addRig(r, World.cellAt(p[0], p[2])); this.list.push(r); return r;
  },
  go(r) {
    if (this.busy || !r.to) return; const P = Player, q = r.to, down = r.top, nm = down ? (World.cellAt(q.p[0], q.p[2]) || {}).name || 'Below' : 'Back up'; this.busy = 1; Snd.play('step', P.p, 1.2);
    Game.fade(1, nm, down ? 'Down the ladder' : ''); Game.later(.7, () => { P.p = [q.p[0], q.p[1] + .05, q.p[2]]; P.v = [0, 0, 0]; P.yaw = q.yaw + (q.top ? PI : 0); P.pitch = 0; P.grace = max(P.grace || 0, 1);
      World.cell = null; World.follow(P, 0, true); if (World.cell) Game.fog = [...World.cell.fog]; Game.fade(0); this.busy = 0; if (down && !this.seen) { this.seen = 1; if (typeof Perks !== 'undefined') Perks.gain(40); } });
  },
  // a word the first time one is close
  step() { if (this.list.length && !World.rigs.includes(this.list[0])) this.list = []; if (!this.list.length || this.told || Game.mode !== 'play') return; const P = Player; for (const r of this.list) if (r.top && V.dist(r.p, P.p) < 22) { this.told = 1; Game.note('A hatch, and a ladder down. Something is under here'); } },
  // the hatch that leads back up from where you are below, the nearest one
  out() { const P = Player; let b = null; for (const r of this.list) if (!r.top && r.to && (!b || V.dist(r.p, P.p) < V.dist(b.p, P.p))) b = r; return b && b.to; },
  route(q, t) { const P = Player; if (World.zone.L.deep) { let b = null; for (const r of this.list) if (!r.top && (!b || V.dist(r.p, P.p) < V.dist(b.p, P.p))) b = r; return b ? { p: V.add(b.p, [0, 2, 0]), n: `${q.n}, up the ladder` } : q; } let b = null; for (const r of this.list) if (r.top && (!b || V.dist(r.p, P.p) < V.dist(b.p, P.p))) b = r; return b ? { p: V.add(b.p, [0, 1.8, 0]), n: `${q.n}, down the hatch` } : q; },
  marks() { const P = Player; if (this.seen || !this.list.length || !World.rigs.includes(this.list[0])) return []; return this.list.filter(r => r.top && V.dist(r.p, P.p) < 60).slice(0, 1).map(r => ({ p: V.add(r.p, [0, 1.9, 0]), n: 'A way down' })); },
  reset() { this.list = []; this.zone = null; this.told = 0; this.busy = 0; },
};
