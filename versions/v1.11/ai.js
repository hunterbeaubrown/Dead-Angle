'use strict';
/* ai.js — soldiers.
   Two layers, like F.E.A.R.:
     Squad    shares what its members have seen, hands out roles (pin, flank, flush, block, fall back, search).
     Soldier  turns a role into a goal and *plans* for it (GOAP): a search over actions with
              preconditions and effects, so behaviour is assembled rather than scripted.
   Nobody cheats: soldiers act on the squad's last known position, never on the player's real one. */

// ---------- world-state bits the planner reasons about ----------
const F = { LOADED: 1, COVER: 2, SIGHT: 4, POS: 8, HIT: 16, SAFE: 32, BLOCK: 64, LOOK: 128, FLUSH: 256, NEAR: 512 };
const GOALS = { pin: F.HIT, flank: F.HIT | F.POS, flush: F.FLUSH, block: F.BLOCK, fallback: F.SAFE, search: F.LOOK, patrol: F.LOOK };

const d2 = (a, b) => hypot(a[0] - b[0], a[2] - b[2]);
const bearing = (from, x, z) => atan2(x - from[0], z - from[2]);

const LINES = {
  contact: ['Contact!', 'There! Open fire!', 'I see him!', 'Target spotted!'], flank: ['Flanking!', 'Moving to flank!', "I'm going around!", 'Take the side!'],
  cover: ['Covering fire!', 'Suppressing!', 'Keep his head down!'], need: ['Cover me!', 'I need covering fire!'], flip: ['Making cover!', 'Table, get behind it!', 'Getting behind something!'],
  block: ['Blocking the way!', 'Slow him down!', 'Cut him off!'], reload: ['Reloading!', 'Changing mags!'], grenade: ['Grenade out!', 'Flush him out!', 'Fire in the hole!'],
  dodge: ['Grenade! Move!', 'Get clear!'], lost: ['Where is he?', 'I lost him!', 'No visual!'], search: ['Spread out. Find him.', 'Check the rooms.', 'Search the area.'], clear: ['Clear.', 'Nothing here.', 'Area clear.'],
  down: ['Man down!', "He's down!", 'We lost one!'], alone: ["I'm the last one! Falling back!", 'I need backup!'], hit: ["I'm hit!", 'Taking fire!'], heard: ['What was that?', 'You hear that?', 'Check it out.'],
  flanked: ["He's flanking us!", "He's behind us!"], behind: ["He's behind the table!", "He's using the table for cover!"], crouch: ["He's in cover!", "He's pinned!"], slow: ['Too fast! He is too fast!', 'What the hell is he?'], window: ['Going through the window!'], breach: ['He blew the wall!', 'Hole in the wall! Use it!', 'He is tearing the place down!'],
};

// ---------- actions ----------
const ACTIONS = {
  reloadInCover: { pre: F.COVER, add: F.LOADED, cost: () => 1, ...reloadAct() },
  reloadInOpen: { pre: 0, add: F.LOADED, cost: () => 6, ...reloadAct() },
  takeCover: {
    pre: 0, add: F.COVER, del: F.POS, cost: () => 3,
    start(e) { return e.goCover(e.S.findSpot(e, {})); }, run: (e, dt) => e.runToCover(dt),
  },
  flipTable: { // make cover where there is none
    pre: 0, add: F.COVER, del: F.POS, ok: e => e.S.time > e.S.flipAt && !!(e.table = e.S.findTable(e)), cost: e => e.table.cost < 4 ? 1.6 : 2.8,
    start(e) {
      const t = e.table; if (!t || t.p.state || !e.goTo(t.x, t.z, 0, t.p.y)) return false;
      t.p.claim = e; e.S.flipAt = e.S.time + 3; e.s = { t: 0 }; return true;
    },
    run(e, dt) {
      const { p, dir } = e.table; if (p.state && !e.s.pushed) return false;
      if (!e.s.at) { if (e.follow(dt, 4.6)) { e.s.at = 1; e.pushT = 0; } return; }
      e.face(atan2(-dir[0], -dir[1]), dt, 14); e.s.t += dt; e.crouchTo = .45;
      if (!e.s.pushed && e.s.t > .22) { e.s.pushed = 1; if (!World.shove(p, dir)) return false; Fx.shove(p); e.S.say(e, 'flip'); }
      if (e.s.t > .75) {
        const b = p.box, x = (b.x0 + b.x1) / 2 - dir[0] * .5, z = (b.z0 + b.z1) / 2 - dir[1] * .5;
        e.cover = { hide: [x, z, p.y], fire: [x, z, p.y], type: 'low', prop: p }; e.goTo(x, z, 1, p.y); e.S.visAt = 0; return true;
      }
    },
  },
  goFlank: {
    pre: F.LOADED, add: F.POS | F.COVER, cost: () => 2,
    start(e) { const ok = e.goCover(e.S.findSpot(e, { flank: 1 })); if (ok) { e.s.wait = 1.6; e.S.needFire = e.S.time + 4; e.S.say(e, rnd() < .5 ? 'need' : 'flank'); } return ok; },
    run(e, dt) { // fire and movement: hold until somebody is shooting
      if (e.s.wait > 0 && e.S.alive.length > 1 && e.S.time - e.S.lastBurst > .5 && !e.exposed()) { e.s.wait -= dt; e.crouchTo = 1; e.stop(dt); return; }
      if (e.s.wait > 0) { e.s.wait = 0; e.S.say(e, 'flank'); }
      return e.runToCover(dt, true);
    },
  },
  fireFromCover: {
    pre: F.COVER | F.LOADED, add: F.HIT, cost: () => 1,
    start(e) { e.s = { ph: 'hide', t: e.S.needFire > e.S.time ? .15 : rnd(.2, .9), n: floor(rnd(2, 5)) }; return !!e.cover; },
    run(e, dt) {
      const s = e.s, S = e.S, c = e.cover; s.t -= dt; e.aimAtTarget(dt);
      if (s.ph === 'hide') {
        e.crouchTo = c.type === 'low' ? 1 : .35; e.slide(c.hide, dt); e.gunTo = .75;
        if (s.t > 0) return;
        if (e.ammo < e.G.mag * .16) return true;
        if (e.supp > .75 && rnd() < .6) { if (c.type === 'low' && S.token(e)) { s.ph = 'blind'; s.t = .9; e.burst = 5; return; } s.t = .5; return; }
        if (!S.token(e)) { s.t = .25; return; }
        s.ph = 'peek'; s.t = .32;
      } else if (s.ph === 'peek') {
        e.crouchTo = c.type === 'low' ? .12 : .2; e.slide(c.fire, dt); e.gunTo = 1;
        if (s.t < 0) { s.ph = 'fire'; s.t = 1.7; e.burst = floor(rnd(3, 8)); }
      } else if (s.ph === 'fire') {
        e.slide(c.fire, dt); const fresh = S.time - S.lk.t < 5;
        if (e.sees || fresh) { e.shoot(dt, !e.sees); if (!e.sees) S.say(e, 'cover'); }
        if (e.burst <= 0 || s.t < 0 || e.ammo <= 0 || e.supp > 1.1) { S.release(e); s.ph = 'hide'; s.t = rnd(.5, 1.5) + e.supp * .6; if (--s.n <= 0 || (!e.sees && !fresh)) return true; }
      } else { // blind: only the weapon goes over the top
        e.crouchTo = .95; e.blindTo = 1; if (s.t < .55) e.shoot(dt, true, .13); if (s.t < 0 || e.burst <= 0) { e.blindTo = 0; S.release(e); s.ph = 'hide'; s.t = rnd(.6, 1.2); if (--s.n <= 0) return true; }
      }
    }, stop(e) { e.S.release(e); e.blindTo = 0; },
  },
  fireInOpen: {
    pre: F.LOADED | F.SIGHT, add: F.HIT, cost: e => e.sees && d2(e.p, e.S.lk.p) < 5 ? .6 : 7,
    start(e) { e.s = { t: rnd(1, 1.8), side: rnd() < .5 ? -1 : 1, lost: 0 }; e.burst = floor(rnd(4, 9)); return true; },
    run(e, dt) {
      const s = e.s; s.t -= dt; e.aimAtTarget(dt); e.gunTo = 1; e.crouchTo = .25; e.strafe(s.side, dt);
      if (!e.sees) { s.lost += dt; if (s.lost > .6) return true; } else if (e.burst > 0 && e.S.token(e)) e.shoot(dt);
      if (s.t < 0 || e.ammo <= 0) return true;
    }, stop(e) { e.S.release(e); },
  },
  getSight: { pre: 0, add: F.SIGHT, del: F.COVER, cost: () => 4, start(e) { e.s = { t: 6 }; return e.goWhere((i, c) => World.vis[i] & 1 ? c : null, null, { x: e.S.lk.p ? e.S.lk.p[0] : 0, z: e.S.lk.p ? e.S.lk.p[2] : 0, r: e.S.lk.p ? 47 : 1e9, first: 1 }); }, run(e, dt) { e.s.t -= dt; e.gunTo = .8; return e.sees || e.follow(dt, 3.6) || e.s.t < 0; } },
  melee: {
    pre: F.NEAR, add: F.HIT, cost: () => .3, start(e) { e.s = { t: 0 }; return true; },
    run(e, dt) { e.s.t += dt; e.face(bearing(e.p, ...e.flat(Player.p)) + PI, dt, 16); e.meleeT = e.s.t / .62; e.walkTo(e.s.t < .32 ? Player.p : e.p, dt, 3); if (!e.s.hit && e.s.t > .32) { e.s.hit = 1; if (V.dist(e.p, Player.p) < 1.9 && Melee.strike(e, 22) === 'parry') return; } if (e.s.t > .62) { e.meleeT = 0; return true; } },
    stop(e) { e.meleeT = 0; },
  },
  throwGrenade: {
    pre: 0, add: F.FLUSH, ok: e => e.nades > 0 && !!(e.arc = e.S.grenadeArc(e)), cost: () => 1,
    start(e) { e.s = { t: 0 }; e.S.say(e, 'grenade', true); return true; },
    run(e, dt) { e.s.t += dt; e.stop(dt); e.crouchTo = .1; e.aimAtTarget(dt); e.throwT = e.s.t / .9; if (!e.s.done && e.s.t > .55) { e.s.done = 1; e.nades--; e.S.nadeAt = e.S.time + 11; Game.grenade(V.add(e.p, [0, 1.65, 0]), e.arc); } if (e.s.t > .9) { e.throwT = 0; return true; } },
    stop(e) { e.throwT = 0; },
  },
  toppleBlock: { // throw something heavy across the route to us
    pre: 0, add: F.BLOCK, ok: e => !!(e.blk = e.S.findBlock(e)), cost: () => 1,
    start(e) { if (!e.goTo(e.blk.x, e.blk.z, 0, e.blk.p.y)) return false; e.blk.p.claim = e; e.s = { t: 0 }; return true; },
    run(e, dt) {
      const { p, dir } = e.blk; if (p.state && !e.s.pushed) return false;
      if (!e.s.at) { if (e.follow(dt, 4.8)) e.s.at = 1; return; }
      e.s.t += dt; e.stop(dt); e.face(bearing(e.p, p.x, p.z) + PI, dt, 14); e.pushT = e.s.t / .7;
      if (!e.s.pushed && e.s.t > .25) { e.s.pushed = 1; if (!World.shove(p, dir)) return false; Fx.shove(p); e.S.say(e, 'block', true); }
      if (e.s.t > .7) { e.pushT = 0; return true; }
    }, stop(e) { e.pushT = 0; },
  },
  fallBack: { pre: 0, add: F.SAFE | F.COVER, cost: () => 3, start(e) { return e.goCover(e.S.findSpot(e, { away: 1 })); }, run: (e, dt) => e.runToCover(dt, true) },
  fallBackAndBlock: { pre: F.BLOCK, add: F.SAFE | F.COVER, cost: () => .5, start(e) { return e.goCover(e.S.findSpot(e, { away: 1 })); }, run: (e, dt) => e.runToCover(dt, true) },
  sweep: {
    pre: 0, add: F.LOOK, cost: () => 1,
    start(e) { const t = e.S.searchTarget(e); if (!t || !e.goTo(t[0], t[1], 0, t[2])) return false; e.s = { t: 0, look: rnd(.7, 1.8), pat: !e.S.contact, yaw: e.yaw }; return true; },
    run(e, dt) {
      const s = e.s; e.gunTo = s.pat ? .25 : .85; e.crouchTo = s.pat ? 0 : .22; s.t += dt; if (s.t > 14) return true;
      if (!s.at) { if (e.follow(dt, s.pat ? 1.5 : 2.5)) { s.at = 1; s.yaw = e.yaw; } return; }
      s.look -= dt; e.stop(dt); e.face(s.yaw + 1.1 * sin(s.look * 3.2), dt, 5); if (s.look < 0) { if (!s.pat && rnd() < .4) e.S.say(e, 'clear'); return true; }
    },
  },
};
function reloadAct() {
  return {
    ok: e => e.ammo < e.G.mag, start(e) { e.s = { t: 0 }; if (rnd() < .5) e.S.say(e, 'reload'); Snd.play('reload', e.p); return true; },
    run(e, dt) { e.s.t += dt; e.crouchTo = 1; if (e.cover) e.slide(e.cover.hide, dt); else e.stop(dt); e.gunTo = .6; e.reloadT = e.s.t / 1.7; if (e.s.t > 1.7) { e.ammo = e.G.mag; e.reloadT = 0; return true; } },
    stop(e) { e.reloadT = 0; },
  };
}
for (const k in ACTIONS) ACTIONS[k].name = k;
const ACT_LIST = Object.values(ACTIONS);

