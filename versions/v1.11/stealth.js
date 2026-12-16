'use strict';
/* stealth.js — the quiet way through.
     Beat   what a guard does until something disturbs him: stand a post, walk a route, talk with a friend.
     Hush   suspicion, bodies found, takedowns from behind, carrying the fallen somewhere dark.
     Arts   what a dreamer can do and a soldier cannot: Blink, Dark vision, Shadow walk and Shove. They cost will, which comes back by itself.
   Once a squad has been disturbed it stays wary: it sees sooner, looks wider, and when it fights it pushes harder (ai.js). */

LINES.body = ['Man down! Somebody killed him!', 'Body here! Search the area!', 'He is dead! Find who did it!'];
LINES.odd = ['Huh?', 'Who is there?', 'Hello?', 'Show yourself.'];
LINES.calm = ['Must have been nothing.', 'Back to it.', 'Nothing. Back to your post.'];
LINES.chat = ['Quiet night.', 'Too quiet.', 'I hate this place.', 'Two more hours.', 'Who are we guarding anyway?', 'Did you hear that door?', 'Keep your voice down.', 'Any coffee left?', 'I keep having the same dream.', 'The doors move when you look away.', 'Stay sharp.', 'You owe me ten.'];
LINES.alarm = ['All units, contact!', 'He is here! Everybody up!', 'We have an intruder!'];

const Beat = {
  // A fresh squad gets its beats: the first stands a post, a second may stand and talk with him, the rest walk routes
  give(S, R = 19) {
    const all = S.alive.filter(e => e.J && !e.mech && !e.air && !e.arm); if (!all.length) return; S.beats = 1; for (const e of all) e.beat = null;
    const open = e => { let b = 0, bs = -1; for (let i = 0; i < 12; i++) { const a = i * PI / 6, h = World.ray([e.p[0], e.p[1] + 1.5, e.p[2]], dirOf(a), 16, {}), t = (h ? h.t : 16) + rnd(2); if (t > bs) { bs = t; b = a; } } return b; };
    all.forEach((e, i) => {
      const kind = i === 0 ? 'post' : i === 1 && all.length > 2 && rnd() < .55 ? 'talk' : rnd() < .2 ? 'post' : 'walk', home = [...e.p];
      if (kind === 'talk') { const a = all[0], s = rnd(2 * PI); for (let t = 0; t < 8; t++) { const q = [a.p[0] + sin(s + t) * 1.5, a.p[1], a.p[2] + cos(s + t) * 1.5], k = World.ci(q[0], q[2], q[1] + .2); if (!World.walk[k] && abs(World.cy(k) - a.p[1]) < .4) { e.p = [q[0], World.cy(k), q[2]]; break; } }
        const y = atan2(-(a.p[0] - e.p[0]), -(a.p[2] - e.p[2])); e.beat = { kind, home: [...e.p], yaw: y, mate: a }; a.beat = { kind: 'talk', home: [...a.p], yaw: y + PI, mate: e }; e.yaw = y; a.yaw = y + PI; return; }
      if (e.beat) return;
      if (kind === 'post') { e.beat = { kind, home, yaw: open(e) }; e.yaw = e.beat.yaw; return; }
      const pts = [home]; for (let t = 0; t < 14 && pts.length < 4; t++) { const a = rnd(2 * PI), r = rnd(R * .37, R), x = home[0] + sin(a) * r, z = home[2] + cos(a) * r; if (x < World.ox + 2 || z < World.oz + 2 || x > World.ox + World.SPAN - 2 || z > World.oz + World.SPAN - 2) continue; const k = World.nearestFree(x, z, home[1]); if (k < 0 || abs(World.cy(k) - home[1]) > 1.5) continue; const q = [World.cx(k), World.cy(k), World.cz(k)]; if (pts.some(p => hypot(p[0] - q[0], p[2] - q[2]) < 5)) continue; pts.push(q); }
      e.beat = pts.length > 1 ? { kind: 'walk', home, pts, i: 0 } : { kind: 'post', home, yaw: open(e) };
    });
  },
  // until disturbed: returns true when it has taken care of the soldier this frame
  run(e, dt) {
    const S = e.S, b = e.beat; if (!b || e.role !== 'patrol' || S.contact || S.alert || e.stun > 0) return false;
    e.gunTo = .2; e.crouchTo = 0; b.t = (b.t || 0) + dt;
    // something caught his eye, or his ear
    if (e.aware > .2 && !e.sees) { if (!b.sus || b.sus.eye) { b.sus = { p: [...Player.p], t: 0, eye: 1 }; } else b.sus.p = [...Player.p]; }
    if (b.sus) {
      const s = b.sus; s.t += dt; if (!s.said && (e.aware > .35 || !s.eye)) { s.said = 1; S.say(e, s.eye ? 'odd' : 'heard'); }
      const d = V.sub(s.p, e.p), l = hypot(d[0], d[2]); e.gunTo = .55; e.face(atan2(-d[0], -d[2]), dt, 5); e.aimYaw = e.yaw;
      if ((e.aware > .5 || !s.eye || s.t > 1.6) && l > 1.6 && s.t < 9) { if (!s.go) { s.go = 1; e.goTo(s.p[0], s.p[2], 0, s.p[1]); } if (e.follow(dt, 1.2)) s.go = 2; } else e.stop(dt);
      if (s.t > (s.eye ? 6 : 9) && e.aware < .15) { b.sus = null; S.say(e, 'calm'); b.back = 1; e.path = null; }
      return true;
    }
    if (b.kind === 'walk') {
      const q = b.pts[b.i];
      if (b.wait > 0) { b.wait -= dt; e.stop(dt); e.face(b.look + .7 * sin(b.t * .6), dt, 2.5); e.aimYaw = e.yaw; if (b.wait <= 0) { b.i = (b.i + 1) % b.pts.length; b.go = 0; } return true; }
      if (!b.go) { b.go = 1; if (!e.goTo(q[0], q[2], 0, q[1])) { if (b.pts.length > 2 && b.i) b.pts.splice(b.i, 1); b.i = 0; b.wait = 2; b.look = e.yaw; return true; } }
      if (e.follow(dt, 1.35)) { b.wait = rnd(2, 5.5); b.look = e.yaw + rnd(-1.4, 1.4); }
      return true;
    }
    // a post, alone or with company
    const h = b.home; if (hypot(h[0] - e.p[0], h[2] - e.p[2]) > .7) { if (!b.go || b.back) { b.go = 1; b.back = 0; if (!e.goTo(h[0], h[2], 0, h[1])) b.home = [...e.p]; } if (e.follow(dt, 1.35)) b.go = 0; return true; }
    b.go = 0; e.stop(dt); const m = b.mate, talk = b.kind === 'talk' && m && !m.dead && m.beat && !m.beat.sus && V.dist(m.p, e.p) < 3;
    if (talk) { const d = V.sub(m.p, e.p); e.face(atan2(-d[0], -d[2]) + .15 * sin(b.t * .7), dt, 3); if (e.id < m.id && !b.script && S.time > (S.chatAt || 0)) { S.chatAt = S.time + rnd(6, 11); const w = rnd() < .5 ? e : m; if (V.dist(w.p, Player.p) < 16) Game.say(w, pick(LINES.chat)); } }
    else e.face(b.yaw + .55 * sin(b.t * .35) + .25 * sin(b.t * 1.1), dt, 2);
    e.aimYaw = e.yaw; return true;
  },
  // a soft noise sends one man to look, rather than the whole squad
  hear(S, p) { const e = S.alive.filter(a => a.beat && !a.beat.sus).sort((a, b) => V.dist(a.p, p) - V.dist(b.p, p))[0]; if (!e) return false; e.beat.sus = { p: [...p], t: 0 }; return true; },
};

