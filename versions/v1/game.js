'use strict';
/* game.js — player, pistol, slow motion, effects, synthesized sound, HUD and the main loop. */

const $ = id => document.getElementById(id);
const opts = { sens: 1, voice: true, ai: false };
try { Object.assign(opts, JSON.parse(localStorage.getItem('deadangle') || '{}')); } catch { }
const saveOpts = () => { try { localStorage.setItem('deadangle', JSON.stringify(opts)); } catch { } };

// ---------- sound: no samples, just shaped noise and tones ----------
const Snd = (() => {
  let ac, out, lp, noise, rev, hum;
  function init() {
    if (ac) { ac.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C();
    const cp = ac.createDynamicsCompressor(); cp.threshold.value = -16; cp.ratio.value = 6; lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; out = ac.createGain(); out.gain.value = .75; out.connect(lp); lp.connect(cp); cp.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = ac.createBuffer(2, ac.sampleRate * 1.1, ac.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / q.length) ** 4; }
    rev = ac.createConvolver(); rev.buffer = ir; const rg = ac.createGain(); rg.gain.value = .35; rev.connect(rg); rg.connect(out);
    hum = ac.createGain(); hum.gain.value = .03; hum.connect(out); for (const f of [49.5, 50.3, 99]) { const o = ac.createOscillator(); o.type = f > 60 ? 'sine' : 'triangle'; o.frequency.value = f; o.connect(hum); o.start(); }
    const n = ac.createBufferSource(); n.buffer = noise; n.loop = true; const nf = ac.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 220; n.connect(nf); nf.connect(hum); n.start();
  }
  // n(type, f0, f1, dur, gain, delay): filtered noise sweep   t(wave, f0, f1, dur, gain, delay): tone sweep
  const SND = {
    pistol: v => [v.n('lowpass', 6500, 500, .16, 1.1), v.n('highpass', 2500, 1800, .05, .6), v.t('sine', 190, 45, .14, 1)],
    rifle: v => [v.n('lowpass', 4200, 380, .13, .75), v.n('bandpass', 1500, 700, .06, .5), v.t('triangle', 150, 50, .09, .55)],
    step: v => [v.n('lowpass', 520, 130, .07, .5), v.t('sine', 85, 50, .06, .25)], impact: v => [v.n('bandpass', 2400, 500, .06, .35)], metal: v => [v.t('triangle', 2100, 1300, .13, .14), v.n('highpass', 4000, 3000, .04, .25)], wood: v => [v.n('bandpass', 900, 300, .07, .6)],
    flesh: v => [v.n('lowpass', 1000, 180, .1, .8), v.t('sine', 120, 60, .08, .4)], whiz: v => [v.n('bandpass', 3800, 900, .11, .4)], glass: v => [v.n('highpass', 3200, 5200, .45, .5), ...[3100, 4300, 5200, 2700].map((f, i) => v.t('triangle', f, f * .9, .25, .07, i * .045))],
    crash: v => [v.n('lowpass', 1500, 90, .4, 1.2), v.t('sine', 95, 32, .38, 1), v.n('bandpass', 2600, 1200, .25, .4, .03)], boom: v => [v.n('lowpass', 2600, 60, 1.4, 1.8), v.t('sine', 100, 22, 1, 1.5), v.n('highpass', 3000, 900, .15, .6)],
    scrape: v => [v.n('bandpass', 500, 900, .28, .5)], clatter: v => [v.t('triangle', 900, 600, .05, .1), v.n('bandpass', 1800, 900, .05, .2)], click: v => [v.n('highpass', 2500, 3500, .03, .35), v.t('square', 900, 500, .02, .06)],
    reload: v => [v.n('highpass', 2200, 3200, .04, .35), v.n('bandpass', 1500, 800, .05, .4, .55), v.n('highpass', 2500, 3500, .04, .5, .95)], radio: v => [v.n('bandpass', 2400, 2400, .07, .22), v.t('square', 1250, 1250, .035, .04)], beep: v => [v.t('sine', 1900, 1900, .05, .16)],
    hurt: v => [v.t('sine', 140, 50, .18, .9), v.n('lowpass', 900, 200, .12, .6)], slowIn: v => [v.t('sine', 320, 38, 1, .7), v.n('lowpass', 2200, 100, .9, .35)], slowOut: v => [v.t('sine', 45, 260, .5, .5), v.n('lowpass', 150, 2400, .45, .3)], heart: v => [v.t('sine', 62, 38, .14, .9), v.t('sine', 55, 34, .16, .7, .26)], hit: v => [v.t('square', 1500, 1200, .03, .06)], kill: v => [v.t('triangle', 700, 350, .12, .16)],
  };
  function play(name, pos, vol = 1) {
    if (!ac || ac.state !== 'running') return; const g = ac.createGain(); let k = vol;
    const raw = ['slowIn', 'slowOut', 'heart', 'hit', 'kill'].includes(name), rate = raw ? 1 : lerp(1, .42, Game.slow);
    if (pos) { const d = V.sub(pos, Player.eye()), l = V.len(d); k *= 1 / (1 + (l / 5) ** 1.5); if (k < .01) return; const p = ac.createStereoPanner(), r = [cos(Player.yaw), -sin(Player.yaw)]; p.pan.value = clamp((d[0] * r[0] + d[2] * r[1]) / (l + .6) * .8, -1, 1); g.connect(p); p.connect(out); if (!raw) p.connect(rev); } else { g.connect(out); if (!raw) g.connect(rev); }
    g.gain.value = k; const now = ac.currentTime + .001, env = (G, dur, dl) => { const a = ac.createGain(); a.gain.setValueAtTime(G, now + dl); a.gain.exponentialRampToValueAtTime(.0008, now + dl + dur); a.connect(g); return a; };
    SND[name]({
      n(type, f0, f1, dur, G, dl = 0) { dur /= rate; dl /= rate; const s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = noise; s.playbackRate.value = rate; f.type = type; f.frequency.setValueAtTime(f0 * rate, now + dl); f.frequency.exponentialRampToValueAtTime(max(30, f1 * rate), now + dl + dur); s.connect(f); f.connect(env(G, dur, dl)); s.start(now + dl, rnd(1)); s.stop(now + dl + dur); },
      t(type, f0, f1, dur, G, dl = 0) { dur /= rate; dl /= rate; const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0 * rate, now + dl); o.frequency.exponentialRampToValueAtTime(max(15, f1 * rate), now + dl + dur); o.connect(env(G, dur, dl)); o.start(now + dl); o.stop(now + dl + dur); },
    });
  }
  let voice = null;
  function speak(text, id, pos) {
    play('radio', pos, 1.3); if (!opts.voice || !window.speechSynthesis) return;
    try {
      if (!voice) { const vs = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)); voice = vs.find(v => /david|mark|guy|male|daniel|alex/i.test(v.name) && !/female/i.test(v.name)) || vs[0]; }
      const u = new SpeechSynthesisUtterance(text); if (voice) u.voice = voice; u.pitch = lerp([.35, .6, .15, .8, .5][id % 5], 0, Game.slow); u.rate = lerp(1.35, .55, Game.slow); u.volume = clamp(1.15 - V.dist(pos, Player.p) / 26, .12, 1);
      if (speechSynthesis.pending) speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch { }
  }
  return { init, play, speak, set slow(s) { if (lp) { lp.frequency.value = 20000 * (.055 ** s); hum.gain.value = .03 + .05 * s; } }, hush() { if (ac) ac.suspend(); try { speechSynthesis.cancel(); } catch { } } };
})();