// Cheapest action sequence from `state` to a state containing every bit of `goal`
function makePlan(e, state, goal) {
  const acts = ACT_LIST.filter(a => !(e.cool[a.name] > e.S.time) && (!a.ok || a.ok(e))).map(a => ({ a, c: a.cost(e) }));
  const open = [{ s: state, g: 0, p: [] }], best = new Map([[state, 0]]); let guard = 0;
  while (open.length && guard++ < 300) {
    let k = 0; for (let i = 1; i < open.length; i++) if (open[i].g < open[k].g) k = i;
    const n = open.splice(k, 1)[0]; if ((n.s & goal) === goal) return n.p; if (n.p.length > 4) continue;
    for (const { a, c } of acts) {
      if ((n.s & a.pre) !== a.pre) continue; const s = (n.s & ~(a.del || 0)) | a.add, g = n.g + c;
      if (s === n.s || best.get(s) <= g) continue; best.set(s, g); open.push({ s, g, p: [...n.p, a] });
    }
  } return null;
}

// ---------- squad ----------
class Squad {
  constructor(spawns, guns) {
    this.time = 100; this.contact = false; this.lk = { p: [0, 0, 0], v: [0, 0], t: -99 }; this.alive = []; this.said = {}; this.tokens = new Set();
    this.flipAt = 0; this.nadeAt = 112; this.blockAt = 104; this.lastBurst = 0; this.needFire = 0; this.visAt = 0; this.roleAt = 0; this.sayAt = 0; this.still = 0; this.anchor = [0, 0, 0]; this.swaps = 0;
    this.prob = new Float32Array(World.P2 * NL); this.probT = 0; this.vis = new Uint8Array(World.NA);
    spawns.forEach(([x, z, y], i) => { const e = guns && FOES[guns[i]] ? new FOES[guns[i]](this, x, z, i) : new Soldier(this, x, z, i, guns && guns[i]); e.p[1] = World.cy(World.ci(x, z, y || 0)); e.pose(0); this.alive.push(e); }); this.hot = []; this.fillProb(13);
  }
  eye() { return [this.lk.p[0], this.lk.p[1] + 1.5, this.lk.p[2]]; }
  say(e, k, force) {
    if (e.dead || (!force && (this.time < this.sayAt || this.said[k] > this.time))) return;
    this.said[k] = this.time + (k === 'cover' || k === 'reload' ? 7 : 4); this.sayAt = this.time + 1.3; Game.say(e, pick(LINES[k]));
  }
  // Only a few soldiers may shoot at once, which keeps fights readable and gives fire-and-movement its rhythm
  token(e) { if (this.tokens.has(e)) return true; if (this.tokens.size >= (this.alive.length > 3 ? (this.wary ? 4 : 3) : 2)) return false; this.tokens.add(e); return true; }
  release(e) { this.tokens.delete(e); }