const Hush = {
  busy: null, said: 0,
  reset() { this.busy = null; Player.carry = null; },
  // who could be taken down from where I stand: close, in front of me, facing away and not looking at me
  target() {
    const P = Player; if (!P.p || P.dead || P.veh || P.mech || P.calm || P.carry || P.climb || this.busy || Limbo.on || Game.talk || War.on) return null; const f = dirOf(P.yaw); let b = null, bd = 1.8;
    for (const e of Game.foes()) { if (!e.J || e.mech || e.air || e.arm || e.vault || e.fall || e.rival) continue; const dx = e.p[0] - P.p[0], dz = e.p[2] - P.p[2], d = hypot(dx, dz); if (d > bd || abs(e.p[1] - P.p[1]) > .9 || (dx * f[0] + dz * f[2]) / (d || 1) < .45) continue; const off = abs(angDiff(atan2(dx, dz), e.yaw)); if (!(e.stun > 0) && (e.sees || off < 1.85)) continue; b = e; bd = d; }
    return b;
  },
  body() { const P = Player; if (!P.p || P.dead || P.veh || P.mech || P.carry || P.climb || this.busy || Limbo.on || War.on) return null; let b = null, bd = 1.6; for (const c of Game.corpses) { if (c.air || c.mech || c.arm || !c.R) continue; const d = hypot(c.p[0] - P.p[0], c.p[2] - P.p[2]); if (d < bd && abs(c.p[1] - P.p[1]) < 1.2) { bd = d; b = c; } } return b; },
  tip() { const P = Player; if (P.carry) return '<kbd>E</kbd> Put the body down'; const e = this.target(); if (e) return `<kbd>E</kbd> Kill quietly &nbsp; {kick} Knock out`; const c = this.body(); return c ? '<kbd>E</kbd> Carry the body' : ''; },
  use(ko) {
    const P = Player; if (P.carry) { if (!ko) this.drop(); return !ko; } const e = this.target();
    if (e) { const back = dirOf(e.yaw), to = [e.p[0] + back[0] * .62, P.p[1], e.p[2] + back[2] * .62]; e.drop(); e.stun = 9; e.grab = 1; e.v = [0, 0, 0]; this.busy = { e, ko, t: 0, T: ko ? 1.15 : .32, to }; if (Arts.shade) Arts.end('shade'); Snd.play(ko ? 'scrape' : 'swing', null, .9); return true; }
    if (ko) return false; const c = this.body(); if (c) { P.carry = c; c.carried = 1; c.found = 0; Snd.play('thump', null, .5); Game.note('Find somewhere dark to leave him'); return true; } return false;
  },
  // the player is held in the takedown until it is over
  hold(P, dt) {
    const B = this.busy, e = B.e; B.t += dt; const d = V.sub(B.to, P.p); P.v = [d[0] * 12, P.v[1] - 16 * dt, d[2] * 12]; P.go(dt, () => false); const w = V.sub(e.J.ne || e.p, P.eye()); P.yaw += angDiff(atan2(-w[0], -w[2]), P.yaw) * min(1, dt * 14); P.pitch = damp(P.pitch, -.25, 10, dt);
    P.eyeH = damp(P.eyeH, B.ko ? 1.3 : 1.45, 10, dt); P.bob = damp(P.bob, 0, 8, dt); P.ads = damp(P.ads, 0, 12, dt); mouse.fire = false; if (B.ko) { Game.shake(.012); e.yaw += sin(B.t * 31) * dt * .8; }
    if (e.dead) { this.busy = null; return; }
    if (B.t >= B.T) { this.busy = null; e.grab = 0; e.quiet = 1; e.out = B.ko ? 1 : 0; e.hp = 0; const f = dirOf(e.yaw); if (!B.ko) { Snd.play('flesh', null, 1.3); Snd.play('slash', null, .8); Fx.blood(e.J.ne, [f[0], .2, f[2]], 1); } else Snd.play('thump', null, .8); e.die([f[0] * .3, 0, f[2] * .3], B.ko ? 'body' : 'head', .35); Game.mark(true); Pad.rumble(.4, 160); this.witness(e); Game.downs = (Game.downs || 0) + 1; if (B.ko) Game.kos = (Game.kos || 0) + 1; }
  },
  // anyone looking this way saw it happen
  witness(v) { const P = Player; for (const e of Game.foes()) { if (e === v || e.S.contact) continue; const o = e.eye(), q = v.J.ne, d = V.dist(o, q); if (d > 24) continue; const off = abs(angDiff(atan2(-(q[0] - o[0]), -(q[2] - o[2])), e.yaw)), lit = clamp(World.lightAt(q[0], q[2], q[1] - 1) * 1.6, .25, 1); if (off > 1.05 || d > 6 + 18 * lit || !World.los(o, q)) continue; if (World.los(o, P.eye())) { e.aware = 1; e.S.spot(e, P.p, P.v); } else this.found(e.S, e, v); } },
  drop() { const P = Player, c = P.carry; if (!c) return; P.carry = null; c.carried = 0; const f = dirOf(P.yaw); let to = [P.p[0] + f[0] * .7, P.p[1] + 1.1, P.p[2] + f[2] * .7]; if (World.ray([P.p[0], P.p[1] + 1.1, P.p[2]], f, .9, {})) to = [P.p[0], P.p[1] + 1.1, P.p[2]]; const o = V.sub(to, c.R.pe.p); for (const k in c.R) { c.R[k].p = V.add(c.R[k].p, o); c.R[k].v = [f[0] * .8 + rnd(-.3, .3), rnd(-.5, .5), f[2] * .8 + rnd(-.3, .3)]; c.J[k] = c.R[k].p; } c.p = V.add(c.p, o); c.deadT = 0; if (!Game.corpses.includes(c)) Game.corpses.push(c); Snd.play('thump', null, .9); },
  // a body has been seen: the squad searches, and calls the ones nearby
  found(S, e, b) { if (b.found) return; b.found = 1; S.say(e, 'body', true); for (const s of Game.squads) { if (s !== S && (s.contact || !s.alive.some(a => V.dist(a.p, b.p) < 42))) continue; s.alert = true; s.wary = 1; s.stirAt = s.time; s.seedProb([b.p[0], b.p[1], b.p[2]]); s.roleAt = 0; for (const a of s.alive) { if (a.beat) a.beat.sus = null; a.aware = max(a.aware, .4); } } },
  // once a moment: do the living see any of the dead?
  look(S, dt) {
    if ((S.bodyT = (S.bodyT || 0) - dt) > 0) return; S.bodyT = .4; for (const b of Game.corpses) { if (b.found || b.carried || b.air || b.mech || b.arm || b.deadT < .5 || !b.J || !b.J.pe) continue; const q = V.add(b.J.pe, [0, .15, 0]), lit = clamp(World.lightAt(q[0], q[2], q[1]) * 1.6, .2, 1);
      for (const e of S.alive) { const o = e.eye(), d = V.dist(o, q); if (d > 3 + 13 * lit) continue; const off = abs(angDiff(atan2(-(q[0] - o[0]), -(q[2] - o[2])), e.yaw)); if ((off < 1.05 || d < 2) && World.los(o, q)) { this.found(S, e, b); return; } } }
  },
};