// ---------- effects ----------
const Fx = (() => {
  const parts = [], decals = [], lights = [], shocks = []; let di = 0;
  const part = (p, v, life, size, col, o = {}) => { if (parts.length < 700) parts.push({ p: [...p], v, life, max: life, size, col, ...o }); };
  const puff = (p, n, col, count, size, a = .5, sp = 1) => { for (let i = 0; i < count; i++) part(p, V.add(V.mul(n, rnd(.3, 1.4) * sp), [rnd(-.5, .5) * sp, rnd(-.2, .5) * sp, rnd(-.5, .5) * sp]), rnd(.5, 1.3), size * rnd(.6, 1.2), col, { soft: 1, a, grow: size * 1.8, drag: 2.5 }); };
  const sparks = (p, n, count, sp = 5) => { for (let i = 0; i < count; i++) part(p, V.add(V.mul(n, rnd(.3, 1) * sp), [rnd(-.5, .5) * sp, rnd(-.2, .6) * sp, rnd(-.5, .5) * sp]), rnd(.12, .45), .012, [1, .62, .22], { spark: 1, g: 9 }); };
  const chips = (p, n, col, count, size = .03, sp = 3) => { for (let i = 0; i < count; i++) part(p, V.add(V.mul(n, rnd(.4, 1.2) * sp), [rnd(-.5, .5) * sp, rnd(0, .7) * sp, rnd(-.5, .5) * sp]), rnd(.7, 1.6), size * rnd(.4, 1.3), col, { chip: 1, g: 11, r: rnd(6), mat: 4 }); };
  function decal(p, n, r, col, prop) {
    const d = { p: V.add(p, n, .003), n, r, col, prop };
    if (prop) { const M = World.propXf(prop), q = V.sub(d.p, [M[9], M[10], M[11]]), inv = v => [0, 3, 6].map(i => v[0] * M[i] + v[1] * M[i + 1] + v[2] * M[i + 2]); d.p = inv(q); d.n = inv(n); }
    decals[di++ % 220] = d;
  }
  const light = (p, c, r, life) => lights.push({ p, c, r, life, max: life });
  const shock = (p, s, k) => shocks.push({ p, t: 0, s, k });
  const TONE = { desk: 'wood', table: 'wood', crate: 'wood', crate2: 'wood', credenza: 'wood', cabinet: 'metal', shelf: 'metal', vending: 'metal', rack: 'metal', copier: 'metal', counter: 'metal', partition: 'impact', couch: 'impact', planter: 'impact', pillar: 'impact' };
  function impact(p, n, s) {
    const prop = s.prop, t = prop ? TONE[prop.k] : 'impact'; Snd.play(t, p, .9);
    if (t === 'metal') { sparks(p, n, 9); puff(p, n, [.4, .4, .4], 1, .08, .3); decal(p, n, .016, [.02, .02, .02], prop); light(V.add(p, n, .1), [2, 1.2, .5], 2, .06); }
    else if (t === 'wood') { chips(p, n, [.40, .26, .14], 7, .035); puff(p, n, [.38, .30, .22], 2, .1, .35); decal(p, n, .022, [.04, .025, .015], prop); }
    else { const c = s === 'ceiling' || !s.prop ? [.55, .54, .50] : [.35, .35, .35]; chips(p, n, c, 5, .025); puff(p, n, c, 3, .13, .5); sparks(p, n, 2, 3); decal(p, n, .024, [.035, .035, .035], prop); }
  }
  function blood(p, d, big) {
    puff(p, V.mul(d, 1), [.20, .010, .008], big ? 10 : 6, .10, .6, 1.7); for (let i = 0; i < (big ? 14 : 7); i++) part(p, V.add(V.mul(d, rnd(.5, 3.5)), [rnd(-1, 1), rnd(-.3, 1.6), rnd(-1, 1)]), rnd(.4, .9), .018, [.22, .01, .008], { chip: 1, g: 10, r: 0 });
    for (const [q, l] of [[V.norm(V.add(d, [rnd(-.2, .2), rnd(-.2, .1), rnd(-.2, .2)])), 3], [V.norm([d[0], -1.3, d[2]]), 3]]) { const h = World.ray(p, q, l); if (h && h.s !== 'ceiling') for (let i = 0; i < (big ? 9 : 5); i++) { const o = V.cross(h.n, V.norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)])); decal(V.add(V.add(p, q, h.t), o, rnd(0, .32)), h.n, rnd(.008, .02 + (big ? .075 : .04) * rnd()), [.16, .008, .006], h.s.prop); } }
  }
  function muzzle(p, d, big) { light(V.add(p, d, .15), big ? [9, 6, 3] : [6, 4, 2], 8, .05); if (big) { for (let i = 0; i < 3; i++) part(V.add(p, d, .06 + i * .09), V.mul(d, 1), .035, .16 - i * .035, [1, .68, .3], { soft: 1, a: .9, e: 7, add: 1 }); puff(V.add(p, d, .1), d, [.5, .5, .5], 1, .06, .16); } }
  // Called as something starts to fall: whoever is underneath gets hit by it
  function shove(p) {
    Snd.play('scrape', [p.x, .5, p.z], 1); const b = p.box, within = (q, e) => q[0] > b.x0 - e && q[0] < b.x1 + e && q[2] > b.z0 - e && q[2] < b.z1 + e;
    if (p.act !== 'topple') return; if (within(Player.p, .2) && Player.p[1] < 1) Game.hurtPlayer(18, [p.x, 0, p.z], true);
    for (const e of Game.foes()) if (within(e.p, .1)) e.hurt(120, [p.dir[0], -.2, p.dir[1]], 'body', 3);
  }
  function thud(p) {
    const b = p.box, c = [(b.x0 + b.x1) / 2, .1, (b.z0 + b.z1) / 2], heavy = p.act === 'topple'; Snd.play('crash', c, heavy ? 1.3 : .8); World.kickLoose(c, 2, 4); Game.noise(c, 14);
    for (let i = 0; i < (heavy ? 12 : 6); i++) puff([rnd(b.x0, b.x1), .08, rnd(b.z0, b.z1)], [rnd(-1, 1), .1, rnd(-1, 1)], [.42, .40, .36], 1, .25, .35);
    const pd = V.dist(c, Player.p); Game.shake(clamp((heavy ? .5 : .25) - pd * .04));
    if (p.k === 'cabinet') for (let i = 0; i < 16; i++) part([rnd(b.x0, b.x1), rnd(.5, 1.1), rnd(b.z0, b.z1)], [rnd(-2, 2), rnd(1, 3.5), rnd(-2, 2)], rnd(2, 5), .2, [.62, .61, .56], { chip: 1, paper: 1, g: 2.2, drag: 1.6, r: rnd(6) });
    if (p.k === 'vending') { sparks([b.x0, .6, (b.z0 + b.z1) / 2], [-1, .4, 0], 24, 5); chips(c, [0, 1, 0], [.5, .7, .9], 18, .04, 4); Snd.play('glass', c); }
  }
  function boom(p) {
    Snd.play('boom', p, 2.6); light(V.add(p, [0, .5, 0]), [60, 34, 14], 15, .35); shock(V.add(p, [0, .4, 0]), 5, 1.2); for (let i = 0; i < 9; i++) part(p, [rnd(-3, 3), rnd(0, 4), rnd(-3, 3)], rnd(.15, .35), rnd(.5, 1), [1, .5, .15], { soft: 1, a: .9, e: 6, add: 1, grow: 3, drag: 4 });
    puff(p, [0, 1, 0], [.16, .15, .14], 18, .7, .75, 2.6); sparks(p, [0, 1, 0], 45, 10); chips(p, [0, 1, 0], [.2, .19, .18], 25, .05, 7); for (let i = 0; i < 10; i++) decal([p[0] + rnd(-.6, .6), .004, p[2] + rnd(-.6, .6)], [0, 1, 0], rnd(.15, .5), [.02, .02, .02]);
  }
  function update(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i]; q.life -= dt; if (q.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
      if (q.g) q.v[1] -= q.g * dt; if (q.drag) q.v = V.mul(q.v, exp(-q.drag * dt)); q.p = V.add(q.p, q.v, dt); if (q.p[1] < .01) { q.p[1] = .01; q.v = [q.v[0] * .4, q.v[1] * -.3, q.v[2] * .4]; if (q.r) q.rest = 1; } if (q.p[1] > MAP.h) q.p[1] = MAP.h;
    }
    for (const a of [lights]) for (let i = a.length - 1; i >= 0; i--) if ((a[i].life -= dt) <= 0) a.splice(i, 1); for (let i = shocks.length - 1; i >= 0; i--) if ((shocks[i].t += dt * 2.4) >= 1) shocks.splice(i, 1);
  }
  function draw() {
    const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    for (const q of parts) {
      const k = q.life / q.max;
      if (q.soft) { const s = (q.size + (q.grow || 0) * (1 - k)) * 2; GFX.put(BLEND, BALL, [...I, ...q.p], [s, s, s], q.col, { m: MAT.SOFT, a: q.a * k, e: q.e || 0, add: q.add || 0 }); }
      else if (q.spark) GFX.limb(NOCAST, q.p, V.add(q.p, q.v, .018), q.size * .6, q.size * .2, q.col, { e: 6 * k });
      else if (q.paper) GFX.put(SOLID, BOX, xf(...q.p, q.r + (q.rest ? 0 : q.life * 2), q.rest ? 0 : sin(q.life * 6 + q.r) * .9, q.rest ? 0 : cos(q.life * 5) * .6), [.21, .004, .29], q.col);
      else { const s = q.size * min(1, k * 4); GFX.put(SOLID, BOX, xf(...q.p, q.r + q.life * 9 * (q.rest ? 0 : 1), q.r * 2, 0), [s, s * .5, s * 1.5], q.col, { m: q.mat || 0 }); }
    }
    for (const d of decals) { if (!d) continue; let { p, n } = d; if (d.prop) { if (d.prop.gone) continue; const M = World.propXf(d.prop); p = xfPt(M, p); n = V.sub(xfPt(M, d.n), [M[9], M[10], M[11]]); } GFX.limb(NOCAST, V.add(p, n, -.002), V.add(p, n, .002), d.r, d.r, d.col); }
  }
  const clear = () => { parts.length = decals.length = lights.length = shocks.length = 0; di = 0; };
  return { part, puff, sparks, chips, decal, light, shock, impact, blood, muzzle, shove, thud, boom, update, draw, clear, clatter: l => Snd.play('clatter', [l.x, l.y, l.z], clamp(abs(l.v[1]) * .12)), lights, shocks };
})();