  spot(e, p, v) { // a soldier has eyes on the player
    const first = !this.contact, gap = this.time - this.lk.t;
    this.lk.p = [...p]; this.lk.v = [v[0], v[2]]; this.lk.t = this.time;
    if (first) { this.wary = 1; for (const s of Game.squads) if (s !== this && !s.contact && s.alive.some(a => V.dist(a.p, p) < 38)) { s.alert = true; s.wary = 1; s.stirAt = s.time; s.seedProb(p); s.roleAt = 0; } } // he radios the ones nearby
    if (first || gap > 5) { this.contact = true; this.roleAt = 0; this.visAt = 0; this.say(e, 'contact', true); Game.onContact(); this.alive.forEach(a => a.drop()); }
  }
  hear(p, r, loud) { // a noise gives a rough position, not sight
    if (up('quiet')) r *= .6;
    const room = World.cellAt(p[0], p[2]), e = this.alive.filter(a => V.dist(a.p, p) < r * (World.cellAt(a.p[0], a.p[2]) === room ? 1 : .55)).sort((a, b) => V.dist(a.p, p) - V.dist(b.p, p))[0]; if (!e) return;
    if (this.contact && this.time - this.lk.t < 3) return;
    const j = loud ? .8 : 1.6, q = [p[0] + rnd(-j, j), p[1], p[2] + rnd(-j, j)];
    if (!this.contact && !this.alert && !loud && this.beats && this.time > (this.susAt || 0) && Beat.hear(this, q)) { this.susAt = this.time + 7; return; } // a soft sound: one of them goes to look
    this.stirAt = this.time;
    this.seedProb(q); if (loud && this.contact) { this.lk.p = q; this.lk.v = [0, 0]; this.lk.t = this.time - 2.5; this.visAt = 0; }
    if (this.time > (this.heardAt || 0)) { this.heardAt = this.time + 3; this.say(e, 'heard'); this.alert = true; this.alive.forEach(a => { if (a.role === 'search' || a.role === 'patrol') a.drop(); }); }
  }
  seedProb(p) { const P = this.prob, k = World.pi(p[0], p[2], min(p[1], World.cy(World.ci(p[0], p[2], p[1])) + .5)); for (const q of this.hot) P[q] = 0; P[k] = 1; this.hot = [k]; }

  update(dt) {
    this.time += dt; const S = this; World.vis = S.vis; if (S.win !== World.ox + World.oz * 7) { S.win = World.ox + World.oz * 7; S.visAt = 0; S.visKey = ""; } S.alive = S.alive.filter(e => !e.dead); if (!S.alive.length) return;
    const since = S.time - S.lk.t, fighting = S.contact && since < 5;
    if (fighting) {
      if (d2(S.lk.p, S.anchor) > 2.2) { S.anchor = [...S.lk.p]; S.still = 0; } else S.still += dt;
      if (S.time > S.visAt) { S.visAt = S.time + .55; const c = S.lk.p.join() + World.ver; if (c !== S.visKey && World.askVis(S)) S.visKey = c; }
    }
    if (!fighting) Hush.look(S, dt);
    if (S.beats && !fighting && (S.alert || S.contact) && S.time - max(S.lk.t, S.stirAt || 0) > 45) { S.alert = false; S.contact = false; S.wary = 1; S.say(S.alive[0], 'calm', true); for (const e of S.alive) if (e.beat) Object.assign(e.beat, { sus: null, back: 1, go: 0, wait: 0 }); S.roleAt = 0; } // they give up looking, and go back, warier
    if (since > 1 || !S.contact) S.trackProb(dt, since);
    if (S.time > S.roleAt || S.mode !== (fighting ? 'fight' : 'search')) S.assign(fighting);
    for (const e of S.alive) e.update(dt);
  }

  // Occupancy map: "where could he be by now?" spreads like gas, and is wiped wherever somebody looks.
  // Only the squares that hold something are kept in mind (hot), because the whole map would take far too long.
  trackProb(dt, since) {
    this.probT -= dt; if (this.probT > 0) return; const far = !this.contact && !this.alert && !this.alive.some(e => d2(e.p, Player.p) < 80); this.probT = (far ? 1.2 : .25) + rnd(.05); const rate = this.contact ? .5 : .12;
    if (this.contact && since < 1.5) this.seedProb(this.lk.p); const P = this.prob, L = P.length, n = Squad.pad && Squad.pad.length === L ? Squad.pad : (Squad.pad = new Float32Array(L)), hot = [], add = (k, v) => { if (!n[k]) hot.push(k); n[k] += v; };
    for (const k of this.hot) { const w = P[k]; P[k] = 0; if (w < 2e-4) continue; const nb = World.links(k); if (!nb.length) continue; add(k, w * (1 - rate)); for (const q of nb) add(q, w * rate / nb.length); }
    let sum = 0; const keep = [], eyes = this.alive.map(e => e.eye());
    for (const k of hot) {
      let v = n[k]; n[k] = 0; if (v < 2e-4) continue; const x = World.px(k), z = World.pz(k), y = World.py(k);
      for (let i = 0; i < this.alive.length; i++) { const e = this.alive[i], r = hypot(x - e.p[0], z - e.p[2]); if (r < 14 && (r < 1.5 || abs(angDiff(atan2(-(x - e.p[0]), -(z - e.p[2])), e.yaw)) < .95) && World.los(eyes[i], [x, y + 1, z])) { v *= .08; break; } }
      sum += v; P[k] = v; keep.push(k);
    }
    this.hot = keep; if (sum > 1e-3) for (const k of keep) P[k] /= sum; else this.fillProb(15);
  }
  fillProb(r) { const p = this.alive[0].p, P = this.prob; for (const k of this.hot) P[k] = 0; this.hot = []; for (let l = 0; l < NL; l++) for (let z = floor(p[2] - r); z <= p[2] + r; z++) for (let x = floor(p[0] - r); x <= p[0] + r; x++) { if (hypot(x + .5 - p[0], z + .5 - p[2]) >= r || x < World.ox || z < World.oz || x >= World.ox + World.SPAN || z >= World.oz + World.SPAN) continue; const k = l * World.P2 + World.pi(x + .5, z + .5) % World.P2; if (World.walk[World.pnode(k)] !== 2) { P[k] = rnd(.3, 1) / 400; this.hot.push(k); } } }
  searchTarget(e) {
    let b = null, bs = -1; const { prob } = this;
    for (const k of this.hot) {
      if (prob[k] <= 0) continue; const x = World.px(k), z = World.pz(k), d = hypot(x - e.p[0], z - e.p[2]); if (d < 1.5 || d > 34) continue; let s = prob[k] / (d + 5) * rnd(.7, 1.3);
      for (const a of this.alive) if (a !== e && a.goal2) { const q = hypot(x - a.goal2[0], z - a.goal2[1]); if (q < 6) s *= q / 8 + .1; }
      if (s > bs) { bs = s; b = [x, z, World.py(k)]; }
    } e.goal2 = b; return b;
  }
  assign(fighting) {
    const S = this, n = S.alive.length, was = S.mode; S.mode = fighting ? 'fight' : 'search'; S.roleAt = S.time + (S.wary ? rnd(3.5, 6) : rnd(6, 9));
    const set = (e, r) => { if (e.role !== r) { e.role = r; e.side = 0; if (!e.act || !['flipTable', 'toppleBlock', 'throwGrenade', 'melee'].includes(e.act.name)) e.drop(); } };
    if (!fighting) { if (was === 'fight') { S.say(S.alive[0], 'lost', true); S.said.search = 0; } else if (S.contact && rnd() < .5) S.say(pick(S.alive), 'search'); S.tokens.clear(); for (const e of S.alive) set(e, S.contact || S.alert ? 'search' : 'patrol'); return; }
    if (n === 1) { const e = S.alive[0]; if (!e.fellBack) { e.fellBack = 1; S.say(e, 'alone', true); set(e, 'fallback'); } else set(e, rnd() < .35 ? 'flank' : 'pin'); return; }
    // leapfrog: whoever was pinning last time moves next time
    const order = [...S.alive].sort((a, b) => (b.role === 'flank') - (a.role === 'flank') || (b.sees - a.sees) || d2(a.p, S.lk.p) - d2(b.p, S.lk.p)), pins = floor(n / (S.wary && n > 2 ? 3 : 2));
    order.forEach((e, i) => { set(e, i < pins ? 'pin' : 'flank'); if (i >= pins) e.side = (i - pins) % 2 ? -S.lastSide || 1 : 0; });
    // when he is reloading, healing or hurt, the nearest flanker closes in
    if (S.wary && n > 1 && (Player.reloadT > 0 || Player.kitT > 0 || Player.hp < 40)) { const r = order.filter(e => e.role === 'flank').sort((a, b) => d2(a.p, S.lk.p) - d2(b.p, S.lk.p))[0]; if (r && !(r.rush > S.time)) { r.rush = S.time + 5; r.drop(); S.say(r, 'flank'); } }
    if (S.still > (S.wary ? 3.5 : 6) && S.time > S.nadeAt) { const g = order.find(e => e.nades > 0 && S.grenadeArc(e)); if (g) { S.nadeAt = S.time + (S.wary ? 4.5 : 6); set(g, 'flush'); } }
    if (S.time > S.blockAt) { const b = order.find(e => e.role !== 'flush' && S.findBlock(e)); if (b) { S.blockAt = S.time + 12; set(b, 'block'); } else S.blockAt = S.time + 3; }
    if (S.still > 3) S.say(order[0], Player.behindFlip ? 'behind' : 'crouch');
  }

