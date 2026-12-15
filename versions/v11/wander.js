'use strict';
/* wander.js — Sleepwalk: no missions, every dream at once, joined by doors.
   The place you are in is loaded with every place it has a door to (up to three), side by side in one grid (World.zones, as in rifts.js):
   those doors you can see through and walk through. Doors to places further away are closed doors with a moment of black behind them.
   Every place also has doors into itself, and one door into the House, whose rooms change when you are not looking (the Endless engine);
   its doors out never stay where they were. Nine keepsakes are left lying about, one in every place. */
const PLACES = {
  city: { name: 'Rain Street', keep: 'a wet umbrella', make: () => district(6, [['offices', .3], ['shop', .5], ['flats', .7], ['plaza', .5]], { fill: ['offices', 'shop', 'flats', 'lot', 'market'] }) },
  hotel: { name: 'The hotel', keep: 'a room key', make: () => floors(['hotel', 'library', 'hotel', 'lobby', 'hotel'], { n: 3 }) },
  offices: { name: "Nobody's office", keep: 'a stopped watch', make: () => floors(['office', 'office', 'lab', 'server', 'office'], { n: 3 }) },
  station: { name: 'The last train', keep: 'a ticket for yesterday', make: () => ({ ...floors(['tunnels', 'station', 'server', 'tunnels'], { n: 3, mid: 'station' }), look: 'station' }) },
  cistern: { name: 'Under the sand', keep: 'a jar of clean water', make: () => ({ ...floors(['tunnels', 'cistern', 'vault', 'tunnels'], { n: 3, mid: 'cistern' }), look: 'cistern' }) },
  desert: { name: 'The salt flats', keep: 'a compass that points at you', make: () => country('desert', 6, [['ruin', 1.5], ['camp', 2.4], ['house', 3.2], ['ruin', 4]], { hills: 5 }) },
  snow: { name: 'The white field', keep: 'one glove', make: () => country('snow', 6, [['house', 1.5], ['camp', 2.4], ['ruin', 3.2], ['house', 4]], { hills: 4 }) },
  garden: { name: 'The plum garden', keep: 'a plum stone', make: () => country('garden', 6, [['grove', 1.5], ['house', 2.4], ['ruin', 3], ['grove', 4]], { hills: 2.4, fill: ['grove', 'ruin'] }) },
  house: { name: 'The House', keep: 'a page torn from a book' },
};
const LINKS = [['city', 'hotel'], ['city', 'station'], ['city', 'offices'], ['hotel', 'garden'], ['hotel', 'snow'], ['station', 'cistern'], ['cistern', 'desert'], ['desert', 'snow'], ['desert', 'garden'], ['offices', 'garden']];
const Wander = {
  on: 0, at: 'city', from: null, house: 0, save: null, far: [], gifts: [], fresh_: 0,
  // ---------- keeping what you found ----------
  load() { try { return JSON.parse(localStorage.getItem('deadangle-wander')); } catch (e) { return null; } },
  store() { try { localStorage.setItem('deadangle-wander', JSON.stringify(this.save)); } catch (e) { } },
  fresh: () => ({ at: 'city', found: {}, kit: null }),
  count() { return Object.keys(this.save.found).length; },
  near: k => LINKS.filter(l => l.includes(k)).map(l => l[0] === k ? l[1] : l[0]),
  keep() { const P = Player; if (!this.save || !P.slots) return; this.save.kit = JSON.parse(JSON.stringify({ slots: P.slots.map(s => s && s.res === Infinity ? { ...s, res: 9999 } : s), cur: P.cur, nades: P.nades, c4: P.c4, kits: P.kits, gear: P.gear })); },
  dress() { const P = Player, K = this.save.kit || { slots: [{ k: 'pistol', ammo: 15, res: 9999 }, { k: 'rifle', ammo: 30, res: 120 }, { k: 'knife', ammo: 1, res: 0 }], cur: 1, nades: 3, c4: 2, kits: 2, gear: null }; Object.assign(P, JSON.parse(JSON.stringify(K))); for (const s of P.slots) if (s && s.k === 'pistol') s.res = Infinity; P.hp = maxHp(); P.wear = 'crew'; },
  // ---------- going somewhere ----------
  begin(fresh) { this.save = (!fresh && this.load()) || this.fresh(); this.on = 0; this.go(this.save.at === 'house' ? 'city' : this.save.at, null); this.on = 1; },
  go(k, from) {
    if (this.on && Player.slots) this.keep(); Story.hang(); Game.story = 0; this.from = from; this.far = []; this.gifts = []; this.told = 0;
    if (k === 'house') return this.toHouse(from);
    this.house = 0; this.at = k; this.save.at = k; this.store(); Snd.play('dream', null, .8);
    const ks = [k, ...this.near(k)], slots = [[0, 0], [6, 0], [0, 6], [6, 6]], Ls = ks.map(q => ({ ...PLACES[q].make(), place: q })), zones = Ls.map((L, i) => ({ I: slots[i][0], J: slots[i][1], n: L.n, L }));
    const L = { ...Ls[0], n: 12, zones, own: 'wander', title: PLACES[k].name, sub: `${this.count()} of 9 keepsakes found`, hold: 1.4 }; L.ready = () => this.ready(ks);
    Game.enter(L); Game.story = 0;
  },
  ready(ks) {
    const Z = World.zones, used = []; World.home0 = null; Rifts.told = {}; Rifts.near0 = 0; World.beyond = P => { const E = Rifts.facing(P); return E && { zone: E.f.z, cell: E.f.c }; }; this.ks = ks;
    const spot = z => this.spot(z, used), pair = (a, b) => { const s = spot(a), t = s && spot(b); if (t) Rifts.hang(Rifts.end(a, s), Rifts.end(b, t)); };
    for (let i = 0; i < Z.length; i++) for (let j = i + 1; j < Z.length; j++) if (LINKS.some(l => l.includes(ks[i]) && l.includes(ks[j]))) pair(Z[i], Z[j]); // doors you can see through, between places that are loaded
    for (const z of Z) for (let n = z.L.field ? 2 : 1; n > 0; n--) pair(z, z); // doors into the same place, somewhere else
    Z.forEach((z, i) => { for (const t of this.near(ks[i])) if (!ks.includes(t)) { const s = spot(z); if (s) this.door(z, s, t, ks[i]); } if (i === 0 || rnd() < .5) { const s = spot(z); if (s) this.door(z, s, 'house', ks[i]); } }); // closed doors further away
    Rifts.link(); this.arrive(ks); Z.forEach((z, i) => this.fill(z, ks[i])); Game.note(`${PLACES[ks[0]].name}. Doors lead everywhere: {use} opens them`);
  },
  // a place for a door: open ground outdoors, a bare wall indoors, never close to another door
  spot(z, used) {
    const bad = ['vault', 'void', 'courtyard', 'loft', 'mesa', 'tower', 'pad', 'maze', 'row', 'wreck'], cs = shuffle(Rifts.cells(z).filter(c => !bad.includes(c.type)));
    for (const c of cs) { if (used.some(u => hypot(u[0] - c.x - 12, u[2] - c.z - 12) < 9)) continue; const s = z.L.field ? Rifts.open(c) : Rifts.wall(c); if (s && !used.some(u => V.dist(u, s.p) < 10)) { used.push(s.p); return s; } }
    return null;
  },
  // a closed door with a moment of black behind it
  door(z, s, to, here) {
    const E = Rifts.end(z, s); E.r = { k: 0, a: E }; const name = to === 'house' ? 'A door that is not on any map' : PLACES[to].name, col = to === 'house' ? [.9, .25, .2] : [.95, .75, .35];
    const lb = (x0, x1, y0, y1, z0, z1) => { const a = xfPt(E.M, [x0, y0, z0]), b = xfPt(E.M, [x1, y1, z1]); return { x0: min(a[0], b[0]), x1: max(a[0], b[0]), y0: a[1], y1: b[1], z0: min(a[2], b[2]), z1: max(a[2], b[2]), wall: 1 }; };
    const r = { x: E.p[0], z: E.p[2], p: E.p, reach: 2.2, any: 0, to, here, E, solids: [lb(-.65, .65, 0, 2.2, -.06, .02), lb(-.86, -.65, -.4, 2.42, -.15, .15), lb(.65, .86, -.4, 2.42, -.15, .15)],
      tip: () => `<kbd>E</kbd> ${name}`, use: () => this.through(r), draw: () => { Rifts.draw(E); GFX.put(NOCAST, BOX, xfMul(E.M, xf(0, 2.66, .05)), [.6, .05, .05], col, { e: 2.2 }); } };
    World.addRig(r, E.c); this.far.push(r); return r;
  },
  through(r) { if (this.busy) return; this.busy = 1; Snd.play('door', null, 1); Snd.play('groan', Player.p, .7); Game.fade(1, r.to === 'house' ? 'The House' : PLACES[r.to].name, ''); Game.later(.6, () => { this.busy = 0; this.go(r.to, this.house ? 'house' : r.here); }); },
  // where you come in: at the door from where you were, or at the start
  arrive(ks) {
    const P = Player, Z = World.zones; let E = null; const f = this.from;
    if (f === 'house') { const r = this.far.find(r => r.to === 'house' && r.E.z === Z[0]); E = r && r.E; }
    else if (f) { const i = ks.indexOf(f); E = i > 0 ? Rifts.ends.find(e => e.z === Z[0] && e.f.z === Z[i]) : null; if (!E) { const r = this.far.find(r => r.to === f); E = r && r.E; } }
    let p, yaw = rnd(6); if (E) { p = ground(V.add(E.p, E.Z, 1.5)); yaw = E.yaw + PI; } else { const s = Z[0].L.start || [1, 1], c = World.cellAt((Z[0].I + s[0]) * C + 12, (Z[0].J + s[1]) * C + 12) || Rifts.cells(Z[0])[0]; p = c.field ? ground(center(c)) : freeAt(c, 0); }
    P.reset(p[0], p[2], yaw); P.p[1] = p[1]; this.dress(); P.grace = 2; this.atP = p;
  },
  // people, supplies, and what somebody left
  fill(z, k) {
    const cs = shuffle(Rifts.cells(z).filter(c => !['void', 'row', 'mesa'].includes(c.type))), put = (q, c, n) => { const a = Game.free(c, 80); if (a) Game.putItem(q, [a[0], a[2] + .05, a[1]], GUNS[q] ? { ammo: GUNS[q].mag, res: GUNS[q].mag * 2 } : n ? { n } : {}); };
    let n = 0; const cap = z.L.field ? 5 : 3, lv = clamp(opts.diff, 0, 2);
    for (const c of cs) { const close = hypot(c.x + 12 - this.atP[0], c.z + 12 - this.atP[2]) < 32; if (n < cap && !close && rnd() < .5) { const q = c.field ? ground(center(c)) : freeAt(c, floor(rnd(c.tiers))); if (Game.band(q, crew(lv), 6)) n++; } if (rnd() < .45) put('med', c); if (rnd() < .35) put('nade', c); if (rnd() < .25) put('c4', c, 2); if (rnd() < .16) put(pick(['shotgun', 'smg', 'rifle', 'smartp']), c); }
    if (!this.save.found[k]) { const c = cs.reduce((a, b) => hypot(b.x - this.atP[0], b.z - this.atP[2]) > hypot(a.x - this.atP[0], a.z - this.atP[2]) ? b : a, cs[0]); if (c) this.keepsake(c.field ? ground(center(c)) : freeAt(c, 0), k, c); }
  },
  keepsake(p, k, c) {
    p = [...p]; const I = this, r = { x: p[0], z: p[2], p, reach: 1.7, any: 1, k, tip: () => `<kbd>E</kbd> Take ${PLACES[k].keep}`,
      use() { if (r.off) return; r.off = 1; I.save.found[k] = 1; I.store(); Snd.play('pickup', null, 1.2); Snd.play('dream', null, 1); Perks.gain(60); const n = I.count(); if (n >= 9) Game.msg('Everything is back where it belongs', 7, 'Nine keepsakes. The doors stay open; wander as long as you like.'); else Game.msg(PLACES[k].keep[0].toUpperCase() + PLACES[k].keep.slice(1), 3, `${n} of 9 keepsakes`); },
      draw() { if (r.off) return; const t = Game.time, y = p[1] + 1 + sin(t * 2) * .08; GFX.put(NOCAST, BALL, xf(p[0], y, p[2]), [.22, .22, .22], [1, .85, .5], { e: 3 }); GFX.put(SOLID, BOX, xf(p[0], p[1] + .4, p[2], t * .3), [.5, .8, .5], [.18, .16, .15], { m: MAT.CONC }); glow([p[0], y, p[2]], [1.4, 1.1, .6], 5); } };
    World.addRig(r, c || World.cellAt(p[0], p[2])); this.gifts.push(r);
  },
  // ---------- the House ----------
  toHouse(from) {
    this.house = 1; this.from = from; this.save.at = from || 'city'; this.store(); this.exitT = 0; Game.start('office'); Game.story = 0; this.dress(); Player.grace = 2;
    const c = World.cellAt(Player.p[0], Player.p[2]), s = c && Rifts.wall(c); if (s) this.door(null, s, from || 'city', 'house'); Game.msg('The House', 3.5, 'It is bigger inside. Doors out do not stay where they were.');
  },
  room(c) { // every new room of the House may hold a way out, or the page
    if (!this.house || !c || c.type === 'void') return; this.exitT = this.exitT || 0; const live = this.far.filter(r => World.rigs.includes(r)).length;
    if ((World.shifts >= 2 && rnd() < .28) || (!live && Game.real - this.exitT > 40)) { const s = Rifts.wall(c); if (s) { this.door(null, s, pick(Object.keys(PLACES).filter(k => k !== 'house')), 'house'); this.exitT = Game.real; } }
    if (!this.save.found.house && World.shifts >= 5 && rnd() < .3 && !this.gifts.some(g => World.rigs.includes(g))) this.keepsake(freeAt(c, 0), 'house', c);
  },
  // ---------- every frame ----------
  tick(dt) {
    if (!this.on || Game.mode !== 'play') return; if ((this.hudT = (this.hudT || 0) - dt) > 0) return; this.hudT = .5;
    const z = World.zone, i = World.zones && this.ks ? World.zones.indexOf(z) : -1, here = this.house ? 'The House' : PLACES[i >= 0 ? this.ks[i] : this.at].name; $('goal').textContent = `${here} · ${this.count()} of 9 keepsakes`;
    const g = this.gifts.find(g => !g.off && V.dist(g.p, Player.p) < 28); if (g && !this.told) { this.told = 1; Game.note('Somebody left something here'); }
  },
  died() { Game.msg('You wake somewhere else', 1e9, 'Press {ok} to go on'); },
  respawn() { if (Player.slots) this.keep(); this.save.kit && (this.save.kit.hp = 100); this.told = 0; this.go(this.house ? (this.from || 'city') : this.at, null); },
  page() { const s = this.load(), n = s ? Object.keys(s.found).length : 0; $('wsay').textContent = s ? `${n} of 9 keepsakes found. Last seen: ${PLACES[s.at === 'house' ? 'city' : s.at].name}.` : 'Nothing found yet.'; $('wgo').textContent = s ? 'Wander on' : 'Wander'; $('wnew').hidden = !s; $('wnew').textContent = 'Start over'; this.sure = 0; },
};
{
  const pop = Game.populate, menu = Game.toMenu;
  Game.populate = function (c) { const r = pop.apply(this, arguments); if (Wander.on && Wander.house) Wander.room(c); return r; };
  Game.toMenu = function () { if (Wander.on && Player.slots && !Player.dead) Wander.keep(), Wander.store(); Wander.on = 0; return menu.apply(this, arguments); };
  const b = id => document.getElementById(id);
  if (b('wgo')) { b('wgo').addEventListener('click', () => { Wander.fresh_ = 0; play('wander'); }); b('wnew').addEventListener('click', () => { if (!Wander.sure) { Wander.sure = 1; b('wnew').textContent = 'Sure? Everything found is lost. Press again'; return; } Wander.fresh_ = 1; play('wander'); }); }
}