// ---------- player ----------
const keys = {}, mouse = { dx: 0, dy: 0, fire: false, aim: false, edge: 0 };
const Player = {
  reset() {
    const [x, z, yaw] = MAP.playerStart; Object.assign(this, { p: [x, 0, z], v: [0, 0, 0], r: .3, h: 1.75, eyeH: 1.6, yaw, pitch: 0, hp: 100, dead: false, deadT: 0, hurtT: 9, ammo: 15, reloadT: 0, cool: 0, crouched: false, slideT: 0, slideD: null, ground: true, meter: 1, flash: false, bobT: 0, bob: 0, recoil: 0, slideBack: 0, kickZ: 0, ads: 0, sway: [0, 0], lift: 0, dip: 0, land: 0, roll: 0, sprint: 0, coyote: 0, jumpBuf: 0, behindFlip: false, dryT: 0, kicked: new Set() });
  },
  eye() { return [this.p[0], this.p[1] + this.eyeH, this.p[2]]; },
  update(dt, wdt) { // dt: the player's own clock (slowed less than the world's)
    const P = this; P.hurtT += dt; P.cool -= dt; if (P.dead) { P.deadT += dt; P.eyeH = damp(P.eyeH, .22, 5, dt); P.roll = damp(P.roll, .9, 4, dt); P.v = [damp(P.v[0], 0, 5, dt), P.v[1] - 16 * dt, damp(P.v[2], 0, 5, dt)]; World.moveBody(P, dt, () => false); return; }
    if (P.hurtT > 5) P.hp = min(100, P.hp + 13 * dt);
    const fx = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), rx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), l = hypot(fx, rx) || 1, f = dirOf(P.yaw), w = [(f[0] * fx + cos(P.yaw) * rx) / l, (f[2] * fx - sin(P.yaw) * rx) / l];
    const wantC = !!keys.KeyC, sp = hypot(P.v[0], P.v[2]); P.coyote = P.ground ? .1 : P.coyote - dt; P.jumpBuf -= dt;
    P.sprint = keys.ShiftLeft && fx > 0 && !wantC && !mouse.aim && P.ground && P.slideT <= 0 ? 1 : P.ground ? 0 : P.sprint;
    if (wantC && !P.cHeld && P.ground && sp > 5.2) { P.slideT = .95; P.slideD = [P.v[0] / sp, P.v[2] / sp]; P.kicked.clear(); Snd.play('scrape', null, .7); Game.noise(P.p, 8); } P.cHeld = wantC;
    const tall = !wantC && P.slideT <= 0; if (tall) { if (P.h < 1.75 && !World.roof(P, 1.75)) P.h = 1.75; } else P.h = 1.05; P.crouched = P.h < 1.5;
    if (P.slideT > 0) {
      P.slideT -= dt; const k = P.slideT / .95, s = 3 + 6.6 * k; P.v[0] = P.slideD[0] * s; P.v[2] = P.slideD[1] * s; if (!P.ground) P.slideT = min(P.slideT, .2); if (P.hit > 4) { P.slideT = 0; Game.shake(.25); } if (rnd() < .5) Fx.puff([P.p[0], .05, P.p[2]], [0, .3, 0], [.4, .38, .35], 1, .1, .18);
      World.kickLoose(P.p, 1.1, 4); if (s > 4.2) for (const e of Game.foes()) if (!P.kicked.has(e) && d2(e.p, P.p) < 1.05) { P.kicked.add(e); e.hurt(130, V.norm([P.slideD[0], .35, P.slideD[1]]), 'leg', 4.6); Snd.play('flesh', null, 1.4); Game.shake(.4); Game.mark(true); }
    } else {
      const top = P.sprint ? 7 : P.crouched ? 2.3 : mouse.aim ? 2.9 : 4.5, acc = P.ground ? 13 : 2.6, go = fx || rx; if (P.ground || go) { P.v[0] = damp(P.v[0], go ? w[0] * (P.ground ? top : max(top, sp)) : 0, acc, dt); P.v[2] = damp(P.v[2], go ? w[1] * (P.ground ? top : max(top, sp)) : 0, acc, dt); }
    }
    if (P.jumpBuf > 0 && P.coyote > 0 && !World.roof(P, P.h + .2)) { P.v[1] = 6.1; P.coyote = P.jumpBuf = 0; P.slideT = 0; Snd.play('step', null, .6); } P.v[1] -= 16.5 * dt; P.hit = 0; P.land = 0;
    World.moveBody(P, dt, s => { if (sp > 4 || !P.ground || P.p[1] > .5) { Game.smash(s, P.v); return true; } return false; });
    if (P.land < -4) { P.dip = min(.22, -P.land * .022); Snd.play('step', null, 1); Game.noise(P.p, 7); } P.dip = damp(P.dip, 0, 9, dt); P.lift = damp(P.lift, 0, 12, dt);
    P.eyeH = damp(P.eyeH, (P.slideT > 0 ? .62 : P.h - .15), 13, dt); P.bob = damp(P.bob, P.ground && P.slideT <= 0 ? min(1, sp / 6) : 0, 9, dt); const b0 = P.bobT; P.bobT += sp * dt * (P.sprint ? 1.25 : 1.6);
    if (floor(b0 / PI) !== floor(P.bobT / PI) && P.ground && P.slideT <= 0 && sp > 1) { Snd.play('step', null, P.sprint ? .6 : P.crouched ? .12 : .32); if (!P.crouched) Game.noise(P.p, P.sprint ? 9 : 4.5); World.kickLoose(P.p, .55, sp * .7, 0); }
    P.roll = damp(P.roll, (P.slideT > 0 ? .07 : 0) - rx * .012, 8, dt); P.ads = damp(P.ads, mouse.aim && P.reloadT <= 0 && !P.sprint ? 1 : 0, 14, dt); P.recoil = damp(P.recoil, 0, 9, dt); P.kickZ = damp(P.kickZ, 0, 14, dt); P.slideBack = max(0, P.slideBack - dt * 9);
    P.behindFlip = World.props.some(q => q.act === 'flip' && q.state && hypot(q.x - P.p[0], q.z - P.p[2]) < 1.5);
    if (P.reloadT > 0) { const o = P.reloadT; P.reloadT -= dt; if (o > .62 && P.reloadT <= .62) Snd.play('click', null, 1); if (P.reloadT <= 0) { P.ammo = P.ammo > 0 ? 16 : 15; Snd.play('click', null, 1.2); P.slideBack = P.slideBack > 0 ? 1 : 0; } }
    if (mouse.fire) { if (P.cool <= 0 && P.reloadT <= 0) { mouse.fire = false; P.ammo > 0 ? P.shoot() : (Snd.play('click'), P.cool = .2, P.reload()); } else if (P.cool < -.2 || P.reloadT > 0) mouse.fire = false; }
  },
  reload() { if (this.reloadT <= 0 && this.ammo < 16 && !this.dead) { this.reloadT = 1.25; Snd.play('click', null, .9); } },
  shoot() {
    const P = this; P.ammo--; P.cool = .13; const sp = lerp(.013 + hypot(P.v[0], P.v[2]) * .0022, .0018, P.ads) * (P.crouched ? .7 : 1), d = V.norm(V.add(dirOf(P.yaw, P.pitch), [rnd(-sp, sp), rnd(-sp, sp), rnd(-sp, sp)])), m = xfPt(Game.cam.m, [lerp(.15, 0, P.ads), -.1, -.62]);
    Game.fire('player', P.eye(), d, 130, 36, V.sub(m, P.eye())); Fx.light(m, [9, 6, 3], 9, .05); Fx.puff(m, d, [.5, .5, .5], 1, .04, .14); Game.flashT = .035; Snd.play('pistol', null, .85); P.recoil += lerp(.035, .022, P.ads); P.pitch = min(1.5, P.pitch + .006); P.yaw += rnd(-.004, .004); P.kickZ = 1; P.slideBack = 1; Game.shake(.05); Game.noise(P.p, 40, true);
    const e = xfPt(Game.cam.m, [lerp(.17, .02, P.ads), -.09, -.4]), r = [cos(P.yaw), 0, -sin(P.yaw)]; Fx.part(e, V.add(V.add(V.mul(r, rnd(1.2, 2)), P.v), [0, rnd(1.4, 2.2), 0]), 2.5, .022, [.75, .52, .18], { chip: 1, g: 11, r: rnd(6), mat: 5 });
  },
  interact() { const t = this.target(); if (!t) return; if (World.shove(t.p, t.dir)) { Fx.shove(t.p); Game.shake(.12); this.kickZ = .8; } },
  target() { // what the E key would grab
    const f = dirOf(this.yaw); let b = null; for (const p of World.props) {
      if (!p.act || p.state) continue; const x = clamp(this.p[0], p.box.x0, p.box.x1) - this.p[0], z = clamp(this.p[2], p.box.z0, p.box.z1) - this.p[2], d = hypot(x, z), q = V.norm([p.x - this.p[0], 0, p.z - this.p[2]]); if (d > 1.25 || q[0] * f[0] + q[2] * f[2] < .45) continue;
      const dir = World.shoveDir(p, p.x + f[0] * 5, p.z + f[2] * 5); if (!dir || dir[0] * f[0] + dir[1] * f[2] < -.35) continue; if (!b || d < b.d) b = { p, dir, d };
    } return b;
  },
  camera() { const P = this, b = P.bob * (1 - P.ads * .7), e = P.eye(), s = Game.trauma ** 2, t = Game.real * 31; e[1] += -P.lift - P.dip + sin(P.bobT * 2) * .022 * b; const m = xf(...e, P.yaw + sin(t * 1.1) * s * .05, P.pitch + P.recoil + sin(t * 1.3 + 2) * s * .05, P.roll + sin(P.bobT) * .004 * b + sin(t * .9 + 4) * s * .06); return { m, fov: lerp(1.28, .98, P.ads) + .09 * clamp((hypot(P.v[0], P.v[2]) - 5) / 3) + .06 * Game.slow }; },

  // Pistol and gloved hand, built in camera space
  drawGun(cam, dt) {
    const P = this; if (P.dead) return; P.sway = [damp(P.sway[0], clamp(mouse.sx * .0016, -.06, .06), 10, dt), damp(P.sway[1], clamp(mouse.sy * .0016, -.05, .05), 10, dt)]; P.run = damp(P.run || 0, P.sprint && P.ground ? 1 : 0, 9, dt); P.sl = damp(P.sl || 0, P.slideT > 0 ? 1 : 0, 10, dt);
    const a = P.ads, b = P.bob * (1 - a * .85), R = P.reloadT > 0 ? sin(PI * clamp(1 - P.reloadT / 1.25) ** .8) : 0, r = P.run, t = Game.real;
    const M = xfMul(cam.m, xf(lerp(.145, 0, a) + sin(P.bobT) * .013 * b - P.sway[0] * .5 - r * .04, lerp(-.135, -.0525, a) - abs(cos(P.bobT)) * .014 * b + P.sway[1] * .4 - r * .05 + R * .035 + sin(t * 1.4) * .0015, lerp(-.46, -.40, a) + P.kickZ * .05, P.sway[0] * 1.2 + r * .55 + R * .35, P.kickZ * .17 * (1 - a * .4) - r * .35 + R * .32 - P.sway[1], P.sl * .35 + R * -.45 + P.sway[0] * .8));
    const put = (m, x, y, z, sx, sy, sz, c, o, p = 0) => GFX.put(VIEW, m, xfMul(M, xf(x, y, z, 0, p, 0)), [sx, sy, sz], c, o), limb = (A, B, r1, r2, c, o) => GFX.limb(VIEW, xfPt(M, A), xfPt(M, B), r1, r2, c, o), ball = (A, r, c, o) => put(BALL, ...A, r * 2, r * 2, r * 2, c, o);
    const st = { m: MAT.METAL }, poly = { m: MAT.PAINT }, dk = [.055, .057, .062], sb = P.ammo <= 0 && P.reloadT < .1 ? .032 : P.slideBack * .034;
    put(BOX, 0, .030, -.030 + sb, .0265, .030, .185, [.12, .125, .135], st); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) put(BOX, s * .0133, .030, .036 + i * .0048 + sb, .0012, .022, .002, [.02, .02, .02]);
    put(BOX, .0125, .037, -.02 + sb, .003, .012, .036, [.03, .03, .03]); put(CYL, 0, .030, -.112, .014, .05, .014, [.16, .15, .14], st, PI / 2); put(BOX, 0, .048, -.112 + sb, .0035, .007, .007, [.05, .05, .05]); put(BALL, 0, .049, -.1075 + sb, .003, .003, .002, [.3, 1, .4], { e: 1.6 });
    for (const s of [-1, 1]) { put(BOX, s * .0075, .048, .052 + sb, .007, .007, .008, [.04, .04, .04]); put(BALL, s * .0075, .049, .0565 + sb, .0028, .0028, .002, [.3, 1, .4], { e: 1.2 }); }
    put(BOX, 0, .008, -.028, .024, .018, .165, dk, poly); put(BOX, 0, -.002, -.085, .018, .006, .04, [.03, .03, .03], poly); put(BOX, 0, -.044, .048, .0265, .095, .044, dk, poly, .24); put(BOX, 0, -.091, .060, .028, .008, .048, [.03, .03, .03], poly, .24); put(BOX, 0, -.026, -.004, .008, .004, .05, dk, poly); put(BOX, 0, -.012, -.030, .008, .03, .004, dk, poly); put(BOX, 0, -.010, .002, .005, .02, .005, [.02, .02, .02], st, -.3); put(BOX, 0, .034, .068 + sb * .3, .008, .016, .008, [.03, .03, .03], st);
    const gl = [.070, .072, .066], sk = [.52, .33, .23], g = { m: MAT.CLOTH }; // fingerless glove
    put(RBOX, .010, -.040, .080, .048, .084, .046, gl, g, .22); put(RBOX, .026, -.034, .058, .020, .076, .052, gl, g, .22); put(RBOX, .033, -.026, .046, .010, .05, .022, [.03, .03, .03], poly, .22);
    for (let i = 0; i < 3; i++) { const y = -.026 - i * .0205, z = i * .004, A = [.027, y, .040 + z], B = [.021, y - .001, .012 + z], C = [.000, y - .001, .008 + z], D = [-.019, y, .022 + z], rr = .0098 - i * .0005; limb(A, B, rr + .001, rr, gl, g); ball(B, rr, gl, g); limb(B, C, rr, rr * .97, sk); ball(C, rr * .97, sk); limb(C, D, rr * .97, rr * .88, sk); ball(D, rr * .88, sk); }
    { const A = [.026, -.006, .046], B = [.021, -.004, .010], C = P.cool > 0 ? [.004, -.011, -.004] : [.005, -.010, -.010]; limb(A, B, .0105, .0095, gl, g); ball(B, .0095, sk); limb(B, C, .0095, .0082, sk); ball(C, .0082, sk); }
    { const A = [-.010, -.012, .078], B = [-.020, .002, .048], C = [-.020, .006, .016]; limb(A, B, .0125, .0108, gl, g); ball(B, .0108, sk); limb(B, C, .0108, .0088, sk); ball(C, .0088, sk); }
    limb([.012, -.052, .098], [.030, -.085, .16], .029, .031, gl, g); put(RBOX, .030, -.082, .155, .068, .03, .066, [.03, .03, .03], poly, .5); limb([.030, -.085, .155], [.10, -.20, .42], .036, .052, [.13, .14, .15], g);
    if (P.reloadT > 0) { // left hand swaps the magazine
      const k = 1 - P.reloadT / 1.25, out = smooth(k / .3), inn = smooth((k - .42) / .25), away = smooth((k - .74) / .26), mag = (y, z, al) => { put(BOX, 0, -.05 + y, .05 + z, .019, .088, .032, [.15, .15, .16], st, .24); put(BOX, 0, -.094 + y, .061 + z, .026, .009, .042, dk, poly, .24); };
      if (k < .4) mag(-out * .35, out * .09); else { const y = -(1 - inn) * .22, h = [-.005 - away * .12, -.115 + y - away * .18, .07 + away * .05]; if (k < .8) mag(y, (1 - inn) * .05); put(RBOX, h[0], h[1], h[2], .075, .035, .07, gl, g); for (let i = 0; i < 4; i++) limb([h[0] + .034, h[1] + .006, h[2] - .027 + i * .018], [h[0] + .022, h[1] + .034, h[2] - .027 + i * .018], .0088, .0078, i < 3 ? sk : gl); limb([h[0] - .03, h[1] + .004, h[2]], [h[0] - .022, h[1] + .036, h[2] - .01], .0105, .009, sk); limb([h[0] - .01, h[1] - .01, h[2] + .02], [h[0] - .14, h[1] - .18, h[2] + .2], .032, .05, [.13, .14, .15], g); }
    }
    if (Game.flashT > 0) { const s = rnd(.8, 1.2), o = { m: MAT.SOFT, a: .95, e: 9, add: 1 }, q = (z, r) => GFX.put(BLEND, BALL, xfMul(M, xf(0, .03, z)), [r * s, r * s, r * s * 1.5], [1, .66, .28], o); q(-.16, .07); q(-.22, .05); q(-.15, .16); }
  },
};