  // ---------- tactical queries, all computed live from geometry ----------
  // Cover = a cell the player can't hit while we crouch or sit back, next to somewhere we can shoot from.
  coverAt(i) {
    const { vis, walk, NX } = World, x = World.cx(i), z = World.cz(i), v = vis[i], y = World.cy(i);
    if (v === 1) { const o = [x, y + .7, z], d = V.sub(this.eye(), o), l = V.len(d), h = World.ray(o, V.mul(d, 1 / l), 1.5, { any: 1 }); return h ? { hide: [x, z, y], fire: [x, z, y], type: 'low', prop: h.s.prop } : null; }
    if (v === 0) for (const k of [1, -1, NX, -NX]) if (vis[i + k] & 1 && !walk[i + k]) return { hide: [x, z, y], fire: [World.cx(i + k), World.cz(i + k), y], type: 'corner' };
    return null;
  }
  findSpot(e, o) {
    const S = this, lk = S.lk.p, others = S.alive.filter(a => a !== e), claims = others.filter(a => a.cover).map(a => a.cover.hide);
    const pins = others.filter(a => a.role !== 'flank'), ref = pins.length ? bearing(lk, pins.reduce((s, a) => s + a.p[0], 0) / pins.length, pins.reduce((s, a) => s + a.p[2], 0) / pins.length) : bearing(lk, e.p[0], e.p[2]);
    const { vis } = World, close = i => hypot(World.cx(i) - lk[0], World.cz(i) - lk[2], World.tiers ? (World.cy(i) - lk[1]) * 1.3 : 0);
    // Moving through the player's sight is expensive, so flank routes bend through other rooms by themselves
    const pen = i => (vis[i] & 1 ? (o.flank || o.away ? 1.6 : .35) : 0) + (close(i) < 3.5 ? 2.5 : 0);
    const r = World.flood(e.p, pen, (i, c) => {
      const d = close(i), rush = o.flank && e.rush > S.time; if (d < (rush ? 2 : o.flank ? 3 : 4) || d > 19) return null;
      const x = World.cx(i), z = World.cz(i); let s = c;
      if (o.flank) { const a = angDiff(bearing(lk, x, z), ref); if (abs(a) < 1.05 || (e.side && Math.sign(a) !== e.side)) return null; s += -3.5 * min(abs(a), 2.3) + abs(d - (rush ? 3.2 : 6.5)) * (rush ? 1.2 : .6); }
      else if (o.away) { if (d < 9) return null; s = c * .5 - d * .5; } else s += abs(d - 8.5) * .35;
      for (const q of claims) if (hypot(q[0] - x, q[1] - z) < 1.3) return null;
      const cv = S.coverAt(i); if (!cv) { if (!o.flank || !(vis[i] & 1)) return null; s += 6; } else if (cv.type === 'corner') s += .8;
      return s;
    }, 48, { x: lk[0], z: lk[2], r: 19 });
    if (!r) return null; const x = World.cx(r.i), z = World.cz(r.i);
    if (o.flank) S.lastSide = Math.sign(angDiff(bearing(lk, x, z), ref)) || 1;
    return { path: r.path, cover: S.coverAt(r.i) || { hide: [x, z, World.cy(r.i)], fire: [x, z, World.cy(r.i)], type: 'low', open: 1 } };
  }
  findTable(e) {
    const lk = this.lk.p; let best = null;
    for (const p of World.props) {
      if (p.act !== 'flip' || p.state || p.h < .7 || abs(p.y - e.p[1]) > .6 || abs(p.y - lk[1]) > 1.6 || (p.claim && p.claim !== e && !p.claim.dead)) continue;
      const de = hypot(p.x - e.p[0], p.z - e.p[2]), dl = hypot(p.x - lk[0], p.z - lk[2]); if (de > 8 || dl < 3.5 || dl > 16) continue;
      const dir = World.shoveDir(p, lk[0], lk[2]); if (!dir) continue;
      if ((dir[0] * (lk[0] - p.x) + dir[1] * (lk[2] - p.z)) / dl < .62) continue; // must face him squarely
      const r = (dir[0] ? p.w : p.d) / 2 + .42, x = p.x - dir[0] * r, z = p.z - dir[1] * r; if (World.walk[World.ci(x, z, p.y)]) continue;
      if (!World.los([p.x, p.y + 1.3, p.z], this.eye())) continue;
      if (this.alive.some(a => a !== e && a.cover && hypot(a.cover.hide[0] - x, a.cover.hide[1] - z) < 1.4)) continue;
      if (!best || de < best.cost) best = { p, dir, x, z, cost: de };
    } return best;
  }
  findBlock(e) {
    const lk = this.lk.p; if (d2(e.p, lk) < 5) return null;
    const cand = World.props.filter(p => p.act === 'topple' && !p.state && abs(p.y - e.p[1]) < .6 && !(p.claim && p.claim !== e && !p.claim.dead) && hypot(p.x - e.p[0], p.z - e.p[2]) < 7 && hypot(p.x - lk[0], p.z - lk[2]) > 3.5); if (!cand.length) return null;
    const goal = World.nearestFree(e.p[0], e.p[2], e.p[1]), r = World.flood(lk, null, i => i === goal ? 0 : null, 40, { x: e.p[0], z: e.p[2], r: .8, first: 1 }); if (!r) return null;
    const pts = []; let q = [lk[0], lk[2]]; for (const w of r.path) { const n = Math.ceil(hypot(w.x - q[0], w.z - q[1]) / .3); for (let i = 0; i < n; i++) pts.push([lerp(q[0], w.x, i / n), lerp(q[1], w.z, i / n)]); q = [w.x, w.z]; }
    let best = null;
    for (const p of cand) for (const dir of World.ways(p)) {
      const b = World.finalBox(p, dir);
      if (!pts.some(([x, z]) => x > b.x0 - .1 && x < b.x1 + .1 && z > b.z0 - .1 && z < b.z1 + .1)) continue;
      if (this.alive.some(a => a.p[0] > b.x0 - .3 && a.p[0] < b.x1 + .3 && a.p[2] > b.z0 - .3 && a.p[2] < b.z1 + .3)) continue;
      const s = World.flood(e.p, null, (i, c) => { const x = World.cx(i), z = World.cz(i); if (x > b.x0 - .2 && x < b.x1 + .2 && z > b.z0 - .2 && z < b.z1 + .2) return null; return hypot(max(p.box.x0 - x, 0, x - p.box.x1), max(p.box.z0 - z, 0, z - p.box.z1)) < .65 ? c : null; }, 12);
      if (s && (!best || s.cost < best.cost)) best = { p, dir, x: World.cx(s.i), z: World.cz(s.i), cost: s.cost };
    } return best;
  }
  grenadeArc(e) { // ballistic lob to the last known position, checked against geometry
    const o = V.add(e.p, [0, 1.65, 0]), t = [this.lk.p[0] + rnd(-.5, .5), this.lk.p[1] + .15, this.lk.p[2] + rnd(-.5, .5)], d = d2(o, t); if (d < 6 || d > 17 || t[1] > o[1] + 4) return null;
    for (const T of [.8, .95]) {
      const v = [(t[0] - o[0]) / T, (t[1] - o[1]) / T + 6 * T, (t[2] - o[2]) / T]; let a = o, ok = true;
      for (let i = 1; i <= 8 && ok; i++) { const s = T * i / 9, b = [o[0] + v[0] * s, o[1] + v[1] * s - 6 * s * s, o[2] + v[2] * s]; ok = b[1] < World.ceil(b[0], b[2]) - .1 && World.los(a, b); a = b; }
      if (ok && !this.alive.some(q => d2(q.p, t) < 4.5)) return v;
    } return null;
  }
}

// ---------- soldier ----------
const BONES = [['pe', 'ne'], ['ne', 'he'], ['ne', 'sL'], ['ne', 'sR'], ['sL', 'sR'], ['pe', 'iL'], ['pe', 'iR'], ['iL', 'iR'], ['sL', 'iL'], ['sR', 'iR'], ['sL', 'iR'], ['sR', 'iL'], ['he', 'sL'], ['he', 'sR'], ['sL', 'eL'], ['eL', 'hL'], ['sR', 'eR'], ['eR', 'hR'], ['iL', 'kL'], ['kL', 'fL'], ['iR', 'kR'], ['kR', 'fR']];
const FREE_BONES = [['he', 'pe', .62], ['kL', 'kR', .16], ['fL', 'fR', .18], ['hL', 'pe', .22], ['hR', 'pe', .22], ['kL', 'ne', .4], ['kR', 'ne', .4], ['fL', 'iL', .4], ['fR', 'iR', .4]]; // minimum distances stop limbs folding up
/* Walking and running. A foot that stands does not slide: it stays where it landed while the body travels over it, rolls from heel to toe,
   and only then swings forward. ph goes round once per pair of steps; the left foot lands at 0, the right one at half a turn. */