// ---------- the Arts ----------
const ARTS = { blink: ['Blink', 'Digit5', .2], sight: ['Dark vision', 'Digit6', .04], shade: ['Shadow walk', 'Digit7', .1], shove: ['Shove', 'Digit8', .34] };
const Arts = {
  will: 1, aim: 0, sight: 0, shade: 0, rest: 0, to: null, fx: 0, flash: 0,
  reset() { Object.assign(this, { will: 1, aim: 0, sight: 0, shade: 0, rest: 0, to: null, flash: 0 }); },
  can() { const P = Player; return opts.arts && !!P.p && !P.dead && !P.veh && !P.mech && !P.calm && !Limbo.on && !Space.on && !Game.talk && !Hush.busy && Game.mode === 'play'; },
  spend(k, n) { if (this.will < n) { Game.note(`Not enough will for ${ARTS[k][0].toLowerCase()}`); Snd.play('wrong', null, .5); return false; } this.will -= n; this.rest = 1.6; return true; },
  press(code) {
    const k = Object.keys(ARTS).find(k => ARTS[k][1] === code); if (!k || !this.can()) return; const P = Player;
    if (k === 'blink') { this.aim = 1; return; }
    if (k === 'sight') { this.sight = !this.sight; Snd.play(this.sight ? 'dream' : 'tick', null, .5); if (this.sight) this.rest = 1.6; return; }
    if (k === 'shade') { if (this.shade) { this.end('shade'); return; } if (!this.spend(k, .1)) return; this.shade = 1; Snd.play('cloak', null, .8); Snd.play('wraith', null, .35); return; }
    if (k === 'shove') { if (!this.spend(k, ARTS.shove[2])) return; this.shove(P); }
  },
  release(code) { if (code === ARTS.blink[1] && this.aim) { this.aim = 0; if (!this.can() || !this.to) return; if (!this.spend('blink', ARTS.blink[2])) return; this.blink(Player, this.to); } },
  end(k) { if (k === 'shade' && this.shade) { this.shade = 0; Snd.play('cloak', null, .5); } },
  // where a blink would put me: along my look, onto whatever floor is below, up onto a ledge if I aimed at its edge
  where(P) {
    const o = P.eye(), d = P.look(), R = up('blink2') ? 17 : 13, h = World.ray(o, d, R, { glass: 1 }); let t = h ? max(0, h.t - .45) : R; const fit = (x, y, z) => { for (const s of World.near(x, z, .45)) if (!s.gone && !s.rail && x > s.x0 - .3 && x < s.x1 + .3 && z > s.z0 - .3 && z < s.z1 + .3 && s.y1 > y + .2 && s.y0 < y + 1.65) return false; return true; };
    const land = (x, z, top) => { let f = World.floorAt(x, z, top); for (const s of World.near(x, z, .1)) if (!s.gone && !s.glass && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && s.y1 <= top + .05 && s.y1 > f) f = s.y1; return f; };
    if (h && h.n && abs(h.n[1]) < .5) { // a wall: is there a ledge just above where I aimed?
      const p = V.add(o, d, h.t), q = [p[0] + d[0] * .55, 0, p[2] + d[2] * .55], f = land(q[0], q[2], p[1] + 1.7); if (f > p[1] - .3 && f < p[1] + 1.7 && fit(q[0], f, q[2])) return [q[0], f, q[2]]; }
    for (; t > .5; t -= .35) { const p = V.add(o, d, t), f = land(p[0], p[2], p[1] + .3); if (p[1] - f > 9) continue; if (fit(p[0], f, p[2])) return [p[0], f, p[2]]; } return null;
  },
  blink(P, to) { const from = [...P.p]; Fx.puff(V.add(from, [0, 1, 0]), [0, .4, 0], [.05, .06, .09], 6, .4, .7, 1); P.p = [...to]; const f = dirOf(P.yaw); P.v = [f[0] * 3, 0, f[2] * 3]; P.slideT = 0; P.coyote = .1; Snd.play('zip', null, 1); Snd.play('cloak', null, .4); this.flash = 1; Game.shake(.06); Fx.puff(V.add(to, [0, 1, 0]), [0, .2, 0], [.25, .4, .7], 5, .25, .5, 1); Pad.rumble(.25, 90); },
  shove(P) {
    const o = P.eye(), d = P.look(), fl = [d[0], 0, d[2]], n = hypot(fl[0], fl[2]) || 1; Snd.play('boom', null, .7); Snd.play('whiz', null, 1); Game.shake(.2); Pad.rumble(.6, 200); Fx.shock(V.add(o, d, 2.5), 4, .8); for (let i = 0; i < 14; i++) Fx.puff(V.add(o, d, rnd(1, 6)), V.mul(d, 8), [.55, .55, .6], 1, .15, .5, .6); Game.noise(P.p, 18);
    for (const e of Game.foes()) { if (e.air || e.arm || e.dead) continue; const q = V.sub(e.J.ne || e.p, o), l = V.len(q); if (l > 9 || V.dot(q, d) / l < .8 || !World.los(o, e.J.ne || e.p)) continue; const k = (10 - l) * (e.mech ? .35 : 1.6), push = [fl[0] / n * k, 2.2, fl[2] / n * k]; e.v = V.add(e.v, push); if (e.stagger) e.stagger(e.mech ? 1 : 2.6); e.hurt(6, V.norm(push), 'body', 3); if (!e.mech && !e.dead) e.fall = max(e.fall || 0, 3.5); }
    for (const g of Game.grenades || []) if (V.dist(g.p, o) < 9 && V.dot(V.sub(g.p, o), d) > 0) g.v = V.add(g.v, V.mul(d, 14));
    for (let i = 0; i < 4; i++) World.kickLoose(V.add(o, d, 1.6 + i * 1.8), 1.6, 9); for (let a = -2; a <= 2; a++) for (let b = -1; b <= 1; b++) { const r = V.norm(V.add(V.add(d, [cos(P.yaw) * a * .14, 0, -sin(P.yaw) * a * .14]), [0, b * .14, 0])), h = World.ray(o, r, 8, { glass: 1 }); if (h && h.s && h.s.glass) Game.smash(h.s, V.mul(r, 12)); }
  },
  step(dt) {
    const P = Player; this.flash = max(0, this.flash - dt * 3.5); if (!this.can()) { this.aim = 0; if (this.shade && (P.dead || P.veh || P.mech || P.calm)) this.shade = 0; if (Limbo.on || P.calm) this.sight = 0; }
    if (this.shade) { this.will -= dt * ARTS.shade[2]; this.rest = 1.6; if (this.will <= 0) { this.will = 0; this.end('shade'); } }
    if (this.sight) { this.will -= dt * ARTS.sight[2]; this.rest = max(this.rest, .8); if (this.will <= 0) { this.will = 0; this.sight = 0; } }
    if ((this.rest -= dt) < 0) this.will = min(1, this.will + dt * (perk('mind') ? .085 : .06));
    this.to = this.aim && this.can() ? this.where(P) : null;
    this.fx = damp(this.fx, this.shade ? 1 : 0, 5, dt);
    if (!this.told && Game.story && this.can() && Game.time > 8 && !Game.fighting()) { this.told = 1; Game.note('Guns, gear and dream arts: hold {wheel} for the wheel, point, let go. Behind somebody who has not seen you: {use} or {kick}'); }
  },
  draw() { const t = this.to; if (!t) return; const T = Game.real, c = this.will >= ARTS.blink[2] ? [.35, .65, 1.4] : [1, .2, .15]; GFX.put(BLEND, CYL, xf(t[0], t[1] + .04, t[2]), [.75, .02, .75], c, { e: 1.6, a: .45 }); GFX.put(BLEND, CYL, xf(t[0], t[1] + .9, t[2]), [.08, 1.8, .08], c, { e: 1.2, a: .25 + .1 * sin(T * 9) }); for (let i = 0; i < 6; i++) { const a = T * 1.7 + i * PI / 3; GFX.put(NOCAST, BALL, xf(t[0] + sin(a) * .38, t[1] + .12 + .1 * sin(T * 3 + i), t[2] + cos(a) * .38), [.05, .05, .05], c, { e: 3 }); } },
  // what is drawn over the picture: the will bar, the arts, Dark vision's silhouettes, shadow walk's edges, eyes over the heads of the suspicious
  hud() {
    const P = Player, live = Game.mode === 'play' && P.p && !P.dead, show = live && !P.calm && !Space.on && !War.on && opts.arts; const bar = $('willb'); if (bar) { bar.hidden = !show; $('wl').style.transform = `scaleX(${this.will})`; }
    const box = $('arts'); if (box) { box.hidden = !show; if (show) { const s = Object.keys(ARTS).map(k => `<span class="${(k === 'sight' && this.sight) || (k === 'shade' && this.shade) || (k === 'blink' && this.aim) ? 'on' : ''}${this.will < ARTS[k][2] ? ' low' : ''}">${ARTS[k][0]}</span>`).join('') + '<span>{wheel} Wheel</span>'; if (s + Pad.on !== this.drawn) { this.drawn = s + Pad.on; box.innerHTML = Pad.text(s); } } }
    $('artfx').style.opacity = live ? max(this.fx * .9, this.flash * .7, this.sight ? .55 : 0) : 0; $('artfx').className = this.shade ? 'shade' : this.sight ? 'sight' : 'blink';
    const cv = $('sight'), g = cv.getContext('2d'), W = innerWidth, H = innerHeight; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; this.drew = 0; } if (this.drew) g.clearRect(0, 0, W, H); this.drew = 0; if (!live || !GFX.VP) return; const any = () => this.drew = 1; const VP = GFX.VP, pr = p => GFX.project(VP, p), eye = P.eye();
    for (const e of Game.foes()) { if (!e.J || !e.J.he) continue; const dist = V.dist(e.p, P.p), S = e.S, col = S.contact && S.time - S.lk.t < 5 ? '255,70,45' : S.alert || e.aware > .3 || (e.beat && e.beat.sus) ? '255,175,50' : '235,225,190';
      if (this.sight && dist < 55 && !e.air) { // the body, through anything
        any(); const a = clamp(1.2 - dist / 60, .35, 1); g.strokeStyle = `rgba(${col},${a})`; g.lineCap = 'round'; g.lineWidth = clamp(140 / (dist + 2), 1.5, 14); g.shadowColor = `rgba(${col},.9)`; g.shadowBlur = 12; g.beginPath(); for (const [a1, b1] of BONES) { const p = pr(e.J[a1]), q = pr(e.J[b1]); if (!p || !q) continue; g.moveTo(p[0] * W, p[1] * H); g.lineTo(q[0] * W, q[1] * H); } g.stroke(); const h = pr(e.J.he); if (h) { g.beginPath(); g.arc(h[0] * W, h[1] * H, clamp(260 / (dist + 2), 2, 22) * .45, 0, 7); g.stroke(); }
        if (dist < 30 && !S.contact && !e.mech) { // where he is looking
          g.shadowBlur = 0; g.fillStyle = `rgba(${col},.10)`; g.beginPath(); let first = 1; const c0 = pr([e.p[0], e.p[1] + .05, e.p[2]]); if (c0) { g.moveTo(c0[0] * W, c0[1] * H); for (let i = 0; i <= 10; i++) { const a = e.yaw - .95 + i * .19, q = pr([e.p[0] - sin(a) * 8, e.p[1] + .05, e.p[2] - cos(a) * 8]); if (q) { g.lineTo(q[0] * W, q[1] * H); first = 0; } } if (!first) { g.closePath(); g.fill(); } } }
        g.shadowBlur = 0;
      }
      // an eye over the head of anyone who has started to wonder
      if (dist < 40 && !e.air && (e.aware > .08 || (e.beat && e.beat.sus)) && !(S.contact && S.time - S.lk.t < 5)) { const h = pr(V.add(e.J.he, [0, .45, 0])); if (h && (this.sight || World.los(eye, e.J.he))) { any(); const x = h[0] * W, y = h[1] * H, k = clamp(e.aware), r = 9; g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,.5)'; g.fillStyle = `rgba(255,${200 - 140 * k},${60 - 40 * k},.95)`; g.beginPath(); g.ellipse(x, y, r * 1.5, r * .8, 0, 0, 7); g.stroke(); g.beginPath(); g.moveTo(x - r * 1.5, y); g.ellipse(x, y, r * 1.5, r * .8 * k + .5, 0, PI, 0); g.ellipse(x, y, r * 1.5, r * .8 * k + .5, 0, 0, PI); g.fill(); } }
    }
    if (this.sight) for (const i of World.loose) { if (!i.item) continue; const d = hypot(i.x - P.p[0], i.z - P.p[2]); if (d > 26) continue; const q = pr([i.x, i.y + .3, i.z]); if (!q) continue; any(); g.fillStyle = 'rgba(120,220,255,.85)'; g.beginPath(); const x = q[0] * W, y = q[1] * H, r = 5; g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.fill(); }
    // how easily I am seen, from the light where I stand
    const gem = $('gem'); if (gem) { gem.hidden = !show; if (show) { const v = clamp(World.lightAt(P.p[0], P.p[2], P.p[1]) * 1.6 + (P.flash ? .5 : 0), .1, 1) * (P.crouched ? .6 : 1) * (1 - .85 * P.cl); gem.style.opacity = .35 + .65 * v; gem.style.background = `radial-gradient(circle at 40% 35%, rgba(255,240,200,${v}), rgba(90,80,60,${.3 + v * .5}) 70%)`; } }
  },
};

