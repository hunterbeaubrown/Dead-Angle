'use strict';
/* smart.js — guns that aim for you, up to a point: lock-on, rounds that steer in flight and leave a trail, and the soldiers who carry them.
   What keeps them fair: a lock takes time and a clear view, rounds are slow and light, never count as headshots,
   turn only so fast (cover, a slide or a cloak beats them), and ammunition is scarce. */

// cone: half angle in radians, hip and aimed. each: seconds per lock. stack: locks on one target. total: locks altogether.
Object.assign(GUNS, {
  smartp: { name: 'Hornet smart pistol', dmg: 25, cd: .15, mag: 12, spread: .016, ads: .004, reload: 1.5, kick: .7, speed: 46, snd: 'zip', block: 1.2, hand: 1, sight: .0605, edmg: 6, ecd: .2, rounds: 4, smart: { cone: .19, ads: .12, each: .34, stack: 3, total: 6, range: 45, fan: .38 } },
  smartr: { name: 'Swarm smart rifle', dmg: 14, cd: .105, mag: 32, auto: 1, spread: .030, ads: .010, reload: 2.1, kick: .4, speed: 40, snd: 'zip', block: 1, sight: .102, edmg: 5, ecd: .16, rounds: 4, smart: { cone: .24, ads: .13, each: .55, stack: 1, total: 4, range: 40, fan: .48 } },
});