const Gait = {
  len: v => lerp(1.16, 2.35, smooth((v - 1) / 3.4)), run: v => smooth((v - 2) / 1.7), rate(v) { return v * 2 * PI / this.len(v); }, down: v => lerp(.62, .36, smooth((v - 2) / 1.7)),
  foot(ph, v) { // -> how far in front of the body, how high the ankle, which way the toes tip
    const D = this.down(v), S = min(.80, this.len(v) * D), k = this.run(v), u = mod(ph / (2 * PI), 1), up = lerp(.085, .13, k); if (u < D) { const s = u / D, h = smooth((s - .58) / .42); return [S * (.5 - s), up * h, s < .16 ? lerp(.34, .10, k) * (1 - s / .16) : -.80 * h]; }
    const w = (u - D) / (1 - D), e = smooth(w); return [S * (e - .5) + sin(PI * w) * .05, up * (1 - smooth(w * 1.15)) + sin(PI * w ** .72) * lerp(.055, .27, k), lerp(-.80 - .35 * k * sin(PI * min(1, w * 1.6)), lerp(.34, .10, k), smooth(w * 1.25))];
  },
};
function ik(a, b, l1, l2, pole) { // -> [mid joint, reachable end]
  let d = V.sub(b, a), l = V.len(d); const m = (l1 + l2) * .999; if (l > m) { b = V.add(a, d, m / l); d = V.mul(d, m / l); l = m; } l = max(l, .05);
  const u = V.mul(d, 1 / l), x = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = sqrt(max(0, l1 * l1 - x * x)); let p = V.sub(pole, V.mul(u, V.dot(pole, u))); p = V.norm(p);
  return [V.add(V.add(a, u, x), p, h), b];
}

class Soldier {
  constructor(S, x, z, i, gun = "rifle") {
    Object.assign(this, { S, id: i, p: [x, 0, z], v: [0, 0, 0], yaw: rnd(6), aimYaw: 0, pitch: 0, hp: gun === "shotgun" ? 130 : 100, gunK: gun, G: GUNS[gun], ammo: GUNS[gun].mag, nades: rnd() < .55 ? 1 + floor(rnd(1.6)) : 0, role: 'patrol', side: 0, plan: [], act: null, s: {}, cool: {}, path: null, cover: null, sees: 0, aware: 0, senseT: rnd(.1), supp: 0, crouch: 0, crouchTo: 0, gun: .2, gunTo: .2, blind: 0, blindTo: 0, ph: rnd(6), burst: 0, shotT: 0, kick: 0, flinch: [0, 0], thinkT: 0, heat: .05, meleeT: 0, throwT: 0, pushT: 0, reloadT: 0, speed: 0, J: {} });
    this.col = [[.15, .16, .17], [.17, .17, .14], [.13, .15, .18], [.18, .16, .14]][i % 4]; if (gun === "shotgun") this.col = [.10, .10, .11]; if (gun === "smg") this.col = [.20, .18, .13]; this.pose(0);
  }
  flat(p) { return [p[0], p[2]]; }
  eye() { return this.J.he || [this.p[0], 1.6, this.p[2]]; }
  exposed() { return !!(World.vis[World.ci(this.p[0], this.p[2], this.p[1])] & 1); }
  drop() { if (this.act && this.act.stop) this.act.stop(this); this.act = null; this.plan = []; this.thinkT = 0; }

  // ----- senses -----
  sense(dt) {
    this.senseT -= dt; if (this.senseT > 0) return; const step = .1; this.senseT = step;
    const S = this.S, P = Player, e = this.eye(), t = P.eye(), d = V.sub(t, e), dist = V.len(d); this.sees = 0; if (P.dead) return;
    const off = abs(angDiff(atan2(-d[0], -d[2]), this.yaw)), fov = S.contact ? 1.75 : S.wary || S.alert ? 1.25 : 1.0;
    const visible = dist < (P.cl > .5 ? (S.contact ? 3.4 : 2.2) : World.level && World.level.field ? (P.veh ? 75 : 46) : 34) && (off < fov || dist < 1.4) && (World.los(e, t) || World.los(e, [P.p[0], P.p[1] + P.h * .55, P.p[2]]));
    if (visible) { // darkness, distance, crouching and stillness all buy the player time
      const light = clamp(World.lightAt(P.p[0], P.p[2], P.p[1]) * 1.6 + (P.flash ? .5 : 0), .25, 1), k = light * clamp(1.5 - dist / 24, .2, 1) * (P.crouched ? .6 : 1) * (S.contact ? 9 : S.alert ? 2.6 : 1.15) * (S.wary ? 1.7 : 1) * (off > .6 && !S.contact ? .5 : 1);
      this.aware = min(1, this.aware + k * step); if (this.aware >= 1) { this.sees = 1; S.spot(this, P.p, P.v); }
    } else this.aware = max(S.contact ? .35 : 0, this.aware - step * .4);
  }

  // ----- thinking -----
  state() {
    const S = this.S; let s = 0; if (this.ammo > this.G.mag * .16) s |= F.LOADED; if (this.sees) s |= F.SIGHT; if (this.coverOK()) s |= F.COVER;
    if (this.sees && V.dist(this.p, Player.p) < 1.9) s |= F.NEAR;
    if (this.cover && this.cover.flank && s & F.COVER) s |= F.POS; return s;
  }
  coverOK() { const c = this.cover; if (!c || hypot(c.hide[0] - this.p[0], c.hide[1] - this.p[2]) > .9) return false; if (c.open) return true; const v = World.vis[World.ci(...c.hide)]; return c.type === 'low' ? !(v & 2) || (c.prop && c.prop.state === 1) : v === 0; }
  think(dt) {
    this.thinkT -= dt; const S = this.S;
    // reflexes come before plans
    const g = Game.threat(this);
    if (g && !this.fleeing && !this.vault) { this.drop(); this.fleeing = 1; this.fleeT = S.time + 3; if (g.own !== this) S.say(this, g.n ? 'charge' : 'dodge', true); if (!this.goWhere((i, c) => hypot(World.cx(i) - g.p[0], World.cz(i) - g.p[2]) > 5.5 ? c : null)) this.fleeing = 0; }
    if (this.fleeing) { this.crouchTo = 0; this.gunTo = .2; if (this.follow(dt, 5.4) || S.time > this.fleeT) this.fleeing = 0; return; }
    if (Beat.run(this, dt)) return; // nobody has disturbed him yet: he keeps to his post or his route
    if (this.sees && V.dist(this.p, Player.p) < 1.7 && (!this.act || this.act.name !== 'melee') && !Player.dead) { this.drop(); this.plan = [ACTIONS.melee]; }
    if (this.act && this.act.name === 'fireFromCover' && !this.coverOK()) { if (S.time - S.lk.t < 1) S.say(this, 'flanked'); this.cover = null; this.drop(); }
    // caught in the open at close range while walking somewhere: deal with it
    if (this.sees && this.act && ['takeCover', 'sweep', 'getSight', 'goFlank'].includes(this.act.name) && V.dist(this.p, Player.p) < 4.5 && !(this.cool.fireInOpen > S.time)) { this.drop(); this.plan = this.ammo > this.G.mag * .16 ? [ACTIONS.fireInOpen] : [ACTIONS.reloadInOpen]; }
    if (!this.act) {
      if (!this.plan.length) {
        if (this.thinkT > 0) { this.idle(dt); return; }
        this.thinkT = .25; const goal = GOALS[this.role]; let st = this.state(); if (this.act === null && this.lastRole === this.role) st &= ~F.POS;
        let p = makePlan(this, st, goal);
        if (!p && this.role !== 'search' && this.role !== 'patrol') { if (this.role === 'flush' || this.role === 'block' || this.role === 'fallback') this.role = 'pin'; p = makePlan(this, st, F.HIT); }
        if (!p) { this.idle(dt); return; } this.plan = p; this.planNames = p.map(a => a.name); this.lastRole = this.role;
      }
      const a = this.plan.shift(); this.act = null; if (!a) return;
      if ((this.state() & a.pre & ~F.POS) !== (a.pre & ~F.POS)) { this.plan = []; return; } // the world moved on: plan again
      this.s = {}; if (a.start(this) === false) { this.cool[a.name] = S.time + rnd(1.5, 3); this.plan = []; return; } this.act = a;
    }
    const a = this.act, r = a.run(this, dt); if (!this.act) return;
    if (r !== undefined) {
      if (a.stop) a.stop(this); this.act = null;
      if (r === false) { this.plan = []; this.cool[a.name] = S.time + 2; }
      else if (!this.plan.length) { if (a.name === 'throwGrenade' || a.name === 'toppleBlock') this.role = 'pin'; if (this.role === 'fallback') this.role = 'pin'; }
    }
  }
  idle(dt) { this.stop(dt); this.crouchTo = this.S.contact ? .8 : 0; this.gunTo = this.S.contact ? .8 : .2; if (this.S.contact) this.aimAtTarget(dt); }