// two soldiers who stand and talk; `script` keeps their own small talk out of the way of a conversation that matters
Beat.pair = (a, b, script) => { const y = atan2(-(a.p[0] - b.p[0]), -(a.p[2] - b.p[2])); b.beat = { kind: 'talk', home: [...b.p], yaw: y, mate: a, script }; a.beat = { kind: 'talk', home: [...a.p], yaw: y + PI, mate: b, script }; };

// a heavy safe that opens to its numbers, or to C4
Hush.safe = (p, yaw, o) => { p = [...p]; const f = dirOf(yaw), s = { x0: p[0] - .42, x1: p[0] + .42, z0: p[2] - .42, z1: p[2] + .42, y0: p[1], y1: p[1] + 1.1, ride: 1 }, r = { falls: 1, x: p[0], z: p[2], p, reach: 2.2, any: 1, solids: [s], open: 0, k: 0, ...o,
  update(dt) { r.k = damp(r.k, r.open ? 1 : 0, 3, dt); },
  draw() { const M = xf(p[0], p[1], p[2], yaw), b = (m, x, y, z, a, h, d, c, q, Q = M) => GFX.put(q && q.e ? NOCAST : SOLID, m, xfMul(Q, xf(x, y, z)), [a, h, d], c, q), mt = { m: MAT.METAL }, g = [.13, .14, .15];
    b(BOX, 0, .55, .04, .84, 1.1, .76, g, mt); b(BOX, 0, .55, -.32, .74, .98, .02, [.03, .03, .035], mt); const D = xfMul(M, xf(-.37, 0, -.35, -r.k * 1.9)); b(BOX, .37, .55, -.03, .76, 1.0, .07, [.16, .17, .18], mt, D); b(CYL, .37, .66, -.09, .16, .04, .16, [.5, .48, .42], { m: MAT.METAL }, xfMul(D, xf(0, 0, 0, 0, PI / 2))); b(BOX, .6, .5, -.09, .04, .2, .04, [.45, .44, .4], mt, D);
    if (r.k > .3) { b(BOX, 0, .35, -.1, .5, .12, .4, [.55, .5, .38], { m: MAT.PAPER }); b(BOX, .1, .5, -.1, .3, .16, .3, [.4, .08, .06], { m: MAT.CLOTH }); } } }; World.addRig(r, World.cellAt(p[0], p[2])); return r; };