const Smart = {
  locks: [], seen: 0, trails: [], warn: 0, ix: 0, jams: [], els: [],
  reset() { this.locks = []; this.trails = []; this.jams = []; this.warn = 0; },
  aim(e) { return e.J && e.J.ne ? V.mix(e.J.pe, e.J.ne, .72) : V.add(e.p, [0, 1, 0]); },
  jammed(p) { return this.jams.some(j => !j.off && V.dist(j.p, p) < j.r); },
  can(e) { return !e.dead && !(e.kind === 'wraith' && e.cl > .4); },
  // ---------- the player's side ----------
  update(P, dt) {
    const G = P.G, s = G.smart; if (!s || P.dead || P.veh || P.calm || P.reloadT > 0 || Game.talk) { this.locks = []; return; }
    const o = P.eye(), f = P.look(), cone = cos(lerp(s.cone, s.ads, P.ads)), jam = this.jammed(P.p), q = []; if (jam && !this.jam) Game.note('Jammed: no lock here'); this.jam = jam;
    for (const l of this.locks) l.see = 0;
    if (!jam) for (const e of Game.foes()) { if (!this.can(e)) continue; const t = this.aim(e), d = V.sub(t, o), l = V.len(d), c = V.dot(d, f) / l, old = this.locks.find(x => x.e === e); if (l > s.range || c < cone - (old ? .02 : 0) || !(World.los(o, t) || World.los(o, e.J.he || t))) continue; if (old) old.see = 1; else q.push([e, c]); }
    q.sort((a, b) => b[1] - a[1]); for (const [e] of q) if (this.locks.length < s.total) this.locks.push({ e, t: 0, n: 0, gone: 0, see: 1 });
    let sum = this.locks.reduce((a, l) => a + l.n, 0); for (const l of this.locks) {
      if (l.see) { l.gone = 0; if (l.n < s.stack && sum < s.total) { l.t += dt * (up('coil') ? 1.35 : 1) * (1 + .5 * P.ads) / (s.each * (l.n ? .8 : 1)); if (l.t >= 1) { l.t = 0; l.n++; sum++; Snd.play('tick', null, .5 + .12 * l.n); } } } else if ((l.gone += dt) > .45) l.lost = 1;
    } this.locks = this.locks.filter(l => !l.lost && this.can(l.e));
  },
  next(G) { const l = this.locks.filter(l => l.n > 0); if (!l.length) return null; const k = l[this.ix++ % l.length]; if (G.smart.stack > 1) { k.n--; k.t = 0; } return k.e; },
  shoot(P, G, m, base) {
    const c = Game.cam.m, e = this.next(G), a = rnd(2 * PI), r = sqrt(rnd()) * base, f = e ? G.smart.fan * rnd(.5, 1) : r, u = e ? PI * rnd(-.15, 1.15) : a; // locked rounds leave in a spray and then turn; the rest fly straight
    this.launch('player', P.eye(), V.norm(V.add(V.add(P.look(), [c[0], c[1], c[2]], cos(u) * f), [c[3], c[4], c[5]], sin(u) * f * .8)), G, G.dmg, e, V.sub(m, P.eye()));
  },
  launch(own, p, d, G, dmg, e, off, sp) { Game.fire(own, p, d, sp || G.speed, dmg, off, 1, G.block); const b = Game.bullets[Game.bullets.length - 1]; b.smart = 1; b.seek = e; b.age = 0; b.tr = []; b.off = off || [0, 0, 0]; return b; },
  // ---------- in flight ----------
  steer(b, dt) {
    b.age += dt; const me = b.own !== 'player'; b.sp = min(b.sp + dt * (me ? 14 : 45), me ? 34 : 74); const e = b.seek; if (e) {
      const t = me ? Player.at(Player.h * .62) : this.aim(e), q = V.sub(t, b.p), l = V.len(q), w = V.mul(q, 1 / (l || 1)), c = V.dot(w, b.d);
      if (me ? Player.dead || Player.slideT > 0 || Player.cl > .5 : !this.can(e)) b.seek = null; else if (c < -.1 && b.age > .12) b.seek = null;
      else { const turn = (me ? [2.2, 2.8, 3.4][opts.diff] : clamp(2 + b.age * 55, 2, 16)) * dt, a = acos(clamp(c, -1, 1)); b.d = a < turn ? w : V.norm(V.mix(b.d, w, turn / a)); }
    }
    const k = max(0, 1 - b.run / 5), at = V.add(b.p, b.off, k), z = b.tr[b.tr.length - 1]; if (!z || V.dist(z, at) > .28) { b.tr.push(at); if (b.tr.length > 26) b.tr.shift(); }
  },
  end(b) { if (b.tr.length > 1) this.trails.push({ tr: b.tr, me: b.own !== 'player', t: 1 }); if (this.trails.length > 40) this.trails.shift(); },
  step(dt) { for (const t of this.trails) t.t -= dt * 3.4; this.trails = this.trails.filter(t => t.t > 0); this.warn = max(0, this.warn - dt); },
  ribbon(tr, me, a) { const n = tr.length, c = me ? [1, .32, .12] : [.35, .85, 1]; for (let i = 1; i < n; i++) { const k = i / n; GFX.limb(BLEND, tr[i - 1], tr[i], .018 * (k - 1 / n) + .004, .018 * k + .004, c, { e: 1.2 + 3 * k, add: 1, a: a * k * .75 }); } },
  draw() {
    for (const b of Game.bullets) if (b.smart) { const me = b.own !== 'player', tip = V.add(b.p, b.off, max(0, 1 - b.run / 5)); this.ribbon([...b.tr, tip], me, 1); GFX.limb(NOCAST, V.add(tip, b.d, -.09), tip, .012, .005, [.5, .52, .56], { m: MAT.METAL }); GFX.put(BLEND, BALL, xf(...tip), [.16, .16, .16], me ? [1, .4, .15] : [.5, .9, 1], { m: MAT.SOFT, a: .9, e: 4, add: 1 }); if (Fx.lights.length < 10) Fx.lights.push({ p: tip, c: me ? [3, .8, .3] : [.5, 1.8, 2.6], r: 2.6, life: .001, max: 1 }); }
    for (const t of this.trails) this.ribbon(t.tr, t.me, t.t);
  },
  // ---------- on the screen ----------
  hud() {
    const P = Player, G = P.gun && P.G, s = G && G.smart, live = Game.mode === 'play' && !P.dead && !P.veh && !Game.talk && !P.calm, box = $('locks'), on = live && s && P.reloadT <= 0 && !P.sprint; $('cone').style.opacity = on ? .5 : 0;
    if (on) { const r = tan(lerp(s.cone, s.ads, P.ads)) / tan(Game.cam.fov / 2) * innerHeight / 2; $('cone').style.width = $('cone').style.height = r * 2 + 'px'; $('cone').style.margin = -r + 'px'; }
    const L = live && s ? this.locks : []; while (this.els.length < L.length) { const d = document.createElement('div'); d.innerHTML = '<i></i>'; box.append(d); this.els.push(d); }
    this.els.forEach((d, i) => { const l = L[i], q = l && GFX.VP && GFX.project(GFX.VP, this.aim(l.e)); if (!q) { d.style.display = 'none'; return; } const full = l.n > 0, z = clamp(900 / (V.dist(this.aim(l.e), P.eye()) + 6), 26, 84) * (full ? 1 : 1.7 - .7 * l.t); d.style.display = ''; d.className = full ? 'on' : ''; d.style.width = d.style.height = z + 'px'; d.style.transform = `translate(${q[0] * innerWidth - z / 2}px,${q[1] * innerHeight - z / 2}px)`; d.firstChild.textContent = G.smart.stack > 1 ? '●'.repeat(l.n) : ''; });
    $('warn').style.opacity = live && this.warn > 0 ? 1 : 0;
  },
};