  // ----- movement -----
  goWhere(score, pen, aim) { const r = World.flood(this.p, pen, score, 70, aim); if (!r) return false; this.path = r.path; this.dest = r.i; return true; }
  goTo(x, z, direct, y = this.p[1]) { if (direct) { this.path = [{ x, z, y }]; this.dest = World.ci(x, z, y); return true; } const t = World.nearestFree(x, z, y); if (!this.goWhere(i => i === t ? 0 : null, null, { x: World.cx(t), z: World.cz(t), r: 0, first: 1 })) return false; if (hypot(World.cx(t) - x, World.cz(t) - z) < .4 && this.path.length) { const l = this.path[this.path.length - 1]; if (!l.vault) { l.x = x; l.z = z; } } return true; }
  goCover(f) { if (!f) return false; this.path = f.path; this.cover = f.cover; this.cover.flank = this.role === 'flank'; this.dest = World.ci(...f.cover.hide); this.s = { t: 0 }; return true; }
  runToCover(dt, quiet) {
    const s = this.s; s.t += dt; if (s.t > 9) return false; const hot = this.exposed();
    this.crouchTo = hot ? .1 : .3; this.gunTo = .45;
    if (!quiet && this.sees && this.S.token(this)) { this.gunTo = 1; this.aimAtTarget(dt, true); if (this.burst <= 0 && rnd() < dt * 2) this.burst = 4; if (this.burst > 0) this.shoot(dt, false, .07); if (this.follow(dt, 3.4, true)) return true; return; }
    return this.follow(dt, hot ? 5.2 : 4.4) ? true : undefined;
  }
  follow(dt, speed, strafing) { // returns true on arrival
    if (this.vault) return false; const q = this.path; if (!q || !q.length) { this.stop(dt); return true; }
    const w = q[0]; if (w.gate) { const E = w.gate, r = Rifts.loc(E, this.p); if (!E.r.want) { this.path = null; return true; } if (r[2] < .12) { Rifts.hop(E, this); w.gate = null; return false; } const t = V.sub(xfPt(E.M, [0, 0, r[2] > .5 && abs(r[0]) > .25 ? .5 : -.3]), this.p), k = hypot(t[0], t[2]) || 1; this.accel(t[0] / k * speed, t[2] / k * speed, dt); this.face(atan2(-t[0], -t[2]), dt, 10); this.aimYaw = this.yaw; w.n = (w.n || 0) + dt; if (w.n > 3) { this.path = null; return true; } return false; }
    const dx = w.x - this.p[0], dz = w.z - this.p[2], l = hypot(dx, dz);
    if (w.vault && !this.vault) { if (l > 3.2) { q.shift(); return false; } this.startVault(w); q.shift(); return false; }
    if (l < (q.length > 1 ? .22 : .1)) { if (w.drop && this.p[1] > w.y + 1) return false; q.shift(); return !q.length; }
    if (World.ver !== this.pver) { this.pver = World.ver; if (!World.pathOK(this.p[0], this.p[2], w, this.p[1])) { const t = World.nearestFree(World.cx(this.dest), World.cz(this.dest), World.cy(this.dest)); if (!this.goWhere(i => i === t ? 0 : null, null, { x: World.cx(t), z: World.cz(t), r: 0, first: 1 })) { this.path = null; return true; } return false; } }
    const sp = min(speed, l * 7 + .4); this.accel(dx / l * sp, dz / l * sp, dt); if (!strafing) { this.face(atan2(-dx, -dz), dt, 10); this.aimYaw = this.yaw; this.pitch = damp(this.pitch, 0, 8, dt); }
    this.stuck = this.speed < speed * .12 ? (this.stuck || 0) + dt : 0; if (this.stuck > 1.2) { this.stuck = 0; this.path = null; return true; }
    return false;
  }
  startVault(w) {
    const mx = (this.p[0] + w.x) / 2, mz = (this.p[2] + w.z) / 2, y = this.p[1]; let h = .8;
    for (const s of World.near(mx, mz, 1.3)) if (max(s.x0 - mx, mx - s.x1) < .6 && max(s.z0 - mz, mz - s.z1) < .6 && s.y1 > y + .2 && s.y0 < y + 2) { if (s.glass) { Game.smash(s, [w.x - this.p[0], 0, w.z - this.p[2]]); this.S.say(this, 'window'); } else if (s.y1 <= y + 1.1) h = max(h, s.y1 - y); }
    this.vault = { t: 0, T: .5 + hypot(w.x - this.p[0], w.z - this.p[2]) * .12, a: [...this.p], b: [w.x, w.y || 0, w.z], h }; this.yaw = atan2(this.p[0] - w.x, this.p[2] - w.z);
  }
  accel(x, z, dt) { this.v[0] = damp(this.v[0], x, 11, dt); this.v[2] = damp(this.v[2], z, 11, dt); this.moving = 1; }
  stop(dt) { this.accel(0, 0, dt); }
  walkTo(p, dt, sp) { const dx = p[0] - this.p[0], dz = p[2] - this.p[2], l = hypot(dx, dz); l > .9 ? this.accel(dx / l * sp, dz / l * sp, dt) : this.stop(dt); }
  slide(c, dt) { const dx = c[0] - this.p[0], dz = c[1] - this.p[2], l = hypot(dx, dz); l > .04 ? this.accel(dx / l * min(2.4, l * 8), dz / l * min(2.4, l * 8), dt) : this.stop(dt); }
  strafe(side, dt) { const r = [cos(this.yaw) * side, -sin(this.yaw) * side], x = this.p[0] + r[0] * .6, z = this.p[2] + r[1] * .6, k = World.ci(x, z, this.p[1]); if (World.walk[k] || abs(World.cy(k) - this.p[1]) > .7) { this.s.side = -side; this.stop(dt); } else this.accel(r[0] * 1.5, r[1] * 1.5, dt); }
  face(yaw, dt, k = 9) { this.yaw += clamp(angDiff(yaw, this.yaw) * (1 - exp(-k * dt)), -9 * dt, 9 * dt); }
  aimAtTarget(dt, upper) {
    const g = this.J.ne || this.p, t = this.sees ? Player.at(Player.h * .72) : V.add(this.S.lk.p, [0, 1.05, 0]), d = V.sub(t, g);
    const y = atan2(-d[0], -d[2]); this.aimYaw += clamp(angDiff(y, this.aimYaw), -5 * dt, 5 * dt); this.pitch = damp(this.pitch, atan2(d[1], hypot(d[0], d[2])), 10, dt); this.face(upper ? y : this.aimYaw, dt, 12);
  }
  shoot(dt, blind, extra = 0) {
    this.shotT -= dt; if (this.shotT > 0 || this.burst <= 0 || this.ammo <= 0) return; if (Player.dead) return;
    const o = this.muzzle(), t = this.sees && !extra ? Player.at(Player.h * rnd(.5, .85)) : V.add(this.S.lk.p, [rnd(-.3, .3), rnd(.7, 1.3), rnd(-.3, .3)]), d = V.norm(V.sub(t, o));
    if (abs(angDiff(atan2(-d[0], -d[2]), this.aimYaw)) > .3) return;
    for (const a of this.S.alive) if (a !== this) { const q = V.sub(a.J.ne, o), k = V.dot(q, d); if (k > 0 && k < V.dist(o, t) && V.len(V.sub(q, V.mul(d, k))) < .55) { this.burst = 0; return; } } // a friend is in the way
    this.shotT = this.G.ecd; this.burst--; this.ammo--; this.kick = 1; this.heat = min(.05, this.heat);
    const sp = (.016 + this.heat) * [1.5, 1, .72][opts.diff] + (this.G.espread || 0) + extra + (blind ? .03 : 0) + hypot(Player.v[0], Player.v[2]) * .0045 + (this.speed > 1 ? .025 : 0) + this.supp * .02; this.heat = max(0, this.heat - .006);
    for (let i = 0; i < (this.G.pellets ? 7 : 1); i++) Game.fire(this, o, V.norm(V.add(d, [rnd(-sp, sp), rnd(-sp, sp) * .7, rnd(-sp, sp)])), 75, this.G.edmg, null, i); this.S.lastBurst = this.S.time;
  }
  muzzle() { return V.add(this.gunP, this.gunD, .62); }