// ---------- game ----------
const Game = {
  mode: 'menu', time: 0, real: 0, slow: 0, slowOn: false, trauma: 0, cam: { m: xf(0, 1.6, 0), fov: 1.2 }, squad: null, corpses: [], bullets: [], grenades: [], wave: 0, kills: 0, nextT: 0, flashT: 0, hurtFx: 0, dmgDir: null,
  foes() { return this.squad ? this.squad.alive.filter(e => !e.dead) : []; },
  start() {
    World.build(); Fx.clear(); Player.reset(); Object.assign(this, { squad: null, corpses: [], bullets: [], grenades: [], wave: 0, kills: 0, nextT: 1.5, slow: 0, slowOn: false, trauma: 0, hurtFx: 0, time: 0 }); this.msg('', 0); $('subs').textContent = '';
  },
  spawnWave() {
    this.wave++; const n = min(2 + this.wave, 6), eye = Player.eye(), opts_ = [];
    MAP.rooms.forEach(r => { const c = []; for (let t = 0; t < 60 && c.length < n; t++) { const x = rnd(r[0] + .8, r[2] - .8), z = rnd(r[1] + .8, r[3] - .8); if (World.walk[World.ci(x, z)] || c.some(q => hypot(q[0] - x, q[1] - z) < 1) || World.los(eye, [x, 1.5, z])) continue; c.push([x, z]); } if (c.length === n) opts_.push({ c, d: hypot(c[0][0] - Player.p[0], c[0][1] - Player.p[2]) }); });
    opts_.sort((a, b) => b.d - a.d); if (!opts_.length) { this.wave--; this.nextT = 1; return; } this.tidy(); this.squad = new Squad(pick(opts_.slice(0, 3)).c); this.msg(`Squad ${this.wave}`, 2.6, `${n} soldiers are searching for you`);
  },
  // Between squads the furniture puts itself back, but only where you aren't looking.
  tidy() { for (const p of [...World.props, ...World.broken]) { if (!p.state && !p.gone) continue; if (hypot(p.x - Player.p[0], p.z - Player.p[2]) < 4 || [.4, 1.3].some(y => World.los(Player.eye(), [p.x, y, p.z]))) continue; World.restore(p); } },
  onContact() { if (this.mode === 'play') Snd.play('radio', null, 1.5); }, onKill(e) { this.kills++; this.corpses.push(e); if (this.corpses.length > 9) this.corpses.shift(); },
  say(e, text) { const s = $('subs'), d = document.createElement('div'), far = V.dist(e.p, Player.p); d.innerHTML = `<b>${['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot'][e.id % 6]}</b> `; d.append(text); s.append(d); while (s.children.length > 3) s.firstChild.remove(); setTimeout(() => d.remove(), 2600); if (far < 30) Snd.speak(text, e.id, e.p); },
  noise(p, r, loud) { if (this.squad) this.squad.hear(p, r, loud); }, shake(a) { this.trauma = min(1, this.trauma + a); },
  fire(own, p, d, sp, dmg, off) { this.bullets.push({ own, p: [...p], d, sp, dmg, off: off || [0, 0, 0], run: 0, near: new Set() }); if (own !== 'player') { Fx.muzzle(p, d, 1); Snd.play('rifle', p, 1.25); } },
  grenade(p, v) { this.grenades.push({ p, v, t: 2.5, spin: 0, beep: 0 }); Snd.play('click', p, 2); },
  smash(s, v) { if (!World.breakGlass(s)) return; const c = [(s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, (s.z0 + s.z1) / 2]; Snd.play('glass', c, 1.5); for (let i = 0; i < 46; i++) Fx.part([rnd(s.x0, s.x1), rnd(s.y0, s.y1), rnd(s.z0, s.z1)], [v[0] * rnd(.05, .4) + rnd(-1, 1), rnd(-.5, 1.4), v[2] * rnd(.05, .4) + rnd(-1, 1)], rnd(1, 3), rnd(.02, .07), [.55, .72, .74], { chip: 1, g: 11, r: rnd(.1, 6) }); this.noise(c, 16); },
  mark(kill) { const m = $('mark'); m.className = ''; void m.offsetWidth; m.className = kill ? 'kill' : 'hit'; Snd.play(kill ? 'kill' : 'hit'); },
  hurtPlayer(n, from, shove) {
    const P = Player; if (P.dead || this.mode !== 'play') return; P.hp -= n; P.hurtT = 0; this.hurtFx = min(1, this.hurtFx + n * .03); this.shake(.12 + n * .012); Snd.play('hurt', null, .8); this.dmgDir = { p: [...from], t: 1 };
    if (shove) { const d = V.norm([P.p[0] - from[0], 0, P.p[2] - from[2]]); P.v[0] += d[0] * 4; P.v[2] += d[2] * 4; } if (P.hp <= 0) { P.hp = 0; P.dead = true; this.slowOn = false; mouse.fire = mouse.aim = false; this.msg('You were outmaneuvered', 1e9, `Reached squad ${this.wave}, ${this.kills} down. Press Enter to try again.`); }
  },
  msg(t, dur, sub = '') { $('msg').innerHTML = ''; if (t) { const a = document.createElement('div'), b = document.createElement('small'); a.textContent = t; b.textContent = sub; $('msg').append(a, b); } $('msg').style.opacity = t ? 1 : 0; this.msgT = dur; },
  explode(g) {
    Fx.boom(g.p); this.shake(clamp(1.1 - V.dist(g.p, Player.p) * .07)); this.noise(g.p, 40); const c = V.add(g.p, [0, .35, 0]); World.kickLoose(g.p, 5, 11);
    for (const s of [...World.solids]) if (s.glass && hypot((s.x0 + s.x1) / 2 - c[0], (s.z0 + s.z1) / 2 - c[2]) < 5) this.smash(s, [rnd(-6, 6), 0, rnd(-6, 6)]);
    for (const e of this.foes()) { const d = V.dist(e.J.pe, c); if (d < 5 && World.los(c, e.J.ne)) e.hurt(170 * (1 - d / 5), V.norm(V.add(V.sub(e.J.pe, c), [0, 1, 0])), 'body', 8); }
    const d = V.dist(Player.eye(), c); if (d < 5.5 && (World.los(c, Player.eye()) || World.los(c, V.add(Player.p, [0, .4, 0])))) this.hurtPlayer(115 * (1 - d / 5.5), g.p, true);
    for (const p of World.props) if (p.act && !p.state && hypot(p.x - c[0], p.z - c[2]) < 2.8) { const dir = World.shoveDir(p, p.x * 2 - c[0], p.z * 2 - c[2]); if (dir && World.shove(p, dir)) Fx.shove(p); }
  },
  stepBullets(dt) {
    const B = this.bullets; for (let i = B.length - 1; i >= 0; i--) {
      const b = B[i]; let left = b.sp * dt, dead = false, guard = 0;
      while (left > 0 && !dead && guard++ < 5) {
        const h = World.ray(b.p, b.d, left, { glass: 1 }); let t = h ? h.t : left, hit = h, who = null, part;
        if (b.own === 'player') for (const e of this.foes()) { const q = e.hitTest(b.p, b.d, t); if (q) { t = q.t; who = e; part = q.part; } else if (!b.near.has(e)) { const r = V.sub(e.J.ne, b.p), k = V.dot(r, b.d); if (k > 0 && k < left && V.len(V.sub(r, V.mul(b.d, k))) < 1.1) { b.near.add(e); e.supp = min(1.6, e.supp + .42); } } }
        else if (!Player.dead) { const P = Player; for (const y of [P.eyeH - .02, P.eyeH * .62, P.eyeH * .28]) { const c = [P.p[0], P.p[1] + y, P.p[2]], r = V.sub(c, b.p), k = V.dot(r, b.d), m = V.len(V.sub(r, V.mul(b.d, k))); if (k > 0 && k < t && m < .23) { t = k; who = P; } else if (k > 0 && k < left && m < 1.3 && !b.near.size) { b.near.add(P); Snd.play('whiz', V.add(b.p, b.d, k), 1.2); this.shake(.04); } } }
        for (const l of World.loose) { const r = [l.x - b.p[0], l.y + .12 - b.p[1], l.z - b.p[2]], k = V.dot(r, b.d); if (k > 0 && k < t && V.len(V.sub(r, V.mul(b.d, k))) < (l.kind === 'monitor' ? .24 : l.kind === 'chair' ? 0 : .08)) { l.on = null; l.sleep = 0; l.v = [b.d[0] * 3 + rnd(-1, 1), rnd(1.5, 3), b.d[2] * 3 + rnd(-1, 1)]; l.w = [rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)]; if (l.kind === 'monitor' && !l.dead) { l.dead = 1; Fx.sparks([l.x, l.y + .25, l.z], [0, 1, 0], 12, 4); Snd.play('glass', [l.x, l.y, l.z], .5); } } }
        const at = V.add(b.p, b.d, t);
        if (who === Player) { this.hurtPlayer(b.dmg, V.add(b.p, b.d, -3)); dead = true; }
        else if (who) { const dm = part === 'head' ? 130 : part === 'body' ? b.dmg : b.dmg * .65; Fx.blood(at, b.d, part === 'head'); Snd.play('flesh', at, 1.4); who.hurt(dm, b.d, part); this.mark(who.dead); dead = true; }
        else if (hit) {
          if (hit.s.glass) { this.smash(hit.s, V.mul(b.d, 9)); b.p = at; left -= t; continue; }
          Fx.impact(at, hit.n, hit.s); const p = hit.s.prop; if (p && p.act === 'flip' && p.state && --p.hp <= 0) { const c = [(p.box.x0 + p.box.x1) / 2, .5, (p.box.z0 + p.box.z1) / 2]; for (let q = 0; q < 34; q++) Fx.chips([rnd(p.box.x0, p.box.x1), rnd(.1, .9), rnd(p.box.z0, p.box.z1)], b.d, [.40, .25, .13], 1, .12, 3.5); Fx.puff(c, b.d, [.4, .32, .25], 8, .3, .5); Snd.play('crash', c, 1); p.gone = 1; World.breakProp(p); } dead = true;
        }
        if (!dead) { b.p = at; b.run += t; left = 0; }
      }
      if (dead || b.run > 70) B.splice(i, 1);
    }
  },
  stepGrenades(dt) {
    const G = this.grenades; for (let i = G.length - 1; i >= 0; i--) {
      const g = G[i]; g.t -= dt; g.spin += dt * V.len(g.v) * 3; g.v[1] -= 12 * dt; const l = V.len(g.v) * dt; if (l > 1e-5) { const d = V.norm(g.v), h = World.ray(g.p, d, l + .05, { glass: 1 }); if (h && h.s.glass) this.smash(h.s, g.v); else if (h) { const k = V.dot(g.v, h.n); if (k < -1) Snd.play('metal', g.p, 1); g.v = V.mul(V.add(g.v, h.n, -1.42 * k), .72); } else g.p = V.add(g.p, g.v, dt); if (g.p[1] < .05) g.p[1] = .05; }
      if ((g.beep -= dt) < 0) { g.beep = max(.07, g.t * .16); Snd.play('beep', g.p, 1.6); g.lit = .06; } g.lit -= dt; if (g.t <= 0) { G.splice(i, 1); this.explode(g); }
    }
  },
  tick(rdt) {
    this.real += rdt; const P = Player; if (P.meter <= 0) { if (this.slowOn) { this.slowOn = false; Snd.play('slowOut'); } } const want = this.slowOn ? 1 : 0; this.slow = damp(this.slow, want, 7, rdt); if (abs(this.slow - want) < .004) this.slow = want;
    const deadSlow = P.dead ? .35 : 1, ts = lerp(1, .2, this.slow) * deadSlow, dt = rdt * ts, pdt = rdt * lerp(1, .52, this.slow) * deadSlow; this.time += dt; P.meter = clamp(P.meter + (this.slowOn ? -rdt / 6 : rdt / 13));
    if (this.slowOn) { this.heartT = (this.heartT || 0) - rdt; if (this.heartT < 0) { this.heartT = .95; Snd.play('heart', null, .8); } } Snd.slow = this.slow;
    P.update(pdt, dt); World.update(dt); if (this.squad) this.squad.update(dt); for (const c of this.corpses) c.ragdoll(dt); this.stepBullets(dt); this.stepGrenades(dt); Fx.update(dt);
    this.trauma = max(0, this.trauma - rdt * 1.7); this.flashT -= rdt; this.hurtFx = damp(this.hurtFx, P.hp < 35 ? .5 : 0, 2.2, rdt); if (this.dmgDir && (this.dmgDir.t -= rdt) < 0) this.dmgDir = null; if ((this.msgT -= rdt) < 0) $('msg').style.opacity = 0;
    if (!this.foes().length && !P.dead) { if (this.nextT <= 0) { this.nextT = 6; if (this.wave) this.msg('Squad eliminated', 3, 'Another one is on its way'); } this.nextT -= dt; if (this.nextT <= 0) this.spawnWave(); if (this.foes().length) this.nextT = 0; }
  },
  draw(rdt) {
    const P = Player; GFX.clear(); if (this.mode === 'menu') { const t = this.real * .07; this.cam = { m: xf(12.3 + sin(t) * .6, 1.55, 18.2, -1.0 + sin(t * 1.3) * .22, -.06, 0), fov: 1.15 }; } else this.cam = P.camera(); const cam = this.cam;
    World.draw(this.time); for (const e of this.foes()) e.draw(); for (const c of this.corpses) c.draw(); Fx.draw();
    for (const b of this.bullets) { const k = max(0, 1 - b.run / 7), tip = V.add(b.p, b.off, k), L = min(b.run, lerp(1.3, 2.6, this.slow)), tail = V.add(tip, b.d, -L); GFX.limb(BLEND, tail, tip, .003, .012, b.own === 'player' ? [1, .85, .55] : [1, .55, .2], { e: 5, add: 1, a: .9 }); if (this.slow > .1) { GFX.limb(NOCAST, V.add(tip, b.d, -.05), tip, .012, .006, [.7, .45, .2], { m: MAT.METAL }); for (let i = 1; i < 7; i++) { const q = V.add(tip, b.d, -i * .5); if (i * .5 > b.run) break; const s = .05 + i * .025; GFX.put(BLEND, BALL, [...xfLook(q, b.d).slice(0, 9), ...q], [s, s, .6], [.6, .75, .9], { m: MAT.SOFT, a: .16 * this.slow * (1 - i / 7), e: .5, add: .6 }); } } }
    for (const g of this.grenades) { GFX.put(SOLID, RBOX, xf(...V.add(g.p, [0, .03, 0]), g.spin, g.spin * .7), [.075, .1, .075], [.12, .15, .09]); GFX.put(NOCAST, BALL, xf(...V.add(g.p, [0, .09, 0])), [.03, .03, .03], [1, .1, .05], { e: g.lit > 0 ? 8 : .3 }); if (g.lit > 0) Fx.lights.push({ p: V.add(g.p, [0, .2, 0]), c: [3, .2, .1], r: 3, life: .001, max: 1 }); }
    if (opts.ai) for (const e of this.foes()) { let q = [e.p[0], .06, e.p[2]]; for (const w of e.path || []) { const n = [w.x, .06, w.z]; GFX.limb(NOCAST, q, n, .02, .02, e.role === 'flank' ? [1, .5, .1] : [.2, .7, 1], { e: 1.5 }); q = n; } if (e.cover) GFX.put(NOCAST, CYL, xf(e.cover.hide[0], .03, e.cover.hide[1]), [.4, .02, .4], [.2, 1, .4], { e: .8 }); }
    if (this.mode !== 'menu') P.drawGun(cam, rdt);
    GFX.frame(cam, { flash: P.flash && !P.dead && this.mode !== 'menu' ? 1 : 0, time: this.real, slow: this.slow, hurt: this.hurtFx, dead: P.dead ? clamp(P.deadT) : 0, lights: Fx.lights.map(l => ({ p: l.p, r: l.r, c: V.mul(l.c, clamp(l.life / l.max + .3)) })), shocks: Fx.shocks });
    mouse.sx = damp(mouse.sx || 0, 0, 12, rdt); mouse.sy = damp(mouse.sy || 0, 0, 12, rdt); this.hud();
  },
  hud() {
    const P = Player; $('hp').style.transform = `scaleX(${P.hp / 100})`; $('hp').classList.toggle('low', P.hp < 35); $('mt').style.transform = `scaleX(${P.meter})`; $('ammo').textContent = P.reloadT > 0 ? '··' : P.ammo; const sp = hypot(P.v[0], P.v[2]); $('cross').style.setProperty('--g', `${5 + sp * 1.4 + P.recoil * 160}px`); $('cross').style.opacity = this.mode === 'play' && !P.dead && P.ads < .5 && !P.sprint ? .85 : 0;
    const t = this.mode === 'play' && !P.dead && P.target(), tip = t ? `<kbd>E</kbd> ${t.p.act === 'flip' ? 'Flip ' + (t.p.k === 'desk' ? 'desk' : 'table') : 'Topple ' + { cabinet: 'cabinet', shelf: 'shelf', vending: 'vending machine' }[t.p.k]}` : ''; if (tip !== this.tip) { $('tip').innerHTML = this.tip = tip; }
    const D = $('dmg'); if (this.dmgDir) { const a = atan2(-(this.dmgDir.p[0] - P.p[0]), -(this.dmgDir.p[2] - P.p[2])); D.style.opacity = this.dmgDir.t; D.style.transform = `rotate(${-angDiff(a, P.yaw)}rad)`; } else D.style.opacity = 0;
    const box = $('ai'); if (!opts.ai) { if (box.childElementCount) box.textContent = ''; return; } const F_ = this.foes(); while (box.children.length < F_.length) box.append(document.createElement('div')); while (box.children.length > F_.length) box.lastChild.remove();
    F_.forEach((e, i) => { const q = GFX.VP && GFX.project(GFX.VP, V.add(e.J.he, [0, .4, 0])), d = box.children[i]; if (!q) { d.style.display = 'none'; return; } d.style.display = ''; d.style.transform = `translate(${q[0] * innerWidth}px,${q[1] * innerHeight}px) translate(-50%,-100%)`; const pl = [e.act && e.act.name, ...e.plan.map(a => a.name)].filter(Boolean).join(' > '); d.textContent = `${e.role}${e.sees ? ' (sees you)' : ''}\n${pl || 'thinking'}`; });
  },
};

