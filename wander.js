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
  on: 0, at: 'city', from: null, house: 0, save: null, far: [], gifts: [], lamps: [], fresh_: 0, calm: 0, co: 0, seed: 0, coNext: null,
  // ---------- keeping what you found (together, nothing is kept) ----------
  key() { return this.co ? 'deadangle-together' : 'deadangle-wander'; },
  load() { if (this.co) return null; try { return JSON.parse(localStorage.getItem('deadangle-wander')); } catch (e) { return null; } },
  store() { if (this.co) return; try { localStorage.setItem('deadangle-wander', JSON.stringify(this.save)); } catch (e) { } },
  fresh: () => ({ at: 'city', found: {}, kit: null, lit: {} }),
  count() { return Object.keys(this.save.found).length; },
  near: k => LINKS.filter(l => l.includes(k)).map(l => l[0] === k ? l[1] : l[0]),
  keep() { const P = Player; if (!this.save || !P.slots) return; this.save.kit = JSON.parse(JSON.stringify({ slots: P.slots.map(s => s && s.res === Infinity ? { ...s, res: 9999 } : s), cur: P.cur, nades: P.nades, c4: P.c4, kits: P.kits, gear: P.gear })); },
  dress() { const P = Player, K = this.save.kit || { slots: [{ k: 'pistol', ammo: 15, res: 9999 }, { k: 'rifle', ammo: 30, res: 120 }, { k: 'knife', ammo: 1, res: 0 }], cur: 1, nades: 3, c4: 2, kits: 2, gear: null }; Object.assign(P, JSON.parse(JSON.stringify(K))); for (const s of P.slots) if (s && s.k === 'pistol') s.res = Infinity; P.hp = maxHp(); P.wear = 'crew'; },
  // ---------- going somewhere ----------
  begin(fresh) { const n = this.coNext; this.coNext = null; this.co = n !== null ? 1 : 0; if (this.co) { this.seed = n; this.calm = 1; this.gone = 0; this.rival = null; this.net = null; this.sendT = 0; } else this.calm = $('wcalm') && $('wcalm').checked ? 1 : 0; this.save = (!fresh && this.load()) || this.fresh(); this.save.lit = this.save.lit || {}; this.on = 0; this.go(this.save.at === 'house' ? 'city' : this.save.at, null); this.on = 1; },
  go(k, from) {
    if (this.on && Player.slots) this.keep(); Story.hang(); Game.story = 0; this.from = from; this.far = []; this.gifts = []; this.lamps = []; this.told = 0;
    if (k === 'house') return this.toHouse(from);
    this.house = 0; this.at = k; this.save.at = k; this.store(); Snd.play('dream', null, .8);
    if (!this.co) return this.make(k); const R0 = Math.random; Math.random = Duel.rng(this.seed ^ [...k].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7)); try { this.make(k); } finally { Math.random = R0; }
  },
  make(k) {
    const ks = [k, ...this.near(k)], slots = [[0, 0], [6, 0], [0, 6], [6, 6]], Ls = ks.map(q => ({ ...PLACES[q].make(), place: q })), zones = Ls.map((L, i) => ({ I: slots[i][0], J: slots[i][1], n: L.n, L }));
    const L = { ...Ls[0], n: 12, zones, own: 'wander', title: PLACES[k].name, sub: `${this.count()} of 9 keepsakes found`, hold: 1.4 }; L.ready = () => this.ready(ks);
    if (!this.co) { Game.enter(L); Game.story = 0; return; }
    // together: both computers build the same place from the same numbers, all at once
    Game.reset(); Game.L = null; Game.story = 0; World.load(L); for (let n = 0; n < 400 && World.loadStep(1e9) < 1; n++); World.refreshNow(); L.ready(L); World.cell = null; World.follow(Player, 0, true); if (World.cell) Game.fog = [...World.cell.fog]; Game.fade(0); Game.msg(PLACES[k].name, 2.5, `${this.count()} of 9 keepsakes found`);
  },
  ready(ks) {
    const Z = World.zones, used = []; World.home0 = null; Rifts.told = {}; Rifts.near0 = 0; World.beyond = P => { const E = Rifts.facing(P); return E && { zone: E.f.z, cell: E.f.c }; }; this.ks = ks;
    const spot = z => this.spot(z, used), pair = (a, b) => { const s = spot(a), t = s && spot(b); if (t) Rifts.hang(Rifts.end(a, s), Rifts.end(b, t)); };
    for (let i = 0; i < Z.length; i++) for (let j = i + 1; j < Z.length; j++) if (LINKS.some(l => l.includes(ks[i]) && l.includes(ks[j]))) pair(Z[i], Z[j]); // doors you can see through, between places that are loaded
    for (const z of Z) for (let n = z.L.field ? 2 : 1; n > 0; n--) pair(z, z); // doors into the same place, somewhere else
    Z.forEach((z, i) => { for (const t of this.near(ks[i])) if (!ks.includes(t)) { const s = spot(z); if (s) this.door(z, s, t, ks[i]); } if (!this.co && (i === 0 || rnd() < .5)) { const s = spot(z); if (s) this.door(z, s, 'house', ks[i]); } }); // closed doors further away (the House changes by itself, so two players could not share it)
    Rifts.link(); this.arrive(ks); Z.forEach((z, i) => this.fill(z, ks[i])); if (this.co && !Net.host_) { const P = Player, s = dirOf(P.yaw + PI / 2), q = ground(V.add(P.p, s, 1.4)); if (!World.walk[World.ci(q[0], q[2], q[1] + .2)]) P.p = q; } Game.note(this.calm ? `${PLACES[ks[0]].name}. Light the three lamps in a place to find what was left there` : `${PLACES[ks[0]].name}. Doors lead everywhere: {use} opens them`);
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
  through(r, heard) { if (this.busy) return; this.busy = 1; if (this.co && !heard) Net.send({ t: 'wgo', to: r.to, here: this.house ? 'house' : r.here }); Snd.play('door', null, 1); Snd.play('groan', Player.p, .7); Game.fade(1, r.to === 'house' ? 'The House' : PLACES[r.to].name, ''); Game.later(.6, () => { this.busy = 0; this.go(r.to, this.house ? 'house' : r.here); }); },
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
    let n = 0; const cap = this.calm ? 0 : z.L.field ? 5 : 3, lv = clamp(opts.diff, 0, 2);
    for (const c of cs) { const close = hypot(c.x + 12 - this.atP[0], c.z + 12 - this.atP[2]) < 32; if (n < cap && !close && rnd() < .5) { const q = c.field ? ground(center(c)) : freeAt(c, floor(rnd(c.tiers))); if (Game.band(q, crew(lv), 6)) n++; } if (rnd() < .45) put('med', c); if (rnd() < .35) put('nade', c); if (rnd() < .25) put('c4', c, 2); if (rnd() < .16) put(pick(['shotgun', 'smg', 'rifle', 'smartp']), c); }
    if (!this.save.found[k]) { const c = cs.reduce((a, b) => hypot(b.x - this.atP[0], b.z - this.atP[2]) > hypot(a.x - this.atP[0], a.z - this.atP[2]) ? b : a, cs[0]); if (c) { const g = this.keepsake(c.field ? ground(center(c)) : freeAt(c, 0), k, c); if (this.calm) { g.hide = 1; this.lit(z, k, cs, g); } } }
    if (this.calm && z.L.field && z === World.zones[0]) { const c = World.cellAt(this.atP[0], this.atP[2]), s = c && Rifts.open(c); if (s) new Vehicle('buggy', ground(V.add(s.p, [0, 0, 0])), s.yaw); }
  },
  // the peaceful way: three lamps in every place; when all three burn, what was left there shows itself
  lit(z, k, cs, g) {
    const on = this.save.lit[k] = this.save.lit[k] || [], far = cs.filter(c => c.field || c.tiers).sort((a, b) => hypot(b.x - this.atP[0], b.z - this.atP[2]) - hypot(a.x - this.atP[0], a.z - this.atP[2])), pick3 = [far[0], far[floor(far.length / 3)], far[floor(far.length * 2 / 3)]].filter(Boolean);
    pick3.forEach((c, i) => { const p = c.field ? ground(center(c)) : freeAt(c, 0); if (!p) return; const r = Dream.beacon(V.add(p, [1.5, 0, 0]), { lit: () => this.light(k, i, g) }); r.k = k; r.i = i; if (on.includes(i)) { r.on = 1; r.off = 1; } this.lamps.push(r); });
    if (on.length >= 3) g.hide = 0;
  },
  light(k, i, g, heard) {
    const on = this.save.lit[k] = this.save.lit[k] || []; if (!on.includes(i)) on.push(i); this.store(); if (this.co && !heard) Net.send({ t: 'wl', k, i }); const r = this.lamps.find(r => r.k === k && r.i === i); if (r) { r.on = 1; r.off = 1; }
    g = g || this.gifts.find(q => q.k === k); if (on.length >= 3) { if (g) g.hide = 0; Game.msg('All three lamps are burning', 3, `Something has appeared in ${PLACES[k].name}`); } else Game.note(`${on.length} of 3 lamps burning in ${PLACES[k].name}`);
  },
  keepsake(p, k, c) {
    p = [...p]; const I = this, r = { x: p[0], z: p[2], p, reach: 1.7, any: 1, k, tip: () => r.hide ? '' : `<kbd>E</kbd> Take ${PLACES[k].keep}`,
      use(heard) { if (r.off || r.hide) return; r.off = 1; I.save.found[k] = 1; if (I.co && heard !== 1) Net.send({ t: 'wk', k }); I.store(); Snd.play('pickup', null, 1.2); Snd.play('dream', null, 1); Perks.gain(60); const n = I.count(); if (n >= 9) Game.msg('Everything is back where it belongs', 7, 'Nine keepsakes. The doors stay open; wander as long as you like.'); else Game.msg(PLACES[k].keep[0].toUpperCase() + PLACES[k].keep.slice(1), 3, `${n} of 9 keepsakes`); },
      draw() { if (r.off || r.hide) return; const t = Game.time, y = p[1] + 1 + sin(t * 2) * .08; GFX.put(NOCAST, BALL, xf(p[0], y, p[2]), [.22, .22, .22], [1, .85, .5], { e: 3 }); GFX.put(SOLID, BOX, xf(p[0], p[1] + .4, p[2], t * .3), [.5, .8, .5], [.18, .16, .15], { m: MAT.CONC }); glow([p[0], y, p[2]], [1.4, 1.1, .6], 5); } };
    World.addRig(r, c || World.cellAt(p[0], p[2])); this.gifts.push(r); return r;
  },
  // ---------- the House ----------
  toHouse(from) {
    this.house = 1; this.from = from; this.save.at = from || 'city'; this.store(); this.exitT = 0; Game.start('office'); Game.story = 0; Game.fade(0); this.dress(); Player.grace = 2;
    const c = World.cellAt(Player.p[0], Player.p[2]), s = c && Rifts.wall(c); if (s) this.door(null, s, from || 'city', 'house'); Game.msg('The House', 3.5, 'It is bigger inside. Doors out do not stay where they were.');
  },
  room(c) { // every new room of the House may hold a way out, or the page
    if (!this.house || !c || c.type === 'void') return; this.exitT = this.exitT || 0; const live = this.far.filter(r => World.rigs.includes(r)).length;
    if ((World.shifts >= 2 && rnd() < .28) || (!live && Game.real - this.exitT > 40)) { const s = Rifts.wall(c); if (s) { this.door(null, s, pick(Object.keys(PLACES).filter(k => k !== 'house')), 'house'); this.exitT = Game.real; } }
    if (!this.save.found.house && World.shifts >= 5 && rnd() < .3 && !this.gifts.some(g => World.rigs.includes(g))) this.keepsake(freeAt(c, 0), 'house', c);
  },
  // ---------- every frame ----------
  tick(dt) {
    if (!this.on) return; paintMarks(Game.mode === 'play' && !Player.dead ? this.marks() : []); if (Game.mode !== 'play') return; if (this.co) this.share(dt); if ((this.hudT = (this.hudT || 0) - dt) > 0) return; this.hudT = .5;
    const z = World.zone, i = World.zones && this.ks ? World.zones.indexOf(z) : -1, here = this.house ? 'The House' : PLACES[i >= 0 ? this.ks[i] : this.at].name; const lk = this.calm && !this.house && i >= 0 ? (this.save.lit[this.ks[i]] || []).length : -1; $('goal').textContent = `${here} · ${this.count()} of 9 keepsakes${lk >= 0 && lk < 3 && !this.save.found[this.ks[i]] ? ` · ${lk} of 3 lamps lit` : ''}${this.co ? (!Net.on ? ' · alone' : this.net && this.net.at && this.net.at !== (this.house ? 'house' : this.at) ? ` · your friend is in ${this.net.at === 'house' ? 'the House' : PLACES[this.net.at].name}` : ' · together') : ''}`;
    const g = this.gifts.find(g => !g.off && !g.hide && V.dist(g.p, Player.p) < 28); if (g && !this.told) { this.told = 1; Game.note('Somebody left something here'); }
  },
  // ---------- markers: your friend, and in the peaceful way what is left to do ----------
  marks() {
    const P = Player, out = [], Z = World.zones, zi = Z && this.ks ? Z.indexOf(World.zone) : -1, live = r => World.rigs.includes(r), d = r => V.dist(r.p, P.p);
    if (this.co && this.rival && !this.rival.dead) out.push({ ...Rifts.route({ p: V.add(this.rival.p, [0, 2.2, 0]), n: 'Your friend' }), cls: 'friend' });
    if (!this.calm) return out;
    const g = this.gifts.find(g => !g.off && !g.hide && live(g)); if (g) out.push(Rifts.route({ p: V.add(g.p, [0, 1.8, 0]), n: PLACES[g.k].keep[0].toUpperCase() + PLACES[g.k].keep.slice(1) }));
    if (this.house) { for (const r of this.far.filter(live).sort((a, b) => d(a) - d(b)).slice(0, 2)) out.push({ p: V.add(r.p, [0, 2.75, 0]), n: 'A way out' }); return out; }
    const here = zi >= 0 ? this.ks[zi] : this.at, dark = this.lamps.filter(r => !r.on && live(r)), mine = dark.filter(r => r.k === here).sort((a, b) => d(a) - d(b));
    for (const r of mine.slice(0, 3)) out.push(Rifts.route({ p: V.add(r.p, [0, 2.6, 0]), n: 'A dark lamp' }));
    if (!mine.length && !g) { // nothing left here: the ways to places that still hold something
      const ways = [...Rifts.ends.filter(E => E.z === World.zone && E.f.z !== E.z && E.f.z.L.place && !this.save.found[E.f.z.L.place]).map(E => ({ p: E.p, to: E.f.z.L.place })), ...this.far.filter(r => live(r) && r.E.z === World.zone && r.to !== 'house' && !this.save.found[r.to]).map(r => ({ p: r.p, to: r.to }))];
      for (const w of ways.sort((a, b) => d(a) - d(b)).slice(0, 2)) out.push({ p: V.add(w.p, [0, 2.75, 0]), n: `To ${PLACES[w.to].name}` });
      if (!ways.length && dark.length) out.push(Rifts.route({ p: V.add(dark.sort((a, b) => d(a) - d(b))[0].p, [0, 2.6, 0]), n: 'A dark lamp' }));
    }
    return out;
  },
  // ---------- together ----------
  share(dt) {
    const P = Player; if (!Net.on) { if (!this.gone) { this.gone = 1; Game.msg('The other player is gone', 4, 'You can go on alone'); } return; }
    if ((this.sendT -= dt) <= 0) { this.sendT = .045; const g = P.slots && P.slots[P.cur]; Net.send({ t: 's', p: P.p.map(v => +v.toFixed(2)), v: P.v.map(v => +v.toFixed(2)), yaw: +P.yaw.toFixed(3), pitch: +P.pitch.toFixed(3), c: P.crouched ? 1 : 0, g: g && g.k, dead: P.dead ? 1 : 0, at: this.house ? 'house' : this.at }, 1); }
  },
  got(d) {
    if (d.t === 's') { this.net = { ...d, at: performance.now() }; const here = d.at === this.at && !this.house; if (this.rival && (this.rival.dead || !Game.squads.includes(this.rival.S) || !here)) { const S = this.rival.S; Game.squads.splice(Game.squads.indexOf(S) >>> 0, Game.squads.includes(S) ? 1 : 0); this.rival = null; Game._actors = null; } if (here && !this.rival) { this.rival = new Rival(d.p); this.rival.look = 'suit1'; } if (this.rival) this.rival.net = this.net; return 1; }
    if (d.t === 'wgo') { if (d.to !== this.at) { Game.note('The other player went through a door. You follow'); this.through({ to: d.to, here: d.here }, 1); } return 1; }
    if (d.t === 'wl') { this.light(d.k, d.i, null, 1); return 1; }
    if (d.w !== undefined && d.w !== (this.house ? 'house' : this.at)) return 1; // what happens in another place stays there
    if (d.t === 'wr') { const r = Rifts.list[d.i]; if (r) { r.netT = Game.real + 5; if (r.want !== d.on) Rifts.swing(r, d.on); } return 1; }
    if (d.t === 'wh') { const r = World.rigs.find(r => r.solids && r.solids[0] && r.solids[0].hatch && V.dist(r.p, d.p) < .1); if (r && r.open !== d.open) r.use(); return 1; }
    this.echo = 1; try { this.again(d.s, () => {
      if (d.t === 'wx') Game.boomAt(d.p, d.k, d.pow);
      else if (d.t === 'wb') { const h = World.ray(V.add(d.at, d.n, .25), V.mul(d.n, -1), .6, { glass: 1 }); if (h && h.s.pn) World.hitBlock(h.s, d.at, d.n, d.dmg, d.dir); }
      else if (d.t === 'wc') World.hitCeil(d.at, d.dmg);
      else if (d.t === 'wp') { let q = null, b = .6; for (const o of World.props) if (o.k === d.k && !o.gone) { const l = hypot(o.x - d.x, o.z - d.z); if (l < b) { b = l; q = o; } } if (q) World.hurtProp(q, d.dmg, d.dir, d.f); }
    }); } finally { this.echo = 0; } return 1;
    if (d.t === 'wk') { const g = this.gifts.find(q => q.k === d.k); if (g && !g.off) { g.hide = 0; g.use(1); } else { this.save.found[d.k] = 1; Game.note(`The other player found ${PLACES[d.k].keep}`); } return 1; }
    return 0;
  },
  // doors opened, walls broken: the same on both computers
  used(r) {
    const R = Rifts.list.find(q => q.a.rig === r || q.b.rig === r), at = this.house ? 'house' : this.at; if (R) Net.send({ t: 'wr', i: Rifts.list.indexOf(R), on: R.want, w: at });
    else if (r.solids && r.solids[0] && r.solids[0].hatch) Net.send({ t: 'wh', p: r.p, open: r.open, w: at });
  },
  again(s, f) { const R0 = Math.random; Math.random = Duel.rng(s || 1); try { return f(); } finally { Math.random = R0; } }, // the same dice on both sides
  tell(d, f) { if (!this.co || !this.on || this.echo || this.deep) return f(); const s = (Math.random() * 2 ** 31) | 0; d.s = s; d.w = this.house ? 'house' : this.at; Net.send(d); this.deep = 1; try { return this.again(s, f); } finally { this.deep = 0; } },
  died() { Game.msg('You wake somewhere else', 1e9, 'Press {ok} to go on'); },
  respawn() { if (Player.slots) this.keep(); this.save.kit && (this.save.kit.hp = 100); this.told = 0; this.go(this.house ? (this.from || 'city') : this.at, null); },
  page() { this.co = 0; const s = this.load(), n = s ? Object.keys(s.found).length : 0; $('wsay').textContent = s ? `${n} of 9 keepsakes found. Last seen: ${PLACES[s.at === 'house' ? 'city' : s.at].name}.` : 'Nothing found yet.'; $('wgo').textContent = s ? 'Wander on' : 'Wander'; $('wnew').hidden = !s; $('wnew').textContent = 'Start over'; this.sure = 0; },
};
{
  const pop = Game.populate, menu = Game.toMenu, boom = Game.boomAt, hb = World.hitBlock, hc = World.hitCeil, hp = World.hurtProp;
  const blow = Game.blowCharge; Game.blowCharge = function (c) { const was = Wander.mine; Wander.mine = c && c.own === 'player'; try { return blow.apply(this, arguments); } finally { Wander.mine = was; } };
  Game.boomAt = function (p, k, pow, by) { if (by !== 'player' && !(by === undefined && Wander.mine)) return boom.apply(this, arguments); const a = arguments; return Wander.tell({ t: 'wx', p: [...p], k, pow }, () => boom.apply(this, a)); };
  World.hitBlock = function (s, at, n, dmg, dir) { const a = arguments; return Wander.tell({ t: 'wb', at: [...at], n: [...n], dmg, dir: [...dir] }, () => hb.apply(World, a)); };
  World.hitCeil = function (at, dmg) { const a = arguments; return Wander.tell({ t: 'wc', at: [...at], dmg }, () => hc.apply(World, a)); };
  World.hurtProp = function (q, dmg, dir, f) { const a = arguments; return q && !q.gone ? Wander.tell({ t: 'wp', k: q.k, x: q.x, z: q.z, dmg, dir: dir && [...dir], f }, () => hp.apply(World, a)) : hp.apply(World, a); };
  Game.populate = function (c) { if (Wander.on && Wander.calm && Wander.house) { Wander.room(c); return; } const r = pop.apply(this, arguments); if (Wander.on && Wander.house) Wander.room(c); return r; };
  Game.toMenu = function () { if (Wander.on && Player.slots && !Player.dead) Wander.keep(), Wander.store(); Wander.on = 0; paintMarks([]); if (Wander.co) { Wander.co = 0; Net.close(); } return menu.apply(this, arguments); };
  const b = id => document.getElementById(id);
  if (b('wgo')) { b('wgo').addEventListener('click', () => { Wander.fresh_ = 0; play('wander'); }); b('wnew').addEventListener('click', () => { if (!Wander.sure) { Wander.sure = 1; b('wnew').textContent = 'Sure? Everything found is lost. Press again'; return; } Wander.fresh_ = 1; play('wander'); }); }
}