  // ----- damage -----
  hitTest(o, d, maxT) {
    const J = this.J; let best = null; const s = (c, r, part) => { const q = V.sub(c, o), k = V.dot(q, d); if (k < 0 || k > maxT + r) return; const m2 = V.dot(q, q) - k * k; if (m2 < r * r) { const t = k - sqrt(r * r - m2); if (t < maxT && (!best || t < best.t)) best = { t, part }; } };
    s(V.add(J.he, [0, .03, 0]), .155, 'head'); for (const k of [.1, .45, .8]) s(V.mix(J.pe, J.ne, k), .22, 'body'); for (const L of 'LR') { s(V.mix(J['i' + L], J['k' + L], .5), .13, 'leg'); s(J['k' + L], .11, 'leg'); s(V.mix(J['k' + L], J['f' + L], .6), .1, 'leg'); s(J['e' + L], .09, 'arm'); } return best;
  }
  hurt(dmg, dir, part, force = 2.5) {
    if (this.dead) return; this.hp -= dmg; this.supp = min(1.6, this.supp + .5); this.flinch = [rnd(-.5, .5), part === 'head' ? -.6 : -.35]; this.aware = 1; this.S.alert = true;
    if (this.hp <= 0) return this.die(dir, part, force);
    if (rnd() < .5) this.S.say(this, 'hit'); if (!this.S.contact || this.S.time - this.S.lk.t > 3) { this.S.seedProb(Player.p); this.yaw = atan2(dir[0], dir[2]); }
    if (this.act && ['goFlank', 'sweep', 'takeCover'].includes(this.act.name) && rnd() < .35 && !this.vault) { this.S.release(this); this.drop(); }
  }
  die(dir, part, force) {
    this.drop(); this.dead = 1; this.S.release(this); this.deadT = 0; const J = this.J; this.R = {};
    for (const k in J) { const up = part === 'head' ? (k === 'he' || k === 'ne' ? 1.6 : .6) : part === 'leg' ? (k[0] === 'f' || k[0] === 'k' ? 2 : .4) : 1; const v = V.add(V.add(this.v, dir, force * up * rnd(.7, 1.2)), [rnd(-.4, .4), rnd(.2, .9) * min(force / 2.5, 2.5), rnd(-.4, .4)]); this.R[k] = { p: J[k], v }; }
    this.len = BONES.map(([a, b]) => V.dist(J[a], J[b]));
    Game.drop(this); if (!this.noGun) World.loose.push({ kind: 'gun', item: { k: this.gunK, ammo: max(4, this.ammo), res: this.G.mag }, x: this.gunP[0], y: this.gunP[1], z: this.gunP[2], v: [dir[0] * 1.5, 1.5, dir[2] * 1.5], r: [this.yaw, 0, rnd(-1, 1)], w: [rnd(-4, 4), rnd(-3, 3), rnd(-6, 6)], draw: M => gunModel(this.gunK, M, SOLID) });
    const left = this.S.alive.filter(a => !a.dead); this.S.roleAt = 0; if (left.length && !this.quiet) setTimeout(() => !left[0].dead && this.S.say(left[0], 'down', true), 500); Game.onKill(this);
  }
  ragdoll(dt) {
    this.deadT += dt; if (this.deadT > 7 || dt <= 0) return; const R = this.R, sub = dt > .012 ? 2 : 1, h = dt / sub, hard = World.near(R.pe.p[0], R.pe.p[2], 1.4), fl = World.floor(R.pe.p[0], R.pe.p[2]);
    for (let q = 0; q < sub; q++) {
      const old = {}; for (const k in R) { const a = R[k]; a.c = 0; old[k] = [...a.p]; a.v[1] -= 13 * h; a.p = V.add(a.p, a.v, h); }
      for (let it = 0; it < 7; it++) {
        const fix = (a, b, l, minOnly) => { const A = R[a], B = R[b], d = V.sub(B.p, A.p), n = V.len(d) || 1e-4; if (minOnly && n > l) return; const c = V.mul(d, (n - l) / n * .5); A.p = V.add(A.p, c); B.p = V.sub(B.p, c); };
        BONES.forEach(([a, b], i) => fix(a, b, this.len[i])); for (const [a, b, l] of FREE_BONES) fix(a, b, l, 1);
        for (const k in R) {
          const p = R[k].p, r = k === 'he' ? .12 : k === 'pe' || k === 'ne' ? .13 : .07; if (p[1] < fl + r) p[1] = fl + r;
          if (it % 3 === 0) for (const s of hard) { if (s.glass || s.gone || p[0] < s.x0 - r || p[0] > s.x1 + r || p[2] < s.z0 - r || p[2] > s.z1 + r || p[1] > s.y1 + r || p[1] < s.y0 - r) continue; const c = [[0, s.x0 - r - p[0]], [0, s.x1 + r - p[0]], [2, s.z0 - r - p[2]], [2, s.z1 + r - p[2]], [1, s.y1 + r - p[1]]].sort((a, b) => abs(a[1]) - abs(b[1]))[0]; p[c[0]] += c[1]; if (c[0] === 1) R[k].c = 1; }
        }
      }
      for (const k in R) { const a = R[k], ground = a.c || a.p[1] < fl + .16; a.v = V.mul(V.sub(a.p, old[k]), 1 / h); const m = V.len(a.v); if (m > 12) a.v = V.mul(a.v, 12 / m); a.v = V.mul(a.v, exp(-(ground ? 7 : .5) * h)); }
    }
    for (const k in R) this.J[k] = R[k].p; this.p = [R.pe.p[0], max(0, R.pe.p[1] - .13), R.pe.p[2]];
  }

  update(dt) {
    this.moving = 0; this.supp = max(0, this.supp - dt * .45); this.kick = max(0, this.kick - dt * 12); this.flinch = this.flinch.map(f => damp(f, 0, 6, dt)); this.heat = min(.05, this.heat + dt * .02);
    this.sense(dt);
    if (this.vault) {
      const q = this.vault; q.t += dt / q.T; const k = min(q.t, 1), e = smooth(k); this.p = [lerp(q.a[0], q.b[0], e), lerp(q.a[1], q.b[1], e) + (q.h - .15) * sin(PI * clamp(k * 1.05)) ** .7, lerp(q.a[2], q.b[2], e)]; this.crouchTo = .55; this.gunTo = .1;
      if (q.t >= 1) { this.p = [...q.b]; this.vault = null; this.v = V.mul(V.norm(V.sub(q.b, q.a)), 3); Snd.play('step', this.p, .8); }
    } else {
      this.blockT -= dt; if (this.stun > 0) this.reel(dt); else this.think(dt); if (!this.moving) this.stop(dt);
      for (const a of this.S.alive) if (a !== this) { const dx = this.p[0] - a.p[0], dz = this.p[2] - a.p[2], l = hypot(dx, dz); if (l < .75 && l > .01 && abs(a.p[1] - this.p[1]) < 1.2) { this.v[0] += dx / l * (.75 - l) * 22 * dt; this.v[2] += dz / l * (.75 - l) * 22 * dt; } }
      { const dx = this.p[0] - Player.p[0], dz = this.p[2] - Player.p[2], l = hypot(dx, dz); if (l < .7 && l > .01 && abs(Player.p[1] - this.p[1]) < 1.2) { this.v[0] += dx / l * 14 * dt; this.v[2] += dz / l * 14 * dt; } }
      const nx = this.p[0] + this.v[0] * dt, nz = this.p[2] + this.v[2] * dt, w = World.walk, y = this.p[1], here = w[World.ci(this.p[0], this.p[2], y)], step = (x, z) => { const k = World.ci(x, z, y); return !w[k] && World.cy(k) < y + .8; };
      if (here || step(nx, this.p[2])) this.p[0] = nx; else this.v[0] = 0; if (here || step(this.p[0], nz)) this.p[2] = nz; else this.v[2] = 0;
      { const f = World.floorAt(this.p[0], this.p[2], y + .3); if (y > f + .75 || this.fall) { this.fall = (this.fall || 0) - 15 * dt; this.p[1] += this.fall * dt; if (this.p[1] <= f) { const v = this.fall; this.p[1] = f; this.fall = 0; if (v < -6) { Snd.play('step', this.p, 1.2); this.crouch = 1; } if (v < -11.5) this.hurt((-v - 11) * 22, [0, -1, 0], 'leg', 1); if (this.dead) return; } } else this.p[1] = damp(y, f, 14, dt); }
      if (here === 2) { const f = World.nearestFree(this.p[0], this.p[2], y); this.p[0] = damp(this.p[0], World.cx(f), 8, dt); this.p[2] = damp(this.p[2], World.cz(f), 8, dt); }
    }
    this.speed = hypot(this.v[0], this.v[2]); this.crouch = damp(this.crouch, this.crouchTo, 10, dt); this.gun = damp(this.gun, this.gunTo, 9, dt); this.blind = damp(this.blind, this.blindTo, 10, dt);
    const ph = this.ph; this.ph += Gait.rate(this.speed) * dt; if (!this.vault && floor(ph / PI) !== floor(this.ph / PI) && this.speed > .6) { Snd.play('step', this.p, .25 + this.speed * .09); World.kickLoose(this.p, .5, 2, 0); }
    this.pose(dt);
  }

