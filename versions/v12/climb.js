'use strict';
/* climb.js: vaulting over low things and pulling yourself up onto high ones. Jump while moving at something, or keep jump held in the air. */
const Climb = {
  // what is in a box of half width r around (x, z), between two heights
  hits(x, z, r, y0, y1, glass) { return World.near(x, z, r + .1).filter(s => !s.gone && !s.veil && s.y1 !== undefined && (glass || !s.glass) && x + r > s.x0 && x - r < s.x1 && z + r > s.z0 && z - r < s.z1 && y1 > s.y0 && y0 < s.y1 - .001); },
  under(x, z, y) { let f = World.floorAt(x, z, y); for (const s of World.near(x, z, .2)) if (!s.gone && !s.glass && s.y1 <= y + .06 && s.y1 > f && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) f = s.y1; return f; },
  /* Looks along (f) for an edge between lo and hi above the feet. Over it when the far side is close and not too deep, onto it otherwise */
  find(P, f, lo, hi) {
    const y = P.p[1], at = d => [P.p[0] + f[0] * d, P.p[2] + f[1] * d]; let d0 = 0; for (let d = .30; d < 1.02; d += .08) { const [x, z] = at(d); if (this.hits(x, z, .05, y + lo, y + min(hi, 1.5)).length) { d0 = d; break; } } if (!d0) return null;
    const [ex, ez] = at(d0 + .06), tops = this.hits(ex, ez, .08, y + .1, y + hi + .1).map(s => s.y1).filter(t => t > y + lo && t < y + hi).sort((a, b) => a - b), free = (d, t, r = .27) => { const [x, z] = at(d); return !this.hits(x, z, r, t + .04, t + 1.02).length; };
    for (const t of tops) {
      if (!free(d0 + .12, t) || this.hits(P.p[0], P.p[2], .2, y + .4, t + 1).length) continue; const base = { t, y, d0, f, a: [...P.p], u: 0 };
      for (let d = d0 + .3; d < d0 + 1.5; d += .12) { if (!free(d, t)) break; const [x, z] = at(d), g = max(...[[0, 0], [f[0] * .25, f[1] * .25], [-f[0] * .25, -f[1] * .25]].map(q => this.under(x + q[0], z + q[1], t))); if (g < t - .45) { if (y - g > 4.2 || !World.cellAt(x, z)) return null; return { ...base, d1: d + .08, over: 1, T: t - y < 1.35 ? .46 : .4 + .24 * (t - y) }; } }
      const [x, z] = at(d0 + .42); if (this.under(x, z, t) > t - .12 && free(d0 + .42, t)) return { ...base, d1: d0 + .42, over: 0, T: .32 + .24 * (t - y) };
    } return null;
  },
  start(P, c) { const s = hypot(P.v[0], P.v[2]); P.climb = { ...c, sp: s, low: c.t - c.y < 1.35 }; P.jumpBuf = P.coyote = 0; P.slideT = 0; P.reloadT = 0; P.cook = 0; P.v = [0, 0, 0]; Snd.play('scrape', null, .6); Snd.play('step', null, .5); Game.noise(P.p, 5); },
  step(P, dt) {
    const c = P.climb, u = c.u = min(1, c.u + dt / c.T), k = c.low ? .34 : .62, up = smooth(min(1, u / k)), on = smooth(clamp((u - k * .55) / (1 - k * .55))), d = lerp(0, c.d1, on * (c.over ? 1 : .98) + .0), back = min(0, c.d0 - .34) * up * (1 - on), q = max(0, d) + back; P.p = [c.a[0] + c.f[0] * q, lerp(c.y, c.t + .03, up), c.a[2] + c.f[1] * q]; P.h = 1.05; P.ground = false; P.crouched = true;
    for (const s of this.hits(P.p[0], P.p[2], .3, P.p[1] + .05, P.p[1] + 1.05, 1)) if (s.glass) Game.smash(s, [c.f[0] * 5, 0, c.f[1] * 5]); P.eyeH = damp(P.eyeH, c.low ? .98 : 1.12 - .25 * sin(PI * u), 13, dt); P.dip = damp(P.dip, .05 * sin(PI * u), 10, dt); P.roll = damp(P.roll, (c.low ? -.075 : .03) * sin(PI * u), 10, dt); P.lift = damp(P.lift, 0, 12, dt); P.ads = damp(P.ads, 0, 14, dt); P.bob = damp(P.bob, 0, 9, dt); P.recoil = damp(P.recoil, 0, 9, dt); P.kickZ = damp(P.kickZ, 0, 14, dt); P.bootT -= dt; P.sprint = 0;
    if (u < 1) return; const s = c.over ? max(3.4, min(c.sp, 7)) : min(2, c.sp); P.v = [c.f[0] * s, c.over ? .6 : 0, c.f[1] * s]; P.climb = null; P.ground = !c.over; P.draw = max(P.draw || 0, .35); Snd.play('step', null, .8);
  },
  // called while walking or in the air; true when a climb has begun
  want(P) {
    if (P.climb || P.mech || P.B || P.veh || P.lad || !P.wish) return false; const f = [P.wish[0], P.wish[2]], l = hypot(...f) || 1; f[0] /= l; f[1] /= l; const g = dirOf(P.yaw); if (f[0] * g[0] + f[1] * g[2] < .45) return false; const land = P.ground || P.coyote > 0, c = land ? P.jumpBuf > 0 && this.find(P, f, .5, 2.25) : keys.Space && P.v[1] < 3.6 && this.find(P, f, .3, 1.95); if (!c) return false; this.start(P, c); return true;
  },
};