// ---------- side jobs that ask for more than a walk ----------
Object.assign(Jobs, {
  // two guards know something: stand close, unseen, and listen. Or skip the talk and blow the safe
  listen(S, o) {
    const p = ground(o.p), s = Game.band(p, o.kinds || ['rifle', 'smg'], 2.5), [a, b] = s ? s.alive : []; if (a && b) Beat.pair(a, b, 1); let heard = 0, next = 1.5, learned = 0, lost = 0, blown = 0; const t0 = Game.time;
    const safe = Hush.safe(ground(o.safe), o.yaw || rnd(6), { tip: () => safe.open ? '' : learned ? `<kbd>E</kbd> Dial ${o.code}` : 'Locked. Somebody knows the numbers. C4 would also do', use() { if (safe.open || !learned) return; safe.open = 1; Snd.play('click', null, 1.3); Snd.play('chime', null, .7); } });
    const mid = () => a && b ? V.mix(a.p, b.p, .5) : p, talking = () => a && b && !a.dead && !b.dead && !s.contact && !s.alert && a.beat && b.beat && !a.beat.sus && !b.beat.sus && a.beat.kind === 'talk';
    return { ...o,
      tick(dt) { if (safe.open) return; const B = Game.lastBoom; if (B && B.t > t0 && V.dist(B.p, safe.p) < 3.2) { safe.open = 1; blown = 1; Game.note('The door is off. Most of what was inside survived'); }
        if (learned || lost) return; if (!talking()) { if (!a || !b || a.dead || b.dead || s.contact) { lost = 1; S.radio(S.op, o.lost || 'Well, nobody is telling us the numbers now. The safe will open to C4, if you are not shy.'); } return; }
        if (V.dist(mid(), Player.p) < 9 && abs(mid()[1] - Player.p[1]) < 2.5) { if ((next -= dt) < 0) { const [w, t] = o.lines[heard]; Game.say(w ? b : a, t); heard++; next = 2 + t.length * .055; if (heard >= o.lines.length) { learned = 1; Game.note(`You heard the numbers: ${o.code}`); Snd.play('beep', null, .6); } } } },
      d: () => safe.open ? '' : learned ? 'Open the safe' : lost ? 'Blow the safe open' : heard ? `Listening, ${heard} of ${o.lines.length}` : o.d ? o.d() : 'Get close enough to hear them, unseen',
      at: () => safe.open ? [] : learned || lost ? [{ p: V.add(safe.p, [0, 1.6, 0]), n: 'Safe' }] : [{ p: V.add(mid(), [0, 2.4, 0]), n: o.n }],
      ok: () => safe.open, pay(first) { if (o.pay) o.pay(first, blown); } };
  },
  // take something from under their noses. If they raise the alarm, one of them sets about burning it
  ghost(S, o) {
    const p = ground(o.p), s = Game.band(p, o.kinds, 7), k = s && s.alive[0]; if (k) { k.look = o.look || 'suit3'; k.keeper = 1; } let t = 0, burnt = 0;
    const r = Dream.thing(p, o.thing, { low: o.low, tip: `<kbd>E</kbd> ${o.tip}`, use() { if (r.got || burnt) return; r.got = 1; World.dropRig(r); Snd.play('pickup', null, 1.2); } });
    const hot = () => t > 0 && k && !k.dead;
    return { ...o,
      tick(dt) { if (r.got || burnt) return; if (s && (s.contact || s.alert) && k && !k.dead && !t) { t = o.secs || 30; S.radio(S.op, o.alarm || 'They know you are there. One of them is going to burn it. Stop him, or get there first.'); } if (!hot()) return; t -= dt; if (rnd() < dt * 4) Fx.puff(V.add(r.p, [0, 1.2, 0]), [0, 1.2, 0], [.25, .23, .2], 1, .2, .6); if (t <= 0) { burnt = 1; World.dropRig(r); for (let i = 0; i < 12; i++) Fx.puff(V.add(r.p, [rnd(-.3, .3), 1, rnd(-.3, .3)]), [0, 2, 0], [.9, .45, .15], 1, .25, .5); Snd.play('fizz', r.p, 1); Game.note(`${o.n}: burned`); S.radio(S.op, o.gone || 'Gone. Ash. We will not see that again tonight.'); } },
      d: () => burnt ? 'Burned. It is gone for tonight' : hot() ? `Being burned: ${Math.ceil(t)} s. Stop the keeper` : o.d(),
      at: () => burnt ? [] : hot() ? [{ p: V.add(k.p, [0, 2.2, 0]), n: 'Keeper' }, { p: V.add(r.p, [0, 1.6, 0]), n: o.n }] : [{ p: V.add(r.p, [0, 1.6, 0]), n: o.n }],
      ok: () => r.got };
  },
  // one person, guarded: kill him, or put him to sleep and carry him to where somebody is waiting
  bring(S, o) {
    const s = Game.band(o.p, o.kinds, 6), e = s && s.alive[0], dp = ground(o.drop); if (e) { if (o.look) e.look = o.look; e.hp *= 1.5; e.vip = 1; } let alive = 0, left = 0;
    const van = Dream.thing(dp, o.mark || 'flame', { low: 1, tip: '', reach: 0, use() { } });
    return { ...o,
      tick() { if (!e || !e.dead || !e.out || alive || left) return; if (Player.carry !== e && V.dist(e.p, dp) < 3.5) alive = 1; else if (Player.carry !== e && V.dist(e.p, Player.p) > 70) left = 1; },
      d: () => !e || !e.dead ? o.d() : e.out ? (Player.carry === e ? `Carry him to ${o.dropN}` : `Out cold. Carry him to ${o.dropN}, or leave him`) : '',
      at: () => !e ? [] : !e.dead ? [{ p: V.add(e.p, [0, 2.2, 0]), n: o.n }] : e.out ? [{ p: V.add(dp, [0, 1.8, 0]), n: o.dropN }].concat(Player.carry === e ? [] : [{ p: V.add(e.p, [0, 1, 0]), n: o.n }]) : [],
      ok: () => !e || (e.dead && (!e.out || alive || left)), pay(first) { World.dropRig(van); if (o.pay) o.pay(first, alive); } };
  },
});