  // ----- procedural animation: every joint is solved each frame -----
  pose() {
    const J = this.J, up = [0, 1, 0], f = dirOf(this.yaw), r = [cos(this.yaw), 0, -sin(this.yaw)], a = clamp(this.speed / 4.6), c = this.crouch, vl = this.vault, at = (o, F_, R_, U_) => [o[0] + f[0] * F_ + r[0] * R_, o[1] + U_ + f[1] * F_, o[2] + f[2] * F_ + r[2] * R_];
    const md = this.speed > .15 ? [this.v[0] / this.speed, 0, this.v[2] / this.speed] : f, sp = this.speed, mv = vl ? 0 : smooth(sp * 1.5), rn = Gait.run(sp), u0 = this.ph / (2 * PI), fd = md[0] * f[0] + md[2] * f[2], bob = -mv * lerp(.016, .042, rn) * cos(4 * PI * (u0 - .17 * rn)), side = -mv * lerp(.030, .014, rn) * cos(2 * PI * (u0 - Gait.down(sp) / 2)), hy = mv * lerp(.15, .24, rn) * cos(this.ph) * fd;
    const pe = at(this.p, -.02 - c * .1, side, lerp(.94, .50, c) - mv * lerp(.045, .075, rn) * (1 - c) + bob); J.pe = pe;
    const breathe = sin(Game.time * 1.7 + this.id * 2) * .006, lean = .06 + .10 * rn * mv + .30 * a * (1 - this.gun * .5) + .24 * c + (vl ? .55 : 0) + this.flinch[1] * .6 + (this.pushT ? .5 * sin(PI * clamp(this.pushT)) : 0) + (this.meleeT ? .3 * sin(PI * this.meleeT) : 0), roll = this.flinch[0] * .4 - side * .9;
    const ne = at(pe, sin(lean) * .5, sin(roll) * .5, cos(lean) * .5 + breathe); J.ne = ne;
    const aim = dirOf(this.aimYaw, this.pitch), tw = clamp(angDiff(this.aimYaw, this.yaw), -.7, .7) * .7 - .28 * this.gun + hy * lerp(.75, .25, this.gun), sr = [cos(this.yaw + tw), 0, -sin(this.yaw + tw)];
    J.he = V.add(at(ne, .012 + lean * .12, 0, .180), aim, .022); J.sL = V.add(ne, sr, -.2); J.sR = V.add(ne, sr, .2); J.sL[1] -= .06; J.sR[1] -= .06; const hr = [cos(this.yaw - hy), 0, -sin(this.yaw - hy)]; J.iL = V.add(pe, hr, -.1); J.iR = V.add(pe, hr, .1); J.iL[1] -= side * .35; J.iR[1] += side * .35; this.foot = vl ? null : [0, 0];
    for (const [L, s, o] of [['L', -1, 0], ['R', 1, PI]]) {
      const [fw, lift, tip] = Gait.foot(this.ph + o, max(sp, .6)); let foot;
      if (vl) foot = at([pe[0], pe[1] - .38, pe[2]], s > 0 ? .28 : -.25, s * .16, 0); else { const idle = 1 - clamp(this.speed * 2); foot = V.add(at(this.p, idle * (s < 0 ? .16 + .12 * c : -.12 - .24 * c), s * (lerp(.085, .05, rn) + .085 * idle) + side * .4, .088 + lift * mv), md, fw * mv); const t = tip * mv * clamp(fd * 1.4, -1, 1), h = V.norm(V.add(V.add(f, md, .6 * mv * max(0, fd)), r, s * (.10 + .16 * idle))); this.foot[s < 0 ? 0 : 1] = V.add(V.mul(h, cos(t)), up, sin(t)); }
      const [kn, ft] = ik(J['i' + L], foot, .44, .45, V.add(f, r, s * .15 + c * s * .25)); J['k' + L] = kn; J['f' + L] = ft;
    }
    // weapon: low ready <-> shouldered <-> held overhead for blind fire
    const low = V.norm(V.add(V.add(V.mul(f, .55), r, -.75), up, -.45)), g = smooth(this.gun), gd = V.norm(V.mix(low, aim, g)); let gp = V.add(V.add(V.mix(at(ne, .22, .12, -.30), V.add(at(ne, 0, .13, -.07), aim, .30), g), up, 0), gd, -this.kick * .035); gp[1] += bob * .35; gp = V.add(gp, r, side * .5 + hy * .05);
    if (this.blind > .02) gp = V.mix(gp, V.add(V.add(ne, up, .42), aim, .28), this.blind);
    if (this.blockT > 0) { gp = at(ne, .42, -.12, .02); gd[0] = r[0] * .95; gd[1] = .3; gd[2] = r[2] * .95; } if (this.meleeT) { const k = sin(PI * clamp(this.meleeT * 1.3)); gp = V.add(gp, f, .35 * k); gp[1] += .12 * k; }
    this.gunP = gp; this.gunD = this.meleeT ? V.norm(V.add(gd, r, -1.5 * sin(PI * this.meleeT))) : gd; const GM = xfLook(gp, this.gunD), HO = People.HOLD, ha = HO.at[this.gunK] || HO.at.rifle, HRm = xfMul(GM, HO.r), HLm = xfMul(GM, HO.l(...ha)); this.hand = [HLm, HRm]; let hR = HRm.slice(9), hL = HLm.slice(9); if (this.noGun) this.hand = [null, HRm];
    if (this.reloadT) { const k = this.reloadT, w = k < .35 ? k / .35 : k < .65 ? 1 : (1 - k) / .35; hL = V.mix(V.add(gp, this.gunD, .12), at(pe, .12, -.2, .05), smooth(w)); hL[1] -= .06; this.hand[0] = null; }
    if (this.throwT) { const k = this.throwT; hR = k < .5 ? at(ne, lerp(.1, -.35, k * 2), .28, lerp(-.1, .32, k * 2)) : at(ne, lerp(-.35, .5, smooth((k - .5) * 4)), .2, lerp(.32, .1, (k - .5) * 2)); this.gunP = at(ne, .18, -.12, -.3); this.gunD = low; hL = V.add(this.gunP, up, -.04); this.hand = [null, null]; }
    if (this.pushT || (this.act && this.act.name === 'flipTable' && this.s.at)) { const k = this.pushT ? sin(PI * clamp(this.pushT)) : sin(PI * clamp(this.s.t * 1.7)), h = this.pushT ? -.05 : lerp(-.45, .05, clamp(this.s.t * 3)); hL = at(ne, .25 + .32 * k, -.2, h); hR = at(ne, .25 + .32 * k, .2, h); this.gunP = at(ne, -.14, .05, -.3); this.gunD = V.norm(V.add(V.mul(r, -.6), up, -.8)); this.hand = [null, null]; }
    if (vl) this.hand[0] = null; if (vl) hL = at([this.p[0], vl.h + .05, this.p[2]], .25, -.28, 0);
    [J.eL, J.hL] = ik(J.sL, hL, .28, .27, V.add(V.mul(up, -1), r, -.55)); [J.eR, J.hR] = ik(J.sR, hR, .28, .27, V.add(V.mul(up, -1), r, .75));
  }
  // the facts the sculpted body needs: how the head is turned, which way the hips face, where the hands are locked
  draw() {
    const J = this.J, D = this.dead, up = V.norm(V.sub(J.ne, J.pe)), rt = V.norm(V.sub(J.sR, J.sL)), fr = D ? V.norm(V.cross(up, rt)) : dirOf(this.yaw), fw = D ? fr : dirOf(this.aimYaw, this.pitch), hu = D ? V.norm(V.sub(J.he, J.ne)) : [0, 1, 0], t = Game.time * .31 + this.id * .77;
    const B = People.rig(J, { head: xfLook(J.he, fw, hu), f: fr, hand: D ? null : this.hand, foot: D ? null : this.foot, lid: D ? .8 : t % 1 > .97 ? 1 : 0 });
    const ids = People.soldier(this.look || this.gunK); Models.want(ids, 1); GFX.model(SOLID, ids, B, { t: this.col, r: 1.2, c: V.mix(J.pe, J.ne, .3) });
    if (!this.dead && !this.noGun) gunModel(this.gunK, xfLook(this.gunP, this.gunD), SOLID);
  }
}