LINES.lock = ['Tracking him.', 'I have a lock!', 'Guided rounds going out!', 'Painting the target!'];
class Hunter extends Soldier { // a smart rifle in a soldier's hands: you see the beam and hear the tone, and then you had better move
  constructor(S, x, z, i) { super(S, x, z, i, 'smartr'); Object.assign(this, { kind: 'hunter', hp: 115, lockT: 0, ammo: 24, nades: 0, salvo: 0, col: [.10, .13, .17] }); }
  shoot(dt, blind) {
    this.painting = .15; if (this.ammo <= 0 || Player.dead) return; this.shotT -= dt; if (this.salvo > 0) { if (this.shotT > 0) return; this.shotT = this.G.ecd; this.salvo--; this.ammo--; this.kick = 1; const o = this.muzzle(), d = V.norm(V.sub(this.sees ? Player.at(1) : V.add(this.S.lk.p, [0, 1, 0]), o)), r = [d[2], 0, -d[0]], a = PI * rnd(0, 1); Smart.launch(this, o, V.norm(V.add(V.add(d, r, cos(a) * .42), [0, 1, 0], sin(a) * .35)), this.G, this.G.edmg, this.sees ? Player : null, null, 20); Fx.muzzle(o, d, .7); Snd.play('zip', o, 1.2); this.S.lastBurst = this.S.time; if (!this.salvo) { this.lockT = -.5; this.burst = 0; } return; }
    if (this.sees && !blind && !(Player.cl > .5) && Player.slideT <= 0) { const was = this.lockT; this.lockT += dt / [1.6, 1.15, .85][opts.diff]; if (was <= 0 && this.lockT > 0) this.S.say(this, 'lock'); if (floor(was * 5) !== floor(this.lockT * 5) && this.lockT > 0) Snd.play('tick', null, .35); Smart.warn = .25; if (this.lockT >= 1) { this.salvo = 4; Snd.play('lock', null, .5); } } else this.lockT = max(0, this.lockT - dt * 2);
  }
  update(dt) { super.update(dt); this.painting = max(0, (this.painting || 0) - dt); if (!this.painting && this.lockT > 0) this.lockT = max(0, this.lockT - dt * 1.5); }
  die(...a) { super.die(...a); this.lockT = 0; }
  draw() { super.draw(); if (this.dead || this.lockT <= 0 || !this.sees) return; const o = this.muzzle(), t = Player.at(1.15), k = clamp(this.lockT), q = V.mix(o, t, .97); GFX.limb(BLEND, o, q, .004, .012, [1, .15, .08], { e: 2 + 3 * k, add: 1, a: .25 + .5 * k }); GFX.put(BLEND, BALL, xf(...o), [.2, .2, .2], [1, .2, .1], { m: MAT.SOFT, a: .5 + .5 * k, e: 4, add: 1 }); }
}
FOES.hunter = Hunter;