// ---------- input ----------
let locked = false, freeLook = false; const cv = $('c');
function play() { Snd.init(); if (Game.mode === 'menu') Game.start(); Game.mode = 'play'; $('menu').hidden = true; document.body.classList.add('playing'); try { const r = cv.requestPointerLock({ unadjustedMovement: true }); if (r && r.catch) r.catch(() => { try { const q = cv.requestPointerLock(); if (q && q.catch) q.catch(() => { freeLook = true; }); } catch { freeLook = true; } }); } catch { freeLook = true; } }
function pause() { if (Game.mode !== 'play') return; Game.mode = 'pause'; for (const k in keys) keys[k] = false; mouse.fire = mouse.aim = false; $('menu').hidden = false; $('go').textContent = 'Resume'; document.body.classList.remove('playing'); Snd.hush(); }
document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === cv; if (locked) freeLook = false; if (was && !locked) pause(); });
document.addEventListener('pointerlockerror', () => { freeLook = true; });
addEventListener('blur', pause);
addEventListener('mousemove', e => { if (Game.mode !== 'play') return; if (!locked && !freeLook) return; const P = Player; if (P.dead) return; const s = .0021 * opts.sens * lerp(1, .62, P.ads); P.yaw -= e.movementX * s; P.pitch = clamp(P.pitch - e.movementY * s, -1.5, 1.5); mouse.sx = (mouse.sx || 0) + e.movementX; mouse.sy = (mouse.sy || 0) + e.movementY; mouse.edge = freeLook ? (e.clientX < innerWidth * .06 ? 1 : e.clientX > innerWidth * .94 ? -1 : 0) : 0; });
addEventListener('mousedown', e => { if (Game.mode !== 'play' || Player.dead) return; if (e.button === 0) mouse.fire = true; if (e.button === 2) mouse.aim = true; if (e.button === 1) { e.preventDefault(); toggleSlow(); } });
addEventListener('mouseup', e => { if (e.button === 2) mouse.aim = false; }); addEventListener('contextmenu', e => e.preventDefault());
function toggleSlow() { if (!Game.slowOn && Player.meter < .12) return; Game.slowOn = !Game.slowOn; Snd.play(Game.slowOn ? 'slowIn' : 'slowOut'); if (Game.slowOn) { const s = Game.squad; if (s && s.contact && s.alive.length && rnd() < .3) setTimeout(() => s.alive[0] && s.say(s.alive[0], 'slow'), 900); } }
addEventListener('keydown', e => {
  if (Game.mode !== 'play') return; if (['Space', 'Tab', 'KeyS', 'KeyF', 'KeyR', 'Slash', 'Quote'].includes(e.code) && !e.metaKey) e.preventDefault(); if (e.repeat) return; keys[e.code] = true;
  const P = Player; if (P.dead) { if (e.code === 'Enter') Game.start(); return; }
  if (e.code === 'Space') P.jumpBuf = .14; else if (e.code === 'KeyQ') toggleSlow(); else if (e.code === 'KeyR') P.reload(); else if (e.code === 'KeyE') P.interact(); else if (e.code === 'KeyF') { P.flash = !P.flash; Snd.play('click', null, .5); } else if (e.code === 'Tab') { opts.ai = !opts.ai; saveOpts(); } else if (e.code === 'KeyP') { document.exitPointerLock && document.exitPointerLock(); pause(); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
$('go').addEventListener('click', play); $('sens').value = opts.sens; $('sens').addEventListener('input', e => { opts.sens = +e.target.value; saveOpts(); }); $('voice').checked = opts.voice; $('voice').addEventListener('change', e => { opts.voice = e.target.checked; saveOpts(); });

// ---------- main loop ----------
let last = 0, slowFrames = 0;
function loop(t) {
  requestAnimationFrame(loop); const rdt = min(.05, (t - last) / 1000 || .016), raw = t - last; last = t; if (document.hidden) return;
  if (mouse.edge && Game.mode === 'play') Player.yaw += mouse.edge * 2.2 * rdt;
  if (Game.mode === 'play') { Game.tick(rdt); slowFrames = clamp(slowFrames + (raw > 23 ? 1 : -1), 0, 90); if (slowFrames >= 90 && GFX.scale > .5) { GFX.scale *= .85; slowFrames = 0; } } else if (Game.mode === 'menu') Game.real += rdt; // drop resolution before dropping frames
  if (Game.mode !== 'pause' || !Game.drawn) Game.draw(rdt); Game.drawn = Game.mode === 'pause';
}
if (!GFX) { $('go').disabled = true; $('go').textContent = 'This game needs WebGL 2'; } else { World.build(); Player.reset(); requestAnimationFrame(loop); }
