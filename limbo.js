'use strict';
/* limbo.js: why dying matters in the story. Somebody upstairs holds you by a few threads. Each death costs one and you go on from the last
   quiet moment; a finished side job ties a new one. With no thread left the next death drops you into limbo: the same place, grey and
   empty, with no weapons. Reach the light before you fade and you are back with your threads; fade, and the dream starts again from its beginning. */
const Limbo = {
  on: 0, left: 3, due: 0, air: 1, shades: [], fog: [.30, .33, .37, .052],
  get max() { return [5, 3, 2][opts.diff]; },
  get uses() { return !!(opts.threads && Game.story && Story.M && !Story.M.stages && !Space.on && !Story.over); }, // the timed way up and the space battle have their own price
  fresh() { this.drop(); this.left = this.max; this.due = 0; },
  died() { // returns what to tell the player
    if (!this.uses) return ['You died in there', 'It is only a dream. Press {ok} to dream it again.'];
    if (this.left > 0) { this.left--; const n = this.left; return ['A thread snaps', `${n ? `${n} left` : 'That was the last one. Next time you fall'}. Press {ok} to be pulled back.`]; }
    this.due = 1; return ['Nothing is holding you', 'Press {ok} to fall.'];
  },
  tie() { if (this.uses && this.left < this.max) { this.left++; Game.later(1.2, () => Game.note('A new thread holds you')); } },
  // ---- down there ----
  fall() {
    this.due = 0; const P = Player, S = Story, a = P.p, s = World.nearestFree(a[0], a[2], a[1]), from = [World.cx(s), World.cy(s), World.cz(s)], want = rnd(80, 105);
    const b = World.flood(from, null, (i, c) => c < 14 ? null : abs(c - want) + rnd(4), 135); if (!b) { this.left = this.max; return false; }
    Object.assign(this, { on: 1, air: 1, t: 0, shades: [], beat: 0, calm: World.level.calm, goal: [World.cx(b.i), World.cy(b.i), World.cz(b.i)], was: { squads: Game.squads, vehicles: Game.vehicles, corpses: Game.corpses, steps: S.steps, si: S.si, jobs: S.jobs, clock: S.clock, flash: P.flash, track: S.track } });
    Game.squads = []; Game.vehicles = []; Game.corpses = []; Game.bullets.length = Game.grenades.length = Game.rockets.length = 0; Game._actors = null; Game.talk = null; Game.slowOn = false; S.radioQ = []; S.jobs = []; S.track = null; S.clock = 0; S.si = 0; World.level.calm = 1;
    S.steps = [{ t: 'Limbo', d: () => `Walk into the light before you fade: ${Math.ceil(this.air * 100)}%`, at: () => [{ p: V.add(this.goal, [0, 1.5, 0]), n: 'The light' }], ok: () => false }]; S.drawn = '';
    const k = b.path[1] || b.path[0], q = [k.x, 0, k.z]; P.reset(from[0], from[2], atan2(-(q[0] - from[0]), -(q[2] - from[2]))); P.p[1] = from[1]; P.wear = S.isMark ? 'mark' : 'crew'; P.grace = 1e9; World.cell = null; World.follow(P, 0, true); Game.fog = [...this.fog];
    for (let i = 0; i < 3; i++) this.shade(); Game.msg('Limbo', 5, 'They only move while you are not looking at them'); Snd.play('growl', null, 1.6); Snd.play('dream', null, 1.3); Snd.pad([41.2, 61.7, 87.3, 116.5], .02); $('subs').textContent = ''; return true;
  },
  shade() { const P = Player.p, g = V.sub(this.goal, P), a = atan2(g[2], g[0]) + rnd(-1.9, 1.9), r = rnd(17, 26); this.shades.push({ p: [P[0] + cos(a) * r, P[1], P[2] + sin(a) * r], s: rnd(9), k: 0, v: rnd(2.5, 3.3) }); },
  update(dt) {
    const P = Player, T = [95, 70, 52][opts.diff]; this.t += dt; this.air -= dt / T; P.hp = maxHp(); P.meter = 0; if ((this.beat -= dt) < 0) { this.beat = lerp(.42, 1.15, clamp(this.air)); Snd.play('heart', null, lerp(1.5, .5, clamp(this.air))); }
    if (this.shades.length < 3 + floor(this.t / 14) && this.shades.length < 7) this.shade(); const f = dirOf(P.yaw, P.pitch), o = P.eye();
    for (const s of [...this.shades]) {
      const d = V.sub(P.at(1.1), V.add(s.p, [0, 1.2, 0])), l = V.len(d), seen = -V.dot(d, f) / l > .88; s.seen = damp(s.seen || 0, seen ? 1 : 0, 10, dt); if (!seen && this.t > 2.5) { s.p = V.add(s.p, V.mul(d, 1 / l), s.v * dt * (l > 30 ? 2.5 : 1)); s.k += dt; } if (l > 5 && l < 9 && !seen && rnd() < dt * .5) Snd.play('growl', s.p, .8);
      if (l < 1.15) { this.air -= [.18, .25, .34][opts.diff]; this.shades.splice(this.shades.indexOf(s), 1); Game.shake(.6); Game.hurtFx = .9; Snd.play('hurt', null, 1); Snd.play('growl', null, 1.8); }
    }
    if (V.dist([P.p[0], 0, P.p[2]], [this.goal[0], 0, this.goal[2]]) < 1.5 && abs(P.p[1] - this.goal[1]) < 2) this.out(1); else if (this.air <= 0) this.out(0);
  },
  drop() { // put back what was there
    if (!this.on) return; const w = this.was, S = Story; this.on = 0; World.level.calm = this.calm; Game.squads = w.squads; Game.vehicles = w.vehicles; Game.corpses = w.corpses; Game._actors = null; S.steps = w.steps; S.si = w.si; S.jobs = w.jobs; S.clock = w.clock; S.track = w.track; S.drawn = ''; Player.flash = w.flash; Player.grace = 0; this.shades = []; this.was = null; if (World.level.theme || S.mood) S.mood(World.level);
  },
  out(won) {
    this.drop(); this.left = this.max; if (won) { Snd.play('chime', null, 1); Game.hurtFx = 0; Player.dead = true; if (War.on) War.ask(); else Story.retry(); Game.msg('Back', 3, 'All your threads hold again'); return; } Snd.play('dream', null, 1.5); Story.kit = this.kit || Story.kit; Story.layer();
  },
  draw() {
    if (!this.on) return; const g = this.goal, T = Game.real, k = .5 + .12 * sin(T * 2); GFX.put(BLEND, BOX, xf(g[0], g[1] + 1.25, g[2], T * .2), [1.1, 2.5, 1.1], [1, .97, .88], { e: 2.2, a: .5 * k, add: 1 }); GFX.put(BLEND, BALL, xf(g[0], g[1] + 1.4, g[2]), [4, 5, 4], [1, .95, .85], { m: MAT.SOFT, e: 2, a: .6 * k, add: 1 }); GFX.put(BLEND, BALL, xf(g[0], g[1] + 12, g[2]), [1.6, 30, 1.6], [1, .95, .85], { m: MAT.SOFT, e: 1.6, a: .5, add: 1 }); glow(V.add(g, [0, 1.8, 0]), [9, 8.6, 7.6], 15);
    for (const s of this.shades) { const p = s.p, w = i => sin(T * 2.3 + s.s + i * .9) * .07 * i / 4, D = [.012, .012, .018], o = { m: MAT.SOFT, a: .9 }; for (let i = 0; i < 9; i++) GFX.put(BLEND, BALL, xf(p[0] + w(8 - i), p[1] + .15 + i * .19, p[2] + w(10 - i)), [.95 - i * .035 + (i === 7 ? .12 : 0), .5, .95 - i * .035], D, o); GFX.put(BLEND, BALL, xf(p[0], p[1] + 2.0, p[2]), [.5, .62, .5], D, { m: MAT.SOFT, a: 1 });
      const d = V.norm(V.sub([Game.cam.m[9], 0, Game.cam.m[11]], [p[0], 0, p[2]])), r = [-d[2], 0, d[0]]; for (const u of [-1, 1]) GFX.put(BLEND, BALL, xf(...V.add(V.add([p[0], p[1] + 2.04, p[2]], d, .24), r, u * .085)), [.07, .05, .07], [.9, .95, 1], { m: MAT.SOFT, e: 2.5, a: .9, add: 1 }); }
  },
  hud() { const e = $('thr'), show = this.uses && !this.on, t = show ? '●'.repeat(this.left) + '○'.repeat(max(0, this.max - this.left)) : ''; if (t !== this.shown) { this.shown = t; e.textContent = t; e.parentElement.hidden = !t; } },
};
