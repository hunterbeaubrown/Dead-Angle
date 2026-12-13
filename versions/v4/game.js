'use strict';
/* game.js — player, pistol, slow motion, effects, synthesized sound, HUD and the main loop. */

const $ = id => document.getElementById(id);
const opts = { sens: 1, voice: true, ai: false, sway: .3, diff: 1, best: 0, gfx: 1 };
try { Object.assign(opts, JSON.parse(localStorage.getItem('deadangle') || '{}')); } catch { }
const saveOpts = () => { try { localStorage.setItem('deadangle', JSON.stringify(opts)); } catch { } };

// ---------- sound: no samples, just shaped noise and tones ----------
const Snd = (() => {
  let ac, out, lp, noise, rev, hum, rain, eng, pads;
  function init() {
    if (ac) { ac.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C();
    const cp = ac.createDynamicsCompressor(); cp.threshold.value = -16; cp.ratio.value = 6; lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; out = ac.createGain(); out.gain.value = .75; out.connect(lp); lp.connect(cp); cp.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = ac.createBuffer(2, ac.sampleRate * 1.1, ac.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / q.length) ** 4; }
    rev = ac.createConvolver(); rev.buffer = ir; const rg = ac.createGain(); rg.gain.value = .35; rev.connect(rg); rg.connect(out);
    hum = ac.createGain(); hum.gain.value = .03; hum.connect(out); for (const f of [49.5, 50.3, 99]) { const o = ac.createOscillator(); o.type = f > 60 ? 'sine' : 'triangle'; o.frequency.value = f; o.connect(hum); o.start(); }
    const n = ac.createBufferSource(); n.buffer = noise; n.loop = true; const nf = ac.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 220; n.connect(nf); nf.connect(hum); n.start();
    rain = ac.createGain(); rain.gain.value = 0; rain.connect(out); const rn = ac.createBufferSource(); rn.buffer = noise; rn.loop = true; const rf = ac.createBiquadFilter(); rf.type = "bandpass"; rf.frequency.value = 2600; rf.Q.value = .4; rn.connect(rf); rf.connect(rain); rn.start();
    { const g = ac.createGain(), chop = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain(), s = ac.createBufferSource(), f = ac.createBiquadFilter(), o = ac.createOscillator(), og = ac.createGain(); g.gain.value = 0; g.connect(out); chop.gain.value = .55; chop.connect(g); lfo.type = 'sawtooth'; lfo.frequency.value = 12; lg.gain.value = .45; lfo.connect(lg); lg.connect(chop.gain); s.buffer = noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 420; s.connect(f); f.connect(chop); o.type = 'sawtooth'; o.frequency.value = 70; og.gain.value = .1; o.connect(og); og.connect(chop); for (const n of [lfo, s, o]) n.start(); eng = { g, lfo, f, o, og }; }
    pads = [0, 1, 2, 3].map(i => { const o = ac.createOscillator(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); o.type = i ? 'sine' : 'triangle'; g.gain.value = 0; l.frequency.value = .05 + i * .023; lg.gain.value = .006; l.connect(lg); lg.connect(g.gain); o.connect(g); g.connect(rev); g.connect(out); o.start(); l.start(); return { o, g, lg }; }); if (api.chord) api.pad(...api.chord);
  }
  // n(type, f0, f1, dur, gain, delay): filtered noise sweep   t(wave, f0, f1, dur, gain, delay): tone sweep
  const SND = {
    pistol: v => [v.n('lowpass', 6500, 500, .16, 1.1), v.n('highpass', 2500, 1800, .05, .6), v.t('sine', 190, 45, .14, 1)],
    rifle: v => [v.n('lowpass', 4200, 380, .13, .75), v.n('bandpass', 1500, 700, .06, .5), v.t('triangle', 150, 50, .09, .55)],
    smg: v => [v.n('lowpass', 5200, 600, .09, .65), v.n('bandpass', 2100, 900, .05, .45), v.t('triangle', 190, 70, .06, .45)], shotgun: v => [v.n('lowpass', 5200, 160, .34, 1.7), v.t('sine', 130, 30, .26, 1.4), v.n('highpass', 2400, 1200, .07, .7), v.n('highpass', 2200, 3200, .05, .35, .3), v.n('highpass', 2600, 3400, .05, .35, .46)],
    door: v => [v.n('bandpass', 700, 1500, .26, .35), v.t('sine', 110, 150, .24, .2)], doorShut: v => [v.n('bandpass', 1400, 500, .28, .3), v.t('sine', 90, 45, .12, .6, .3)], growl: v => [v.t('sawtooth', 34, 21, 3.4, .5), v.t('sine', 41, 26, 3.8, 1), v.n('lowpass', 160, 60, 3.4, 1.4)], rubble: v => [v.n('lowpass', 1800, 220, .42, .9), v.n('bandpass', 900, 400, .3, .5, .09)], groan: v => [v.t('sawtooth', 88, 46, .9, .22), v.n('lowpass', 420, 140, .9, .8)], collapse: v => [v.n('lowpass', 1400, 70, 1.1, 1.7), v.t('sine', 70, 24, .8, 1.3), v.n('bandpass', 1700, 500, .7, .6, .12)],
    pickup: v => [v.n('highpass', 2000, 3000, .05, .4), v.t('triangle', 520, 780, .09, .16, .04)], heal: v => [v.t('sine', 420, 640, .22, .25)], pin: v => [v.t('triangle', 2600, 2200, .06, .16), v.n('highpass', 4000, 5000, .04, .25)], kick: v => [v.n('lowpass', 900, 160, .12, .9), v.t('sine', 120, 50, .12, .8)],
    step: v => [v.n('lowpass', 520, 130, .07, .5), v.t('sine', 85, 50, .06, .25)], impact: v => [v.n('bandpass', 2400, 500, .06, .35)], metal: v => [v.t('triangle', 2100, 1300, .13, .14), v.n('highpass', 4000, 3000, .04, .25)], wood: v => [v.n('bandpass', 900, 300, .07, .6)],
    flesh: v => [v.n('lowpass', 1000, 180, .1, .8), v.t('sine', 120, 60, .08, .4)], whiz: v => [v.n('bandpass', 3800, 900, .11, .4)], glass: v => [v.n('highpass', 3200, 5200, .45, .5), ...[3100, 4300, 5200, 2700].map((f, i) => v.t('triangle', f, f * .9, .25, .07, i * .045))],
    crash: v => [v.n('lowpass', 1500, 90, .4, 1.2), v.t('sine', 95, 32, .38, 1), v.n('bandpass', 2600, 1200, .25, .4, .03)], boom: v => [v.n('lowpass', 2600, 60, 1.4, 1.8), v.t('sine', 100, 22, 1, 1.5), v.n('highpass', 3000, 900, .15, .6)],
    scrape: v => [v.n('bandpass', 500, 900, .28, .5)], clatter: v => [v.t('triangle', 900, 600, .05, .1), v.n('bandpass', 1800, 900, .05, .2)], click: v => [v.n('highpass', 2500, 3500, .03, .35), v.t('square', 900, 500, .02, .06)],
    reload: v => [v.n('highpass', 2200, 3200, .04, .35), v.n('bandpass', 1500, 800, .05, .4, .55), v.n('highpass', 2500, 3500, .04, .5, .95)], radio: v => [v.n('bandpass', 2400, 2400, .07, .22), v.t('square', 1250, 1250, .035, .04)], beep: v => [v.t('sine', 1900, 1900, .05, .16)],
    mini: v => [v.n('lowpass', 4600, 500, .07, .62), v.n('bandpass', 1900, 800, .04, .4), v.t('triangle', 130, 48, .06, .6)], spin: v => [v.t('sawtooth', 60, 420, .8, .13), v.n('bandpass', 500, 2400, .8, .22)], vent: v => [v.n('highpass', 2600, 5200, 1.7, .5), v.t('sawtooth', 300, 50, 1.1, .12)], stomp: v => [v.n('lowpass', 620, 60, .28, 1.3), v.t('sine', 72, 28, .26, 1.2), v.n('bandpass', 1700, 900, .12, .2, .06)],
    lock: v => [0, .16, .32, .45, .55, .62].map(d => v.t('square', 1450, 1450, .06, .13, d)), rocket: v => [v.n('bandpass', 500, 2200, .7, 1), v.n('lowpass', 1800, 200, .5, 1), v.t('sine', 120, 40, .3, .7)], mechUp: v => [v.t('sawtooth', 40, 170, 1, .2), v.n('bandpass', 400, 1900, 1, .3), v.t('sine', 660, 660, .1, .2, .9), v.t('sine', 990, 990, .14, .2, 1.05)], mechDown: v => [v.t('sawtooth', 210, 28, 1.5, .28), v.n('lowpass', 1500, 120, 1.3, .7), v.n('highpass', 3000, 2000, .3, .3)],
    shield: v => [v.t('triangle', 420, 240, .22, .5), v.t('triangle', 910, 700, .14, .2), v.n('bandpass', 1600, 500, .08, .5)], wraith: v => [v.n('bandpass', 900, 3400, .5, .55), v.n('bandpass', 1500, 600, .7, .35, .2), v.t('sine', 900, 180, .5, .07)], cloak: v => [v.t('sine', 1800, 240, .4, .12), v.n('highpass', 5200, 1800, .35, .25)], plant: v => [v.n('lowpass', 900, 300, .08, .7), v.t('sine', 1500, 1500, .05, .16, .12), v.t('sine', 1900, 1900, .06, .16, .22)], inject: v => [v.n('highpass', 3600, 1800, .25, .4), v.t('sine', 300, 560, .35, .2, .1)],
    bell: v => [v.t('sine', Snd.note || 440, Snd.note || 440, 2.2, .5), v.t('sine', (Snd.note || 440) * 2.76, (Snd.note || 440) * 2.75, 1.1, .16), v.t('sine', (Snd.note || 440) * 5.4, (Snd.note || 440) * 5.4, .4, .07)], dream: v => [v.t('sine', 220, 55, 2.6, .5), v.t('sine', 331, 82, 2.6, .3), v.n('lowpass', 2600, 60, 2.4, .6)], chime: v => [523, 659, 784, 1047].map((f, i) => v.t('sine', f, f, 1.1, .14, i * .11)), wrong: v => [v.t('square', 170, 120, .3, .1)], fizz: v => [v.n('bandpass', 3200, 1800, .12, .3), v.t('sine', 620, 380, .12, .22)], lockon: v => [v.t('square', 1900, 1900, .05, .07), v.t('square', 1900, 1900, .05, .07, .09)],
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
  const api = { init, play, speak, note: 440,
    say(text, o = {}) { if (!opts.voice || !window.speechSynthesis) return; try { const vs = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)), re = o.f ? /zira|hazel|susan|samantha|female|jenny|aria|libby|karen/i : /david|mark|guy|daniel|alex|george|ryan/i, u = new SpeechSynthesisUtterance(text); u.voice = vs.find(v => re.test(v.name)) || vs[0] || null; u.pitch = o.pitch || 1; u.rate = o.rate || 1; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { } }, shush() { try { speechSynthesis.cancel(); } catch { } },
    engine(k, v, f) { if (!eng) return; const t = ac.currentTime; eng.g.gain.setTargetAtTime(v, t, .12); eng.lfo.frequency.setTargetAtTime(k === 'heli' ? 11 + f * 3 : 26 + f * 40, t, .2); eng.f.frequency.setTargetAtTime(k === 'heli' ? 380 + f * 260 : 260 + f * 500, t, .2); eng.o.frequency.setTargetAtTime(k === 'heli' ? 92 + f * 20 : 42 + f * 95, t, .15); eng.og.gain.setTargetAtTime(k === 'heli' ? .06 : .3, t, .1); },
    pad(notes, vol = .02) { api.chord = [notes, vol]; if (!pads) return; pads.forEach((p, i) => { p.o.frequency.setTargetAtTime(notes[i] || 110, ac.currentTime, 1.5); p.g.gain.setTargetAtTime(notes[i] ? vol / (1 + i * .35) : 0, ac.currentTime, 2); p.lg.gain.value = vol * .35; }); },
    set rain(v) { if (rain) rain.gain.value = v; }, set slow(s) { if (lp) { lp.frequency.value = 20000 * (.055 ** s); hum.gain.value = .03 + .05 * s; } }, hush() { if (ac) ac.suspend(); try { speechSynthesis.cancel(); } catch { } } }; return api;
})();

// ---------- effects ----------
const Fx = (() => {
  const parts = [], decals = [], lights = [], shocks = []; let di = 0;
  const part = (p, v, life, size, col, o = {}) => { if (parts.length < 900) parts.push({ p: [...p], v, life, max: life, size, col, ...o }); };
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
  const WOODY = new Set(['desk', 'table', 'crate', 'crate2', 'credenza', 'pallet', 'bench', 'tree']);
  function impact(p, n, s) {
    const prop = s.prop, t = prop ? (WOODY.has(prop.k) ? 'wood' : KIND[prop.k].metal ? 'metal' : 'impact') : s.door || s.suit || (s.pn && s.pn.stuff === 'steel') ? 'metal' : s.pn && s.pn.stuff === 'wood' ? 'wood' : 'impact', hold = prop || null; Snd.play(t, p, .9);
    if (t === 'metal') { sparks(p, n, 9); puff(p, n, [.4, .4, .4], 1, .08, .3); decal(p, n, .016, [.02, .02, .02], prop); light(V.add(p, n, .1), [2, 1.2, .5], 2, .06); }
    else if (t === 'wood') { chips(p, n, [.40, .26, .14], 7, .035); puff(p, n, [.38, .30, .22], 2, .1, .35); decal(p, n, .022, [.04, .025, .015], prop); }
    else { const c = s.pn ? V.mix(s.pn.S.raw, [.5, .5, .48], .35) : [.35, .35, .35]; chips(p, n, c, 5, .025); puff(p, n, c, 3, .13, .5); sparks(p, n, 2, 3); decal(p, n, .024, [.035, .035, .035], prop); }
  }
  function blood(p, d, big) {
    puff(p, V.mul(d, 1), [.20, .010, .008], big ? 10 : 6, .10, .6, 1.7); for (let i = 0; i < (big ? 14 : 7); i++) part(p, V.add(V.mul(d, rnd(.5, 3.5)), [rnd(-1, 1), rnd(-.3, 1.6), rnd(-1, 1)]), rnd(.4, .9), .018, [.22, .01, .008], { chip: 1, g: 10, r: 0 });
    for (const [q, l] of [[V.norm(V.add(d, [rnd(-.2, .2), rnd(-.2, .1), rnd(-.2, .2)])), 3], [V.norm([d[0], -1.3, d[2]]), 3]]) { const h = World.ray(p, q, l); if (h && h.s !== 'ceiling') for (let i = 0; i < (big ? 9 : 5); i++) { const o = V.cross(h.n, V.norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)])); decal(V.add(V.add(p, q, h.t), o, rnd(0, .32)), h.n, rnd(.008, .02 + (big ? .075 : .04) * rnd()), [.16, .008, .006], h.s.prop); } }
  }
  const scrub = (p, r) => { for (const d of decals) if (d && !d.prop && V.dist(d.p, p) < r) d.dead = 1; };
  function crumble(p, col) { Snd.play('rubble', p, .8); scrub(p, .6); puff(p, [0, .2, 0], V.mix(col, [.5, .5, .48], .5), 5, .22, .5, 1.2); }
  function groan(p, m) { Snd.play('groan', p, clamp(m * .5, .4, 2)); scrub(p, 2.5); for (let i = 0; i < min(14, m * 6); i++) puff(V.add(p, [rnd(-1, 1), rnd(-.5, .5), rnd(-1, 1)]), [0, -1, 0], [.5, .49, .46], 1, .2, .4); }
  function wreck(p) { const b = p.box, c = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2], m = KIND[p.k].metal; Snd.play(m ? 'crash' : 'wood', c, 1.2); puff(c, [0, 1, 0], V.mix(KIND[p.k].col, [.4, .4, .4], .5), 7, .35, .45, 1.4); if (m) sparks(c, [0, 1, 0], 14, 5); Game.noise(c, 13); }
  function muzzle(p, d, big) { light(V.add(p, d, .15), big ? [9, 6, 3] : [6, 4, 2], 8, .05); if (big) { for (let i = 0; i < 3; i++) part(V.add(p, d, .06 + i * .09), V.mul(d, 1), .035, .16 - i * .035, [1, .68, .3], { soft: 1, a: .9, e: 7, add: 1 }); puff(V.add(p, d, .1), d, [.5, .5, .5], 1, .06, .16); } }
  // Called as something starts to fall: whoever is underneath gets hit by it
  function shove(p) {
    Snd.play('scrape', [p.x, .5, p.z], 1); const b = p.box, within = (q, e) => q[0] > b.x0 - e && q[0] < b.x1 + e && q[2] > b.z0 - e && q[2] < b.z1 + e;
    if (p.act !== 'topple') return; if (within(Player.p, .2) && abs(Player.p[1] - b.y0) < 1) Game.hurtPlayer(18, [p.x, 0, p.z], true);
    for (const e of Game.foes()) if (within(e.p, .1) && abs(e.p[1] - b.y0) < 1) e.hurt(120, [p.dir[0], -.2, p.dir[1]], 'body', 3);
  }
  function thud(p) {
    const b = p.box, c = [(b.x0 + b.x1) / 2, b.y0 + .1, (b.z0 + b.z1) / 2], heavy = p.act === 'topple'; Snd.play('crash', c, heavy ? 1.3 : .8); World.kickLoose(c, 2, 4); Game.noise(c, 14);
    for (let i = 0; i < (heavy ? 12 : 6); i++) puff([rnd(b.x0, b.x1), b.y0 + .08, rnd(b.z0, b.z1)], [rnd(-1, 1), .1, rnd(-1, 1)], [.42, .40, .36], 1, .25, .35);
    const pd = V.dist(c, Player.p); Game.shake(clamp((heavy ? .5 : .25) - pd * .04));
    if (p.k === 'cabinet') for (let i = 0; i < 16; i++) part([rnd(b.x0, b.x1), rnd(.5, 1.1), rnd(b.z0, b.z1)], [rnd(-2, 2), rnd(1, 3.5), rnd(-2, 2)], rnd(2, 5), .2, [.62, .61, .56], { chip: 1, paper: 1, g: 2.2, drag: 1.6, r: rnd(6) });
    if (p.k === 'vending') { sparks([b.x0, .6, (b.z0 + b.z1) / 2], [-1, .4, 0], 24, 5); chips(c, [0, 1, 0], [.5, .7, .9], 18, .04, 4); Snd.play('glass', c); }
  }
  function boom(p, k = 1) {
    Snd.play('boom', p, 2.6); scrub(p, 3.2 * k); light(V.add(p, [0, .5, 0]), [60, 34, 14], 15, .35); shock(V.add(p, [0, .4, 0]), 5, 1.2); for (let i = 0; i < 9; i++) part(p, [rnd(-3, 3), rnd(0, 4), rnd(-3, 3)], rnd(.15, .35), rnd(.5, 1), [1, .5, .15], { soft: 1, a: .9, e: 6, add: 1, grow: 3, drag: 4 });
    puff(p, [0, 1, 0], [.16, .15, .14], 18, .7, .75, 2.6); sparks(p, [0, 1, 0], 45, 10); chips(p, [0, 1, 0], [.2, .19, .18], 25, .05, 7); for (let i = 0; i < 10; i++) { const u = p[0] + rnd(-.6, .6), w = p[2] + rnd(-.6, .6), y = World.floorAt(u, w, p[1] + .2); if (p[1] - y < 2) decal([u, y + .004, w], World.slope(u, w), rnd(.15, .5), [.02, .02, .02]); }
  }
  function update(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i]; q.life -= dt; if (q.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
      if (q.g) q.v[1] -= q.g * dt; if (q.drag) q.v = V.mul(q.v, exp(-q.drag * dt)); q.p = V.add(q.p, q.v, dt); const gr = (World.hm || World.tiers) && !q.soft && !q.spark ? World.floorAt(q.p[0], q.p[2], q.p[1] + .1) + .01 : .01; if (q.p[1] < gr) { q.p[1] = gr; q.v = [q.v[0] * .4, q.v[1] * -.3, q.v[2] * .4]; if (q.r) q.rest = 1; } if (q.p[1] > 2.8) { const h = World.ceil(q.p[0], q.p[2]); if (q.p[1] > h) q.p[1] = h; }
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
    for (const d of decals) { if (!d || d.dead) continue; let { p, n } = d; if (d.prop) { if (d.prop.gone) { d.dead = 1; continue; } const M = World.propXf(d.prop); p = xfPt(M, p); n = V.sub(xfPt(M, d.n), [M[9], M[10], M[11]]); } GFX.limb(NOCAST, V.add(p, n, -.002), V.add(p, n, .002), d.r, d.r, d.col); }
  }
  const clear = () => { parts.length = decals.length = lights.length = shocks.length = 0; di = 0; };
  return { part, puff, sparks, chips, decal, light, shock, impact, blood, muzzle, shove, thud, boom, update, draw, clear, clatter: (l, p) => Snd.play('clatter', p, clamp(abs(l.v[1]) * .1)), crumble, groan, wreck, scrub, lights, shocks };
})();

// ---------- player ----------
const keys = {}, mouse = { dx: 0, dy: 0, fire: false, held: false, aim: false, edge: 0 };
const Player = {
  reset(x, z, yaw) {
    Object.assign(this, { p: [x, 0, z], v: [0, 0, 0], r: .3, h: 1.75, eyeH: 1.6, yaw, pitch: 0, hp: 100, dead: false, deadT: 0, hurtT: 9, reloadT: 0, cool: 0, crouched: false, slideT: 0, slideD: null, ground: true, meter: 1, flash: false, bobT: 0, bob: 0, recoil: 0, slideBack: 0, kickZ: 0, ads: 0, sway: [0, 0], lift: 0, dip: 0, land: 0, roll: 0, sprint: 0, coyote: 0, jumpBuf: 0, behindFlip: false, kicked: new Set(), slots: [{ k: 'pistol', ammo: 15, res: Infinity }, null], cur: 0, nades: 3, cook: 0, bootT: 0, draw: 1, lean: 0, kits: 1, kitT: 0, c4: 3, detT: 0, gear: null, veh: null, cl: 0, reveal: 0, guard: 0, mech: null, grace: 0, plateKick: 0 });
  },
  get gun() { return this.mech ? MINI : this.slots[this.cur]; }, get G() { return GUNS[this.gun.k]; },
  eye() { return this.at(this.eyeH); },
  at(y) { if (this.veh) return V.add(this.veh.p, [0, .6 + min(y, 1.6) * .6, 0]); const k = this.lean * .52 * clamp(y / 1.5), l = abs(this.lean); return [this.p[0] + cos(this.yaw) * k, this.p[1] + y * (1 - .035 * l), this.p[2] - sin(this.yaw) * k]; }, // a point on the body at height y, leaning included
  get guarding() { const g = this.gear; return !!(g && g.k === 'shield' && g.on && this.guard > .6); },
  heal() { if (this.mech || this.veh || this.kitT > 0 || this.dead) return; if (!this.kits) Game.note('No health kits'); else if (this.hp > 98) Game.note('Not hurt'); else { this.kitT = 1.2; this.reloadT = 0; Snd.play('inject', null, 1); } },
  get calm() { return !!(World.level && World.level.calm); },
  plant() { if (this.calm) return; // stick it on whatever is in reach, or toss it
    if (this.mech || this.veh || this.dead || this.kitT > 0) return; if (!this.c4) { Game.note('No C4 left'); return; } this.c4--; this.toss = 1; const o = this.eye(), d = dirOf(this.yaw, this.pitch), h = World.ray(o, d, 1.9); if (h && h.s.x0 !== undefined && !h.s.glass) Game.charge(V.add(o, d, h.t), h.n, 'player', 0, h.s); else { const c = Game.charge(V.add(o, d, .3), [0, 1, 0], 'player', 0); c.stuck = 0; c.v = V.add(V.mul(dirOf(this.yaw, this.pitch + .1), 10), this.v, .4); Snd.play('scrape', null, .3); }
  },
  detonate() { const c = Game.charges.filter(c => c.own === 'player'); if (!c.length || this.dead) { if (!this.dead) Game.note('No charges set'); return; } this.detT = .6; Snd.play('click', null, 1.2); c.forEach((q, i) => Game.later(.1 + i * .09, () => Game.blowCharge(q))); },
  useGear(n = 3) { if (this.calm) return; const g = this.gear, m = this.mech; if (this.veh) return; if (m) { // the walker carries both
      if (m.boot > 0) return; if (n === 3) { if (!m.field && m.fe < .12) { Game.note('Force field recharging'); return; } m.field = m.field ? 0 : 1; Snd.play('shield', null, .8); Snd.play('fizz', null, 1); } else { if (!m.cloak && m.ce < .12) { Game.note('Cloak recharging'); return; } m.cloak = m.cloak ? 0 : 1; Snd.play('cloak', null, 1); } return; } if (n !== 3) return; if (!g) { Game.note('No gear. Take some from a special soldier'); return; } if (g.k === 'cloak' && !g.on && g.ch < .1) return; g.on = g.on ? 0 : 1; Snd.play(g.k === 'cloak' ? 'cloak' : 'shield', null, .7); },
  update(dt) { // dt: the player's own clock (slowed less than the world's)
    const P = this; P.hurtT += dt; P.cool -= dt; if (P.dead) { P.deadT += dt; P.eyeH = damp(P.eyeH, .22, 5, dt); P.roll = damp(P.roll, .9, 4, dt); P.v = [damp(P.v[0], 0, 5, dt), P.v[1] - 16 * dt, damp(P.v[2], 0, 5, dt)]; World.moveBody(P, dt, () => false); return; }
    const cap = [100, 45, 25][opts.diff]; if (P.hurtT > [4, 5.5, 8][opts.diff] && P.hp < cap) P.hp = min(cap, P.hp + [14, 9, 5][opts.diff] * dt); P.grace -= dt; P.detT -= dt;
    if (P.kitT > 0 && (P.kitT -= dt) <= 0) { P.kits--; P.hp = min(100, P.hp + 60); Snd.play('heal', null, 1); }
    { const want = P.mech || P.slideT > 0 || keys.ShiftLeft && keys.KeyW && !mouse.aim ? 0 : (keys.KeyX ? 1 : 0) - (keys.KeyZ ? 1 : 0); let k = want; if (want) { const o = [P.p[0], P.p[1] + P.eyeH, P.p[2]], h = World.ray(o, [cos(P.yaw) * want, 0, -sin(P.yaw) * want], .75, { glass: 1 }); if (h) k = want * clamp((h.t - .2) / .52); } P.lean = damp(P.lean, k, 12, dt); if (abs(P.lean) < .002) P.lean = 0; }
    { const g = P.gear; P.reveal -= dt; let on = 0; if (g && g.k === 'cloak') { if (g.on) { g.ch -= dt / 9; if (g.ch <= 0) { g.ch = 0; g.on = 0; Snd.play('cloak', null, .8); } } else g.ch = min(1, g.ch + dt / 22); on = g.on && P.reveal <= 0 ? 1 : 0; } P.cl = damp(P.cl, P.mech ? (P.mech.cloak && P.reveal <= 0 ? 1 : 0) : on, 7, dt); P.guard = damp(P.guard, g && g.k === 'shield' && g.on && !P.sprint && P.reloadT <= 0 && !P.cook && !(P.toss > 0) && P.kitT <= 0 && !mouse.aim && !P.mech ? 1 : 0, 12, dt); }
    if (P.veh) { P.veh.drive(P, dt); return; } if (Game.talk) { const q = Game.talk.look; if (q) { const d = V.sub(q, P.eye()); P.yaw += angDiff(atan2(-d[0], -d[2]), P.yaw) * min(1, dt * 6); P.pitch = damp(P.pitch, atan2(d[1], hypot(d[0], d[2])), 6, dt); } P.v = [0, P.v[1] - 16 * dt, 0]; World.moveBody(P, dt, () => false); P.bob = damp(P.bob, 0, 8, dt); P.ads = damp(P.ads, 0, 12, dt); P.eyeH = damp(P.eyeH, 1.6, 9, dt); P.lift = damp(P.lift, 0, 12, dt); P.dip = damp(P.dip, 0, 9, dt); mouse.fire = mouse.held = false; return; }
    const fx = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), rx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), l = hypot(fx, rx) || 1, f = dirOf(P.yaw), w = [(f[0] * fx + cos(P.yaw) * rx) / l, (f[2] * fx - sin(P.yaw) * rx) / l];
    P.wish = fx || rx ? [w[0], 0, w[1]] : null; const wantC = !!keys.KeyC && !P.mech, sp = hypot(P.v[0], P.v[2]); P.coyote = P.ground ? .1 : P.coyote - dt; P.jumpBuf -= dt;
    P.sprint = keys.ShiftLeft && fx > 0 && !wantC && !mouse.aim && !(mouse.held && P.G.auto) && P.kitT <= 0 && P.ground && P.slideT <= 0 ? 1 : P.ground ? 0 : P.sprint;
    if (wantC && !P.cHeld && P.ground && sp > 5.2) { P.slideT = .95; P.slideD = [P.v[0] / sp, P.v[2] / sp]; P.kicked.clear(); Snd.play('scrape', null, .7); Game.noise(P.p, 8); } P.cHeld = wantC;
    const tall = !wantC && P.slideT <= 0; if (P.mech) P.h = 2.4; else if (tall) { if (P.h < 1.75 && !World.roof(P, 1.75)) P.h = 1.75; } else P.h = 1.05; P.crouched = P.h < 1.5;
    if (P.slideT > 0) {
      P.slideT -= dt; const k = P.slideT / .95, s = 3 + 6.6 * k; P.v[0] = P.slideD[0] * s; P.v[2] = P.slideD[1] * s; if (!P.ground) P.slideT = min(P.slideT, .2); if (P.hit > 4) { P.slideT = 0; Game.shake(.25); } if (rnd() < .5) Fx.puff([P.p[0], .05, P.p[2]], [0, .3, 0], [.4, .38, .35], 1, .1, .18);
      World.kickLoose(P.p, 1.1, 4); if (s > 4.2) for (const e of Game.foes()) if (!P.kicked.has(e) && d2(e.p, P.p) < 1.05) { P.kicked.add(e); e.hurt(130, V.norm([P.slideD[0], .35, P.slideD[1]]), 'leg', 4.6); Snd.play('flesh', null, 1.4); Game.shake(.4); Game.mark(true); }
    } else {
      const top = (P.mech ? (P.sprint ? 5.6 : 3.2) : P.sprint ? 7 : P.crouched ? 2.3 : mouse.aim ? 2.9 : 4.5) * (P.kitT > 0 ? .55 : 1) * (P.guard > .5 ? .82 : 1) * (1 - .35 * abs(P.lean)), acc = P.mech ? 5 : P.ground ? 13 : 2.6, go = fx || rx; if (P.ground || go) { P.v[0] = damp(P.v[0], go ? w[0] * (P.ground ? top : max(top, sp)) : 0, acc, dt); P.v[2] = damp(P.v[2], go ? w[1] * (P.ground ? top : max(top, sp)) : 0, acc, dt); }
    }
    if (P.jumpBuf > 0 && P.coyote > 0 && !World.roof(P, P.h + .1)) { P.v[1] = P.mech ? 5.6 : 6.1; P.coyote = P.jumpBuf = 0; P.slideT = 0; Snd.play('step', null, .6); } P.v[1] -= 16.5 * dt; P.hit = 0; P.land = 0;
    if (!P.mech) { const l = World.rigs.find(r => r.ladder && hypot(r.x + r.f[0] * -.25 - P.p[0], r.z + r.f[2] * -.25 - P.p[2]) < .62 && P.p[1] > r.y0 - .3 && P.p[1] < r.y1 + .05); P.lad = l; if (l) { const on = fx * (f[0] * l.f[0] + f[2] * l.f[2]) + (P.ground && P.p[1] > l.y1 - .3 ? 1 : 0); if (P.jumpBuf > .12) { P.v[1] = 3; P.v[0] = -l.f[0] * 4; P.v[2] = -l.f[2] * 4; } else if (fx && !(P.ground && on < .3)) { P.v[1] = (P.pitch < -.7 && on > 0 ? -1 : on > .2 ? 1 : -1) * 3.3; if (P.v[1] > 0 && P.p[1] > l.y1 - .45) { P.v[0] = l.f[0] * 2.4; P.v[2] = l.f[2] * 2.4; } else { P.v[0] *= .4; P.v[2] *= .4; } P.ladT = (P.ladT || 0) - dt; if (P.ladT < 0) { P.ladT = .32; Snd.play('metal', null, .35); } } else if (!P.ground) P.v[1] = 0; } }
    if (P.mech) Suit.update(P, dt, sp);
    if (P.glide) { P.v[1] = max(P.v[1], -5.5); if (P.ground && P.grace < .8) P.glide = 0; } World.moveBody(P, dt, s => { if (sp > 4 || !P.ground || P.p[1] > .5) { Game.smash(s, P.v); return true; } return false; });
    if (P.land < -4) { P.dip = min(.22, -P.land * .022); Snd.play('step', null, 1); Game.noise(P.p, 7); if (P.mech) { if (P.land < -4.8) stompAt(P, 'player'); } else if (P.land < -11) Game.hurtPlayer((-P.land - 11) * 9, P.p); } P.dip = damp(P.dip, 0, 9, dt); P.lift = damp(P.lift, 0, 12, dt);
    P.eyeH = damp(P.eyeH, (P.mech ? 2.14 : P.slideT > 0 ? .62 : P.h - .15), 13, dt); P.bob = damp(P.bob, P.ground && P.slideT <= 0 ? min(1, sp / 6) : 0, 9, dt); const b0 = P.bobT; P.bobT += sp * dt * (P.mech ? 1.2 : P.sprint ? 1.25 : 1.6);
    if (floor(b0 / PI) !== floor(P.bobT / PI) && P.ground && P.slideT <= 0 && sp > 1) { if (P.mech) { Snd.play('stomp', null, .7); Game.shake(.12); Game.noise(P.p, 16); } else Snd.play('step', null, P.sprint ? .6 : P.crouched ? .12 : .32); if (!P.crouched) Game.noise(P.p, P.sprint ? 9 : 4.5); World.kickLoose(P.p, .55, sp * .7, 0); }
    P.roll = damp(P.roll, (P.slideT > 0 ? .07 : 0) - rx * .008, 8, dt); P.ads = damp(P.ads, mouse.aim && P.reloadT <= 0 && !P.sprint && !P.cook && !P.mech && P.kitT <= 0 ? 1 : 0, 14, dt); P.recoil = damp(P.recoil, 0, 9, dt); P.kickZ = damp(P.kickZ, 0, 14, dt); P.slideBack = max(0, P.slideBack - dt * 9); P.bootT -= dt;
    P.behindFlip = World.props.some(q => q.act === 'flip' && q.state && hypot(q.x - P.p[0], q.z - P.p[2]) < 1.5);
    if (P.reloadT > 0) { const o = P.reloadT, h = P.G.reload / 2; P.reloadT -= dt; if (o > h && P.reloadT <= h) Snd.play('click', null, 1); if (P.reloadT <= 0) { const g = P.gun, n = min(P.G.mag - g.ammo, g.res); g.ammo += n; g.res -= n; Snd.play('click', null, 1.2); P.slideBack = 0; } }
    if (P.mech || P.kitT > 0 || P.calm) mouse.fire = false; else if (mouse.fire || (mouse.held && P.G.auto)) { if (P.cook) { mouse.fire = false; } else if (P.cool <= 0 && P.reloadT <= 0 && P.draw < .35) { mouse.fire = false; if (P.gun.ammo > 0) P.shoot(); else { Snd.play('click'); P.cool = .25; P.reload(); } } else if (P.cool < -.2 || P.reloadT > 0) mouse.fire = false; }
    for (const i of [...World.loose]) if (i.item && hypot(i.x - P.p[0], i.z - P.p[2]) < 1.1 && abs(i.y - P.p[1]) < 1.6) P.touch(i);
  },
  touch(i) { // things you pick up by walking over them
    const q = i.item, P = this, take = () => { World.loose.splice(World.loose.indexOf(i), 1); Snd.play(q.k === 'med' ? 'heal' : 'pickup'); };
    if (q.k === 'nade' && P.nades < 5) { P.nades++; take(); Game.note('+1 grenade'); } else if (q.k === 'med' && P.kits < 3) { P.kits++; take(); Game.note('+1 health kit'); } else if (q.k === 'c4' && P.c4 < 6) { const n = min(q.n || 1, 6 - P.c4); P.c4 += n; take(); Game.note(`+${n} C4`); }
    else if (GUNS[q.k]) { const own = P.slots.find(s => s && s.k === q.k); if (own && q.k !== 'pistol' && own.res < P.maxRes(q.k)) { const n = q.ammo + q.res; own.res = min(P.maxRes(q.k), own.res + n); take(); Game.note(`+${n} ${GUNS[q.k].name.toLowerCase()} rounds`); } }
  },
  maxRes: k => GUNS[k].mag * 5,
  swap(n) { if (this.mech || this.veh || n === this.cur || !this.slots[n] || this.cook) return; this.cur = n; this.draw = 1; this.reloadT = 0; this.cool = .2; Snd.play('click', null, .6); },
  reload() { if (this.mech || this.veh || this.kitT > 0) return; const g = this.gun; if (this.reloadT <= 0 && g.ammo < this.G.mag && g.res > 0 && !this.dead) { this.reloadT = this.G.reload; Snd.play('click', null, .9); } else if (g.ammo <= 0 && g.res <= 0 && this.cur) { this.swap(0); Game.note('Out of ammunition'); } },
  shoot() {
    const P = this, G = P.G, g = P.gun; g.ammo--; P.cool = G.cd; P.reveal = .9; const m = xfPt(Game.cam.m, P.mech ? [.5, -.34, -1.4] : [lerp(.13, 0, P.ads), -.1, g.k === 'pistol' ? -.62 : -.95]), base = lerp(G.spread + P.guard * (g.k === 'pistol' ? .006 : .022) + hypot(P.v[0], P.v[2]) * .0022 + P.recoil * .12, G.ads, P.ads) * (P.crouched ? .7 : 1);
    for (let i = 0; i < (G.pellets || 1); i++) { const a = rnd(2 * PI), r = sqrt(rnd()) * base, c = Game.cam.m, d = V.norm(V.add(V.add(dirOf(P.yaw, P.pitch), [c[0], c[1], c[2]], cos(a) * r), [c[3], c[4], c[5]], sin(a) * r)); Game.fire('player', P.eye(), d, G.speed, G.dmg, V.sub(m, P.eye()), i, G.block); }
    Fx.light(m, [9, 6, 3], 9, .05); Fx.puff(m, dirOf(P.yaw, P.pitch), [.5, .5, .5], G.pellets ? 3 : 1, .04, .14); Game.flashT = .035; Snd.play(G.snd, null, .85); P.recoil = min(.14, P.recoil + lerp(.035, .022, P.ads) * G.kick); P.pitch = min(1.5, P.pitch + .006 * G.kick); P.yaw += rnd(-.004, .004) * G.kick; P.kickZ = 1; P.slideBack = 1; Game.shake(.03 + .05 * (G.kick > 2)); Game.noise(P.p, 34, true);
    const e = xfPt(Game.cam.m, P.mech ? [.75, -.75, -.9] : [lerp(.17, .02, P.ads), -.09, -.4]), r = [cos(P.yaw), 0, -sin(P.yaw)]; Fx.part(e, V.add(V.add(V.mul(r, rnd(1.2, 2)), P.v), [0, rnd(1.4, 2.2), 0]), 2.5, G.pellets ? .04 : .022, G.pellets ? [.6, .08, .05] : [.75, .52, .18], { chip: 1, g: 11, r: rnd(6), mat: 5 });
  },
  boot() { if (this.calm) return; // a kick: opens drywall, shoves furniture, floors soldiers
    const P = this; if (P.veh) { P.veh.view = P.veh.view ? 0 : 1; return; } if (P.bootT > 0 || P.dead || P.slideT > 0) return; if (P.mech) { P.bootT = 1; Game.later(.12, () => P.mech && stompAt(P, 'player')); return; } P.bootT = .42; Snd.play('scrape', null, .4);
    Game.later(.13, () => {
      const o = P.eye(), f = dirOf(P.yaw), d = V.norm([f[0], -.28, f[2]]); let any = false; for (const e of Game.foes()) { const q = V.sub(e.p, P.p), l = hypot(q[0], q[2]); if (l < 1.9 && (q[0] * f[0] + q[2] * f[2]) / (l || 1) > .5) { e.hurt(70, V.norm([f[0], .3, f[2]]), 'body', 5); e.v = V.mul(f, 6); Game.mark(e.dead); any = true; } }
      const h = World.ray(o, d, 1.75, { glass: 1 }); if (h && h.s.x0 !== undefined) { const at = V.add(o, d, h.t); any = true; if (h.s.glass) Game.smash(h.s, V.mul(f, 5)); else if (h.s.prop) { const p = h.s.prop; if (!(p.act && !p.state && World.shoveDir(p, p.x + f[0] * 5, p.z + f[2] * 5) && P.heave({ p, dir: World.shoveDir(p, p.x + f[0] * 5, p.z + f[2] * 5) }))) { World.hurtProp(p, 12, f, 4); Fx.puff(at, h.n, [.4, .4, .4], 3, .12, .4); } } else if (h.s.pn) { World.blast(V.add(at, f, .1), .75, 13, 3); Fx.puff(at, h.n, [.5, .5, .48], 4, .2, .5); } }
      World.kickLoose(V.add(P.p, f, .8), 1.2, 6); if (any) { Snd.play('kick', null, 1.2); Game.shake(.22); Game.noise(P.p, 12); }
    });
  },
  startThrow() { if (!this.calm && !this.mech && !this.veh && this.kitT <= 0 && this.nades > 0 && !this.cook && !this.dead) { this.cook = 1; this.reloadT = 0; Snd.play('pin'); } },
  arc() { const d = dirOf(this.yaw, this.pitch + .16); return [V.add(this.eye(), dirOf(this.yaw), .25), V.add(V.mul(d, 15.5), this.v, .35)]; },
  endThrow() { if (!this.cook) return; this.cook = 0; if (this.dead) return; this.toss = 1; this.nades--; Game.grenade(...this.arc()); Snd.play('scrape', null, .3); },
  heave(t) { if (!t || !World.shove(t.p, t.dir)) return false; Fx.shove(t.p); Game.shake(.12); this.kickZ = .8; return true; },
  rig() { if (this.mech || this.veh) return null; let b = null, bd = 9; const f = dirOf(this.yaw); for (const r of World.rigs) { if (!r.use || r.off || abs(this.p[1] - r.p[1]) > (r.tall || 2)) continue; const q = [r.p[0] - this.p[0], r.p[2] - this.p[2]], d = hypot(...q); if (d > (r.reach || 2.1) || d > bd || (!r.any && d > .6 && (q[0] * f[0] + q[1] * f[2]) / d < .5)) continue; b = r; bd = d; } return b; },
  ride() { const f = dirOf(this.yaw); return this.mech || this.veh ? null : Game.vehicles.find(v => { const q = [v.p[0] - this.p[0], v.p[2] - this.p[2]], d = hypot(...q); return d < v.r + 2 && abs(v.p[1] - this.p[1]) < 4.2 && (d < 1.2 || (q[0] * f[0] + q[1] * f[2]) / d > .1); }); },
  interact() {
    if (Game.talk) { Story.next(); return; } if (this.veh) { this.veh.leave(this); return; } { const r = this.rig(); if (r) { r.use(); return; } const v = this.ride(); if (v) { v.enter(this); return; } }
    if (this.mech) { if (this.mech.boot <= 0) Suit.leave(this); return; } const u = this.suit(); if (u) { Suit.enter(this, u); return; } if (this.kitT > 0) return;
    const i = this.item(); if (!i) { this.heave(this.target()); return; } const q = i.item, P = this; World.loose.splice(World.loose.indexOf(i), 1); Snd.play('pickup');
    if (GEAR[q.k]) { const g = P.gear; if (g) Game.putItem(g.k, [P.p[0], 1, P.p[2]], { hp: g.hp, ch: g.ch }, dirOf(P.yaw)); P.gear = { k: q.k, hp: q.hp, ch: q.ch, on: q.k === 'shield' ? 1 : 0 }; Game.note(q.k === 'shield' ? 'Shield up. 3 lowers it, aiming looks past it' : 'Cloak ready. Press 3 to vanish'); return; }
    const old = P.slots[1]; if (old) Game.putItem(old.k, [P.p[0], 1, P.p[2]], { ammo: old.ammo, res: old.res }, dirOf(P.yaw)); P.slots[1] = { k: q.k, ammo: min(q.ammo, GUNS[q.k].mag), res: q.res }; P.cur = 1; P.draw = 1; P.reloadT = 0; P.cool = .25;
  },
  suit() { const f = dirOf(this.yaw); return Game.suits.find(s => { const q = [s.p[0] - this.p[0], s.p[2] - this.p[2]], d = hypot(...q); return d < 2.1 && (q[0] * f[0] + q[1] * f[2]) / (d || 1) > .3; }); },
  item() { if (this.mech) return null; let b = null, bd = 1.9; const f = dirOf(this.yaw); for (const i of World.loose) if (i.item && (GEAR[i.item.k] ? !(this.gear && this.gear.k === i.item.k && (this.gear.hp || 0) >= (i.item.hp || 0)) : GUNS[i.item.k] && !this.slots.some(s => s && s.k === i.item.k))) { const q = [i.x - this.p[0], i.z - this.p[2]], d = hypot(...q); if (d < bd && (d < .7 || (q[0] * f[0] + q[1] * f[2]) / d > .5)) { b = i; bd = d; } } return b; },
  target() { // what the E key would shove
    if (this.mech) return null; const f = dirOf(this.yaw); let b = null; for (const p of World.props) {
      if (!p.act || p.state || abs(p.y - this.p[1]) > .7 || abs(p.x - this.p[0]) > 4 || abs(p.z - this.p[2]) > 4) continue; const x = clamp(this.p[0], p.box.x0, p.box.x1) - this.p[0], z = clamp(this.p[2], p.box.z0, p.box.z1) - this.p[2], d = hypot(x, z), q = V.norm([p.x - this.p[0], 0, p.z - this.p[2]]); if (d > 1.25 || q[0] * f[0] + q[2] * f[2] < .45) continue;
      const dir = World.shoveDir(p, p.x + f[0] * 5, p.z + f[2] * 5); if (!dir || dir[0] * f[0] + dir[1] * f[2] < -.35) continue; if (!b || d < b.d) b = { p, dir, d };
    } return b;
  },
  camera() { const P = this; if (P.veh) return P.veh.camera(P); const b = P.bob * (1 - P.ads * .7), e = P.eye(), s = Game.trauma ** 2, t = Game.real * 31; e[1] += -P.lift - P.dip + sin(P.bobT * 2) * .018 * b; const m = xf(...e, P.yaw + sin(t * 1.1) * s * .05, P.pitch + P.recoil + sin(t * 1.3 + 2) * s * .05 - (P.bootT > 0 && !P.mech ? .05 * sin(PI * P.bootT / .42) : 0), P.roll - P.lean * .16 + sin(t * .9 + 4) * s * .06); return { m, fov: lerp(P.mech ? 1.34 : 1.28, P.gun.k === 'rifle' ? .82 : .98, P.ads) + .09 * clamp((hypot(P.v[0], P.v[2]) - 5) / 3) + .06 * Game.slow }; },
};

// ---------- game ----------
const Game = {
  mode: 'menu', time: 0, real: 0, slow: 0, slowOn: false, trauma: 0, cam: { m: xf(12, 1.6, 12), fov: 1.2 }, squads: [], corpses: [], bullets: [], grenades: [], queue: [], kills: 0, flashT: 0, hurtFx: 0, dmgDir: null, fog: [.008, .011, .015, .022],
  vehicles: [], talk: null, story: 0, charges: [], rockets: [], suits: [],
  foes() { const r = []; for (const s of this.squads) for (const e of s.alive) if (!e.dead) r.push(e); return r; },
  actors() { return this._actors || (this._actors = Player.p ? [Player, ...this.foes()] : []); },
  fighting() { return this.squads.some(s => s.mode === 'fight' && s.alive.length); },
  later(t, f) { this.queue.push({ t, f }); },
  reset() { Object.assign(this, { squads: [], corpses: [], bullets: [], grenades: [], charges: [], rockets: [], suits: [], vehicles: [], talk: null, met: {}, queue: [], kills: 0, slow: 0, slowOn: false, trauma: 0, hurtFx: 0, time: 0, _actors: null }); Fx.clear(); Snd.engine('heli', 0, 0); },
  // A level is built a little per frame behind a dark screen; L.ready() then puts the player and everybody else in it
  enter(L) { this.reset(); this.L = L; World.load(L); this.fade(1, L.title || '', L.sub || ''); this.loadT = 0; },
  loadTick(rdt) { this.real += rdt; this.loadT += rdt; if (World.job && World.loadStep(14) < 1) return true; if (this.loadT < (this.L.hold || 1.6)) return true; const L = this.L; this.L = null; World.refreshNow(); L.ready(L); World.cell = null; World.follow(Player, 0, true); if (World.cell) this.fog = [...World.cell.fog]; this.fade(0); return false; },
  fade(v, t, s) { const f = $('fade'); f.style.opacity = v; if (v) { f.firstElementChild.textContent = t; f.lastElementChild.textContent = s; } },
  // A squad somewhere in particular
  band(p, kinds, r = 5) { const sp = []; for (let t = 0; t < 300 && sp.length < kinds.length; t++) { const q = r + t * .03, x = p[0] + rnd(-q, q), z = p[2] + rnd(-q, q), k = World.ci(x, z, p[1] + .2); if (x < World.ox + 2 || z < World.oz + 2 || x > World.ox + World.SPAN - 2 || z > World.oz + World.SPAN - 2 || World.walk[k] || abs(World.cy(k) - p[1]) > (World.hm ? 5 : .6) || sp.some(q => hypot(q[0] - x, q[1] - z) < 1)) continue; sp.push([x, z, World.cy(k)]); } if (!sp.length) return null; const s = new Squad(sp, kinds); this.squads.push(s); this._actors = null; return s; },
  start(area = 'office') {
    this.reset(); this.story = 0; this.L = null; const c = World.begin(area), k = World.nearestFree(c.x + 12, c.z + 18); Player.reset(World.cx(k), World.cz(k), 0);
    World.follow(Player, 0, true); let n = 0; for (const q of World.cells.values()) if (q !== c) this.populate(q, ++n < 3); this.msg('', 0); $('subs').textContent = ''; this.onArea(c, false);
  },
  free(c, tries = 60, l) { for (let t = 0; t < tries; t++) { const x = c.x + rnd(1.5, 22.5), z = c.z + rnd(1.5, 22.5), s = l === undefined ? floor(rnd(c.tiers)) : l, k = World.ci(x, z, s * ST); if (!World.walk[k] && abs(World.cy(k) - s * ST) < (World.hm ? 99 : .1)) return [x, z, World.cy(k)]; } return null; },
  // Stock an area that has just come into being
  populate(c, sure) {
    const D = World.depth, alive = this.foes().length; if (c.type === 'void') return;
    const n = min(2 + floor((D + 1) / 3) + opts.diff - (D < 2 ? 1 : 0) + floor(rnd(1.6)), 6); if (alive + n <= 9 + opts.diff * 2 && (sure || rnd() < .62)) {
      const a = this.free(c), sp = []; if (a) for (let t = 0; t < 80 && sp.length < n; t++) { const x = a[0] + rnd(-5, 5), z = a[1] + rnd(-5, 5); if (World.within(c, x, z) && !World.walk[World.ci(x, z, a[2])] && !sp.some(q => hypot(q[0] - x, q[1] - z) < 1)) sp.push([x, z, a[2]]); }
      if (sp.length) { const kinds = sp.map((_, i) => i === 0 && D > 1 && rnd() < .6 ? 'shotgun' : rnd() < .4 ? 'smg' : 'rifle'), M = this.met; let i = 0; // specials appear one by one, then mix
        for (const [k, from, p] of [['mech', 2, .13], ['shield', 0, .24], ['wraith', 1, .2], ['sapper', 1, .24]]) if (i < sp.length - (D < 2 ? 1 : 0) && D >= from && !(k === 'mech' && this.foes().some(e => e.mech)) && rnd() < (M[k] ? p + .015 * D : D > from ? .75 : .4)) { kinds[i++] = k; M[k] = 1; if (D < 3 || k === 'mech') break; }
        this.squads.push(new Squad(sp, kinds)); }
    }
    const put = (k, p) => { const q = rnd() < p && this.free(c); if (q) this.putItem(k, [q[0], q[2] + .05, q[1]], GUNS[k] && { ammo: GUNS[k].mag, res: GUNS[k].mag * 2 }); }; put('med', .6); put('med', .2); put('nade', .55); put('nade', .25); put('c4', .6); put('c4', .3); put(pick(['rifle', 'smg', 'shotgun']), D < 1 ? .5 : .2);
  },
  putItem(k, p, q = {}, d) { World.loose.push({ kind: 'item', item: { k, ...q }, x: p[0], y: p[1], z: p[2], v: d ? [d[0] * 3, 2, d[2] * 3] : [0, 0, 0], r: [rnd(6), 0, GUNS[k] ? PI / 2 : 0], w: [0, 0, 0], draw: M => GUNS[k] ? gunModel(k, M, SOLID) : k === 'nade' ? grenadeModel(M, SOLID) : k === 'c4' ? c4Model(xfMul(M, xf(0, .02, 0, 0, -PI / 2)), SOLID, sin(this.real * 5) > .7) : k === 'shield' ? shieldModel(xfMul(M, xf(0, .05, 0, 0, -PI / 2)), SOLID, (q.hp || 260) / 260) : k === 'cloak' ? cloakModel(M, SOLID) : medkit(M) }); },
  putSuit(s) { s.solid = { x0: s.p[0] - .55, x1: s.p[0] + .55, y0: s.p[1], y1: s.p[1] + 2.1, z0: s.p[2] - .55, z1: s.p[2] + .55, suit: s }; s.open = 0; this.suits.push(s); World.solids.push(s.solid); World.dirty = true; return s; },
  // ---------- charges and rockets ----------
  charge(p, n, own, t, s) {
    const c = { p: [...p], n, own, t: t || 0, max: t, v: [0, 0, 0], stuck: 1, wary: new Set(), chk: .3, spin: 0, beep: 0 }; this.charges.push(c); this.stick(c, s); return c;
  },
  stick(c, s) { c.stuck = 1; c.v = [0, 0, 0]; const p = s && s.prop; if (p) { const M = World.propXf(p), inv = v => [0, 3, 6].map(i => v[0] * M[i] + v[1] * M[i + 1] + v[2] * M[i + 2]); c.on = { prop: p, p: inv(V.sub(c.p, [M[9], M[10], M[11]])), n: inv(c.n) }; } else c.on = null; Snd.play('plant', c.p, 1.4); if (c.own === 'player') for (const e of this.foes()) if (V.dist(e.p, c.p) < 6 && rnd() < .3 && World.los(e.J.he, V.add(c.p, c.n, .1))) c.wary.add(e); },
  blowCharge(c) { const i = this.charges.indexOf(c); if (i < 0) return; this.charges.splice(i, 1); this.boomAt(V.add(c.p, c.n, .05), 1.3, 125); for (const q of this.charges) if (V.dist(q.p, c.p) < 3 && !q.lit2) { q.lit2 = 1; this.later(rnd(.05, .16), () => this.blowCharge(q)); } },
  threat(e) { const g = this.grenades.find(g => d2(g.p, e.p) < 4.2); if (g) return g; return this.charges.find(c => (c.t > 0 || c.wary.has(e)) && d2(c.p, e.p) < 4.8); },
  stepCharges(dt) {
    for (const c of [...this.charges]) {
      if (c.on && c.on.foe) c.p = V.add(c.on.foe.J.ne, c.on.off); else if (c.on && c.on.prop) { if (c.on.prop.gone) { c.on = null; c.stuck = 0; } else { const M = World.propXf(c.on.prop); c.p = xfPt(M, c.on.p); c.n = V.sub(xfPt(M, c.on.n), [M[9], M[10], M[11]]); } }
      else if (c.stuck && (c.chk -= dt) < 0) { c.chk = .25; const h = World.ray(V.add(c.p, c.n, .06), V.mul(c.n, -1), .2); if (!h) c.stuck = 0; }
      if (!c.stuck) { c.v[1] -= 12 * dt; c.spin += dt * 7; const l = V.len(c.v) * dt; if (l > 1e-5) { const d = V.norm(c.v), h = World.ray(c.p, d, l + .04, { glass: 1 }); let e = null; if (c.own === 'player') for (const q of this.foes()) { const t = q.hitTest(c.p, d, h ? h.t : l + .1); if (t) { e = q; break; } } if (e) { c.stuck = 1; c.n = V.mul(d, -1); c.on = { foe: e, off: V.add(V.mul(d, e.mech ? -.55 : -.2), [0, -.1, 0]) }; Snd.play('plant', c.p, 1.4); } else if (h && h.s.glass) this.smash(h.s, c.v); else if (h) { c.p = V.add(c.p, d, h.t); c.n = h.n; this.stick(c, h.s); } else c.p = V.add(c.p, c.v, dt); } if (c.p[1] < -2 || !World.cellAt(c.p[0], c.p[2])) { this.charges.splice(this.charges.indexOf(c), 1); continue; } }
      if ((c.beep -= dt) < 0) { c.beep = c.t > 0 ? max(.08, c.t * .18) : 1.1; c.lit = .09; Snd.play('beep', c.p, c.t > 0 ? 1.8 : .35); } c.lit -= dt; if (c.t > 0 && (c.t -= dt) <= 0) this.blowCharge(c);
    }
  },
  rocket(own, p, d) { this.rockets.push({ own, p: [...p], d, run: 0 }); Snd.play('rocket', own === 'player' ? null : p, 1.3); Fx.light(p, [10, 6, 3], 8, .1); Fx.puff(p, V.mul(d, -1), [.6, .6, .6], 6, .15, .4, 2); this.noise(p, 30, true); },
  stepRockets(dt) {
    for (const r of [...this.rockets]) { const l = (r.sp || 24) * dt, h = World.ray(r.p, r.d, l, { glass: 1 }); let t = h ? h.t : l, hit = !!h; if (r.seek) { const q = r.seek, at = q.J ? q.J.ne : q.box && !q.gone ? [q.x, q.y + q.h * .6, q.z] : q.veh && q.p ? V.add(q.p, [0, 1, 0]) : null; if (at && !q.dead) { const w = V.norm(V.sub(at, r.p)); if (V.dot(w, r.d) > -.1) r.d = V.norm(V.mix(r.d, w, min(1, dt * (r.turn || 5)))); } } if (h && h.s.glass) { this.smash(h.s, V.mul(r.d, 8)); hit = false; } if (r.own === 'player') { for (const e of this.foes()) { const q = e.hitTest(r.p, r.d, t); if (q) { t = q.t; hit = true; } } } else if (V.len(V.sub(Player.at(1.1), V.add(r.p, r.d, t))) < (Player.veh ? 2.2 : .7)) hit = true; r.p = V.add(r.p, r.d, hit ? max(0, t - .1) : t); r.run += l; if (r.run > .8) Fx.part(V.add(r.p, r.d, -.2), [rnd(-.2, .2), rnd(0, .3), rnd(-.2, .2)], rnd(.4, .9), .09, [.55, .54, .52], { soft: 1, a: .35, grow: .25, drag: 2 }); if (hit || r.run > (World.level ? 260 : 60) || (!World.cellAt(r.p[0], r.p[2]) && !(World.level && r.run < 90))) { this.rockets.splice(this.rockets.indexOf(r), 1); if (hit) this.boomAt([r.p[0], max(World.floor(r.p[0], r.p[2]) + .05, r.p[1]), r.p[2]], r.pow || (r.own === 'player' ? .95 : .7), 85); } }
  },
  drop(e) { if (e.nades > 0 || rnd() < .3) this.putItem('nade', [e.p[0], e.p[1] + .6, e.p[2]], {}, [rnd(-.6, .6), 0, rnd(-.6, .6)]); if (rnd() < .22) this.putItem('med', [e.p[0], e.p[1] + .6, e.p[2]], {}, [rnd(-.6, .6), 0, rnd(-.6, .6)]); },
  holds(c) { return this.suits.some(s => World.within(c, s.p[0], s.p[2])) || this.charges.some(s => World.within(c, s.p[0], s.p[2])) || this.squads.some(s => s.contact && s.time - s.lk.t < 20 && s.alive.some(e => World.within(c, e.p[0], e.p[2]))); },
  clearCell(c) { for (const s of this.squads) { for (const e of s.alive) if (World.within(c, e.p[0], e.p[2])) { s.release(e); e.dead = 1; } s.alive = s.alive.filter(e => !e.dead); } this.squads = this.squads.filter(s => s.alive.length); this.corpses = this.corpses.filter(e => !World.within(c, e.p[0], e.p[2])); this.grenades = this.grenades.filter(g => !World.within(c, g.p[0], g.p[2])); this.charges = this.charges.filter(g => !World.within(c, g.p[0], g.p[2])); this.suits = this.suits.filter(g => { const q = World.within(c, g.p[0], g.p[2]); if (q) g.solid.gone = 1; return !q; }); World.solids = World.solids.filter(s => !s.suit || !s.gone); this._actors = null; },
  onArea(c, fresh) { if (this.mode === 'menu') return; if (c.name) { $('area').textContent = c.name; $('area').style.opacity = 1; this.areaT = 3.2; } if (this.story) return; if (fresh && World.depth > opts.best) { opts.best = World.depth; saveOpts(); } if (c.type === 'void') { Snd.play('growl', null, 1.1); c.growl = 1; } },
  onShift(c) { if (c.type === 'void' || rnd() < .4) Snd.play('growl', V.add(Player.p, V.mul(dirOf(Player.yaw), -7)), c.type === 'void' ? 1.6 : .9); if (rnd() < .5) c.power = .25; },
  onContact() { if (this.mode === 'play') Snd.play('radio', null, 1.5); }, onKill(e) { this.kills++; this.corpses.push(e); if (this.corpses.length > 10) this.corpses.shift(); this._actors = null; },
  say(e, text) { if (V.dist(e.p, Player.p) > 30) return; const s = $('subs'), d = document.createElement('div'); d.innerHTML = `<b>${['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot'][e.id % 6]}</b> `; d.append(text); s.append(d); while (s.children.length > 3) s.firstChild.remove(); setTimeout(() => d.remove(), 2600); Snd.speak(text, e.id, e.p); },
  note(t) { $('note').textContent = t; $('note').style.opacity = 1; this.noteT = 1.6; },
  noise(p, r, loud) { for (const s of this.squads) s.hear(p, r, loud); }, shake(a) { this.trauma = min(1, this.trauma + a); },
  fire(own, p, d, sp, dmg, off, i = 0, block = 1.2) { this.bullets.push({ own, p: [...p], d, sp, dmg, block, off: off || [0, 0, 0], run: 0, near: new Set() }); if (own !== 'player' && !i) { Fx.muzzle(p, d, 1); Snd.play(own.G.snd, p, 1.25); } },
  grenade(p, v) { this.grenades.push({ p, v, t: 2.4, spin: 0, beep: 0 }); Snd.play('click', p, 2); },
  smash(s, v) { if (!World.breakGlass(s)) return; const c = [(s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, (s.z0 + s.z1) / 2]; Snd.play('glass', c, 1.5); for (let i = 0; i < 46; i++) Fx.part([rnd(s.x0, s.x1), rnd(s.y0, s.y1), rnd(s.z0, s.z1)], [v[0] * rnd(.05, .4) + rnd(-1, 1), rnd(-.5, 1.4), v[2] * rnd(.05, .4) + rnd(-1, 1)], rnd(1, 3), rnd(.02, .07), [.55, .72, .74], { chip: 1, g: 11, r: rnd(.1, 6) }); this.noise(c, 16); },
  mark(kill) { const m = $('mark'); m.className = ''; void m.offsetWidth; m.className = kill ? 'kill' : 'hit'; Snd.play(kill ? 'kill' : 'hit'); },
  hurtPlayer(n, from, shove) {
    const P = Player; if (P.dead || this.mode !== 'play' || P.grace > 0 || this.talk) return; n *= [.7, 1.2, 1.7][opts.diff] * (this.story ? .65 : 1); P.reveal = .5; if (P.veh) { P.veh.hurt(n); this.dmgDir = { p: [...from], t: 1 }; return; }
    if (P.mech && P.mech.field) { const m = P.mech, d = V.norm(V.sub(from, V.add(P.p, [0, 1.3, 0]))); m.fe -= n / 300; m.fhit = 1; m.hits.push({ d, t: 1 }); if (m.hits.length > 6) m.hits.shift(); Snd.play('fizz', null, .7); this.shake(.02); if (m.fe <= 0) { m.fe = 0; m.field = 0; m.fdown = 3; Snd.play('glass', null, 1); this.note('Force field down'); } return; }
    if (P.mech) { const m = P.mech, o = m.armor; m.armor -= n; this.shake(.05 + n * .004); this.dmgDir = { p: [...from], t: 1 }; if (o >= 130 && m.armor < 130) { this.note('Armour failing'); Snd.play('lock', null, .7); } if (m.armor <= 0) Suit.leave(P, true); return; } P.hp -= n; P.hurtT = 0; this.hurtFx = min(1, this.hurtFx + n * .03); this.shake(.1 + n * .01); Snd.play('hurt', null, .8); this.dmgDir = { p: [...from], t: 1 };
    if (shove) { const d = V.norm([P.p[0] - from[0], 0, P.p[2] - from[2]]); P.v[0] += d[0] * 4; P.v[2] += d[2] * 4; } if (P.hp <= 0) { P.hp = 0; P.dead = true; P.cook = 0; this.slowOn = false; mouse.fire = mouse.held = mouse.aim = false; if (this.story) this.msg('You died in there', 1e9, 'It is only a dream. Press Enter to dream it again.'); else this.msg('You were outmaneuvered', 1e9, `${World.depth + 1} areas deep, ${this.kills} soldiers down. Deepest run: ${opts.best + 1}. Press Enter to try again.`); }
  },
  msg(t, dur, sub = '') { $('msg').innerHTML = ''; if (t) { const a = document.createElement('div'), b = document.createElement('small'); a.textContent = t; b.textContent = sub; $('msg').append(a, b); } $('msg').style.opacity = t ? 1 : 0; this.msgT = dur; },
  boomAt(p, k = 1, pow) { // every explosion: hurts people, breaks blocks, wrecks furniture, sets off its neighbours
    Fx.boom(p, k); this.shake(clamp(1.1 * k - V.dist(p, Player.p) * .06)); this.noise(p, 40); const c = V.add(p, [0, .35, 0]), R = 5 * k;
    for (const s of World.near(c[0], c[2], R)) if (s.glass) this.smash(s, [rnd(-6, 6), 0, rnd(-6, 6)]);
    for (const e of this.foes()) { const d = V.dist(e.J.pe, c); if (d < R && World.los(c, e.J.ne)) e.hurt(190 * k * (1 - d / R), V.norm(V.add(V.sub(e.J.pe, c), [0, 1, 0])), 'body', 8); }
    const d = V.dist(Player.eye(), c); if (d < R * 1.1 && (World.los(c, Player.eye()) || World.los(c, V.add(Player.p, [0, .4, 0])))) this.hurtPlayer(95 * k * (1 - d / (R * 1.1)), p, true);
    for (const q of [...World.props]) { const b = q.box, v = V.sub([clamp(c[0], b.x0, b.x1), clamp(c[1], b.y0, b.y1), clamp(c[2], b.z0, b.z1)], c), l = V.len(v); if (l > 4.2 * k) continue; const dir = V.norm(V.add(V.sub([q.x, q.y + .6, q.z], c), [0, .2, 0])); World.hurtProp(q, 80 * k * (1 - l / (4.2 * k)), dir, 7); if (!q.gone && !q.body) { const m = clamp(q.w * q.h * q.d * .2, .05, 1.6), o = [q.x + rnd(-.4, .4) * q.w, q.y + q.h * rnd(.1, .6), q.z + rnd(-.4, .4) * q.d]; if (!(KIND[q.k].fell && l > 1.5)) Phys.fromProp(q, o, V.mul(dir, 7.5 * (1 - l / (4.5 * k)) * k * m ** .62)); } }
    const broke = World.ver; World.blast(c, 3.3 * k, (pow || 62) * k, 8); World.kickLoose(p, 5 * k, 11); this.breakLamps(c, 3.2 * k); for (const s of this.squads) if (s.contact && s.alive.length && rnd() < .4) this.later(.9, () => s.alive[0] && World.dirty !== broke && s.say(s.alive[0], 'breach'));
  },
  breakLamps(c, r) { const q = World.cellAt(c[0], c[2]); if (q) for (const l of q.lamps) if (!l.dead && !l.hide && V.dist([l.x, l.y, l.z], c) < r) this.killLamp(q, l); },
  killLamp(c, l) { l.dead = 1; c.redraw = 1; c.rebake = .05; const p = [l.x, l.y - .05, l.z]; Fx.sparks(p, [0, -1, 0], 22, 4); Fx.light(p, [6, 5, 3], 6, .12); Snd.play('glass', p, .8); },
  slam(b, at, v) { // something heavy has landed
    const E = b.m * v * v, metal = b.prop ? KIND[b.prop.k].metal : b.stuff === 'steel'; Snd.play(E > 22 ? 'collapse' : metal ? 'crash' : b.prop ? 'wood' : 'rubble', at, clamp(E * .09, .25, 2.2)); if (E > 2) this.noise(at, min(24, 9 + E * .5)); this.shake(clamp(E * .012 - V.dist(at, Player.p) * .03, 0, .6)); const raw = b.prop ? [.4, .39, .37] : V.mix(STUFF[b.stuff].raw, [.5, .5, .48], .5);
    if (E > .5 && !(b.prop && at[1] > .5)) Fx.puff([at[0], at[1] + .08, at[2]], [0, .5, 0], raw, min(9, 1 + floor(E * .5)), .2 + min(.4, E * .02), .45, 1 + min(2, E * .06)); if (metal && v > 3) Fx.sparks(at, [0, 1, 0], 6, 4);
  },
  stepBullets(dt) {
    const B = this.bullets; for (let i = B.length - 1; i >= 0; i--) {
      const b = B[i]; if (!b) continue; let left = b.sp * dt, dead = false, guard = 0;
      while (left > 0 && !dead && guard++ < 5) {
        const h = World.ray(b.p, b.d, left, { glass: 1 }); let t = h ? h.t : left, hit = h, who = null, part;
        if (b.own === 'player') for (const e of this.foes()) { const q = e.hitTest(b.p, b.d, t); if (q) { t = q.t; who = e; part = q.part; } else if (!b.near.has(e)) { const r = V.sub(e.J.ne, b.p), k = V.dot(r, b.d); if (k > 0 && k < left && V.len(V.sub(r, V.mul(b.d, k))) < 1.1) { b.near.add(e); e.supp = min(1.6, e.supp + .42); } } }
        else if (!Player.dead) { const P = Player; for (const y of [P.eyeH - .02, P.eyeH * .62, P.eyeH * .28]) { const c = P.at(y), r = V.sub(c, b.p), k = V.dot(r, b.d), m = V.len(V.sub(r, V.mul(b.d, k))); if (k > 0 && k < t && m < (P.veh ? 1.25 : P.mech ? .5 : .23)) { t = k; who = P; } else if (k > 0 && k < left && m < 1.3 && !b.near.size) { b.near.add(P); Snd.play('whiz', V.add(b.p, b.d, k), 1.2); this.shake(.04); } } }
        const cell = World.cellAt(b.p[0], b.p[2]); if (cell) for (const l of cell.lamps) if (!l.dead && !l.hide) { const r = V.sub([l.x, l.y, l.z], b.p), k = V.dot(r, b.d); if (k > 0 && k <= t + .1 && V.len(V.sub(r, V.mul(b.d, k))) < .42) this.killLamp(cell, l); }
        for (const l of World.loose) { if (l.item) continue; const r = [l.x - b.p[0], l.y + .12 - b.p[1], l.z - b.p[2]], k = V.dot(r, b.d); if (k > 0 && k < t && V.len(V.sub(r, V.mul(b.d, k))) < (l.kind === 'monitor' ? .24 : l.kind === 'chair' ? 0 : .08)) { l.on = null; l.sleep = 0; l.v = [b.d[0] * 3 + rnd(-1, 1), rnd(1.5, 3), b.d[2] * 3 + rnd(-1, 1)]; l.w = [rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)]; if (l.kind === 'monitor' && !l.dead) { l.dead = 1; Fx.sparks([l.x, l.y + .25, l.z], [0, 1, 0], 12, 4); Snd.play('glass', [l.x, l.y, l.z], .5); } } }
        const at = V.add(b.p, b.d, t), bomb = this.charges.find(c => { const r = V.sub(c.p, b.p), k = V.dot(r, b.d); return k > 0 && k <= t + .12 && V.len(V.sub(r, V.mul(b.d, k))) < .13; }); if (bomb) { this.later(.01, () => this.blowCharge(bomb)); break; }
        if (who === Player && Player.guarding && V.dot(b.d, dirOf(Player.yaw)) < -.45) { const g = Player.gear, q = V.add(Player.eye(), b.d, -.6); g.hp -= b.dmg * 1.6; Player.plateKick = 1; Snd.play('shield', null, .6); Fx.sparks(q, V.mul(b.d, -1), 5, 3); this.shake(.06); if (g.hp <= 0) { Player.gear = null; Snd.play('glass', null, 1); Snd.play('crash', null, .8); this.note('Shield destroyed'); } dead = true; }
        else if (who === Player) { this.hurtPlayer(b.dmg, V.add(b.p, b.d, -3)); dead = true; }
        else if (who && ['plate', 'armor', 'vent', 'glass'].includes(part)) { Fx.sparks(at, V.mul(b.d, -1), part === 'vent' ? 14 : 7, 5); Fx.puff(at, V.mul(b.d, -1), [.4, .4, .4], 1, .07, .3); Snd.play(part === 'plate' ? 'shield' : 'metal', at, 1); who.hurt(b.dmg, b.d, part); if (part !== 'armor' && part !== 'plate' || who.dead) this.mark(who.dead); dead = true; }
        else if (who) { const dm = part === 'head' ? max(60, b.dmg * 3.6) : part === 'body' ? b.dmg : b.dmg * .65; Fx.blood(at, b.d, part === 'head'); Snd.play('flesh', at, 1.4); who.hurt(dm, b.d, part); this.mark(who.dead); dead = true; }
        else if (hit) {
          if (hit.s.glass) { this.smash(hit.s, V.mul(b.d, 9)); b.p = at; left -= t; continue; }
          Fx.impact(at, hit.n, hit.s); if (hit.s.rig && hit.s.rig.shot && b.own === 'player') hit.s.rig.shot(b); const p = hit.s.prop; if (hit.s === 'ceiling') World.hitCeil(at, b.block); if (p) World.hurtProp(p, b.block, b.d, 2.5); else if (hit.s.body) Phys.hurt(hit.s.body, at, b.block, b.d, .12); else if (hit.s.pn) World.hitBlock(hit.s, at, hit.n, b.block, b.d); dead = true;
        }
        if (!dead) { b.p = at; b.run += t; left = 0; }
      }
      if (dead || b.run > (World.level && World.level.field ? 200 : 60)) B.splice(i, 1);
    }
  },
  stepGrenades(dt) {
    const G = this.grenades; for (let i = G.length - 1; i >= 0; i--) {
      const g = G[i]; g.t -= dt; g.spin += dt * V.len(g.v) * 3; g.v[1] -= 12 * dt; const l = V.len(g.v) * dt; if (l > 1e-5) { const d = V.norm(g.v), h = World.ray(g.p, d, l + .05, { glass: 1 }); if (h && h.s.glass) this.smash(h.s, g.v); else if (h) { const k = V.dot(g.v, h.n); if (k < -1) Snd.play('metal', g.p, 1); g.v = V.mul(V.add(g.v, h.n, -1.42 * k), .72); } else g.p = V.add(g.p, g.v, dt); const gy = World.floor(g.p[0], g.p[2]) + .05; if (gy > 0 && g.p[1] < gy) g.p[1] = gy; }
      if ((g.beep -= dt) < 0) { g.beep = max(.07, g.t * .16); Snd.play('beep', g.p, 1.6); g.lit = .06; } g.lit -= dt; if (g.t <= 0) { G.splice(i, 1); this.boomAt(g.p); }
    }
  },
  tick(rdt) {
    if (this.L && this.loadTick(rdt)) return; this.real += rdt; this._actors = null; const P = Player; if (P.meter <= 0) { if (this.slowOn) { this.slowOn = false; Snd.play('slowOut'); } } const want = this.slowOn ? 1 : 0; this.slow = damp(this.slow, want, 7, rdt); if (abs(this.slow - want) < .004) this.slow = want;
    const deadSlow = P.dead ? .35 : 1, ts = lerp(1, .2, this.slow) * deadSlow, dt = rdt * ts, pdt = rdt * lerp(1, .52, this.slow) * deadSlow; this.time += dt; P.meter = clamp(P.meter + (this.slowOn ? -rdt / 6 : rdt / 13));
    if (this.slowOn) { this.heartT = (this.heartT || 0) - rdt; if (this.heartT < 0) { this.heartT = .95; Snd.play('heart', null, .8); } } Snd.slow = this.slow; for (let i = this.queue.length - 1; i >= 0; i--) if ((this.queue[i].t -= dt) <= 0) this.queue.splice(i, 1)[0].f();
    P.update(pdt); World.follow(P, rdt, this.fighting()); World.update(dt, rdt); for (const s of this.squads) if (s.contact || !World.level || !World.level.field || s.alive.some(e => hypot(e.p[0] - P.p[0], e.p[2] - P.p[2]) < 85)) s.update(dt); for (const v of this.vehicles) v.idle(dt); if (this.story) Story.update(dt, rdt); this.squads = this.squads.filter(s => s.alive.length); for (const c of this.corpses) c.ragdoll(dt); this.stepBullets(dt); this.stepGrenades(dt); this.stepCharges(dt); this.stepRockets(dt); for (const s of this.suits) s.open = damp(s.open, 1, 2.2, dt); Fx.update(dt);
    this.trauma = max(0, this.trauma - rdt * 1.7); this.flashT -= rdt; this.hurtFx = damp(this.hurtFx, P.hp < 35 ? .5 : 0, 2.2, rdt); if (this.dmgDir && (this.dmgDir.t -= rdt) < 0) this.dmgDir = null; if ((this.msgT -= rdt) < 0) $('msg').style.opacity = 0; if ((this.areaT -= rdt) < 0) $('area').style.opacity = 0; if ((this.noteT -= rdt) < 0) $('note').style.opacity = 0;
    const c = World.cell, wet = [...World.cells.values()].some(q => q.seen && q.rain); this.wet = damp(this.wet || 0, c && c.rain ? .11 : wet ? .035 : 0, 3, rdt); Snd.rain = this.wet; this.fog = this.fog.map((v, i) => damp(v, (c ? c.fog : this.fog)[i], 2.5, rdt)); if (c && c.type === 'void' && rnd() < rdt * .06) Snd.play('growl', V.add(P.p, [rnd(-14, 14), 0, rnd(-14, 14)]), 1.4);
  },
  // Snow, blown sand or petals around the camera
  weather(at) { const f = World.level && World.level.field && World.level.theme; if (!f || World.level.calm) return; const T = this.time, h = n => n - floor(n), S = 26; for (let i = 0; i < (f === 'desert' ? 70 : 190); i++) { const w = f === 'desert' ? [9, -.1, 2] : f === 'snow' ? [2.2, -2.4, .8] : [.7, -.5, .4], s = h(i * .618), p = [0, 1, 2].map(a => { const v = h(i * [.7548, .5698, .3713][a] + T * w[a] / S * (.7 + s * .6)) * S, o = at[a] - S / 2; return o + mod(v - o, S); }); if (World.hm && p[1] < World.terr(p[0], p[2])) continue; if (f === 'desert') GFX.limb(BLEND, p, V.add(p, [.35, 0, .08]), .004, .002, [.8, .6, .4], { a: .35, e: .3 }); else if (f === 'snow') GFX.put(BLEND, BALL, xf(...p), [.05, .05, .05], [.9, .95, 1], { m: MAT.SOFT, a: .8, e: .5 }); else GFX.put(NOCAST, BOX, xf(...p, i + T * 2, sin(T * 2 + i), T + i), [.05, .004, .035], i % 3 ? [.85, .45, .55] : [.8, .75, .4], { e: .25 }); } },
  draw(rdt) {
    const P = Player; if (this.L) return; GFX.clear(); if (this.mode === 'menu') { const t = this.real * .06, w = this.menuAt; this.cam = { m: xf(w[0] + sin(t) * .5, 1.6, w[1] + cos(t) * .5, w[2] + sin(t * 1.3) * .3, -.05, 0), fov: 1.15 }; } else this.cam = P.camera(); const cam = this.cam, at = [cam.m[9], cam.m[10], cam.m[11]];
    const chunks = World.draw(this.time, cam), seen = p => { const c = World.cellAt(p[0], p[2]); return c && c.seen; }; for (const e of this.foes()) if (seen(e.p)) e.draw(); for (const c of this.corpses) if (seen(c.p)) c.draw(); for (const v of this.vehicles) v.draw(); if (P.veh && this.mode !== 'menu') P.veh.draw(1); if (this.story) Story.draw(rdt); this.weather(at); Fx.draw();
    for (const c of World.cells.values()) if (c.seen && c.rain) { const T = this.time; for (let i = 0; i < 260; i++) { const h = (n => n - floor(n)), x = c.x + .4 + 23.2 * h(i * .7548), z = c.z + .4 + 23.2 * h(i * .5698), y = 8.5 * (1 - h(T * 1.15 + i * .3713)); if (hypot(x - at[0], z - at[2]) > 15) continue; GFX.limb(BLEND, [x, y, z], [x + .02, y + .42, z], .0035, .0035, [.35, .42, .52], { e: .35, a: .35, add: .5 }); if (y < .5) GFX.put(BLEND, BALL, xf(x, .02, z), [.2, .03, .2], [.4, .48, .58], { m: MAT.SOFT, a: .35, e: .3, add: .5 }); } }
    for (const b of this.bullets) { const k = max(0, 1 - b.run / 7), tip = V.add(b.p, b.off, k), L = min(b.run, lerp(1.3, 2.6, this.slow)), tail = V.add(tip, b.d, -L); GFX.limb(BLEND, tail, tip, .003, .012, b.own === 'player' ? [1, .85, .55] : [1, .55, .2], { e: 5, add: 1, a: .9 }); if (this.slow > .1) { GFX.limb(NOCAST, V.add(tip, b.d, -.05), tip, .012, .006, [.7, .45, .2], { m: MAT.METAL }); for (let i = 1; i < 7; i++) { const q = V.add(tip, b.d, -i * .5); if (i * .5 > b.run) break; const s = .05 + i * .025; GFX.put(BLEND, BALL, [...xfLook(q, b.d).slice(0, 9), ...q], [s, s, .6], [.6, .75, .9], { m: MAT.SOFT, a: .16 * this.slow * (1 - i / 7), e: .5, add: .6 }); } } }
    for (const g of this.grenades) { grenadeModel(xf(...V.add(g.p, [0, .03, 0]), g.spin, g.spin * .7), SOLID, g.lit > 0); if (g.lit > 0) Fx.lights.push({ p: V.add(g.p, [0, .2, 0]), c: [3, .2, .1], r: 3, life: .001, max: 1 }); }
    for (const c of this.charges) if (seen(c.p)) { const M = xfLook(c.p, V.mul(c.n, -1), abs(c.n[1]) > .9 ? [1, 0, 0] : [0, 1, 0]); c4Model(c.stuck ? M : xfMul(M, xf(0, 0, 0, c.spin, c.spin * .6)), SOLID, c.lit > 0); if (c.lit > 0) Fx.lights.push({ p: V.add(c.p, c.n, .2), c: [3, .2, .1], r: 3.5, life: .001, max: 1 }); }
    for (const r of this.rockets) { const M = xfLook(r.p, r.d); GFX.put(SOLID, CYL, xfMul(M, xf(0, 0, 0, 0, PI / 2)), [.07, .34, .07], [.2, .21, .15], { m: MAT.PAINT }); GFX.put(BLEND, BALL, local(M, 0, 0, .28), [.18, .18, .5], [1, .6, .2], { m: MAT.SOFT, a: .9, e: 8, add: 1 }); Fx.lights.push({ p: V.add(r.p, r.d, -.3), c: [9, 5, 2], r: 8, life: .001, max: 1 }); }
    for (const s of this.suits) if (seen(s.p)) { mechDraw({ yaw: s.yaw, glass: s.glass, rockets: s.rockets, open: s.open, heat: 0 }, mechPose({ p: s.p, yaw: s.yaw, aimYaw: s.aimYaw, crouch: s.open * .8, pitch: -.25 * s.open })); GFX.put(BLEND, CYL, xf(s.p[0], .03, s.p[2]), [2.2, .02, 2.2], [1, .6, .15], { m: MAT.SOFT, a: .25 + .12 * sin(this.real * 3), e: .8, add: .9 }); }
    if (P.cook && this.mode === 'play') { let [p, v] = P.arc(); for (let i = 0; i < 26; i++) { v = V.add(v, [0, -12 * .05, 0]); const n = V.add(p, v, .05), d = V.sub(n, p), l = V.len(d), h = World.ray(p, V.mul(d, 1 / l), l); if (h) { const q = V.add(p, V.mul(d, 1 / l), h.t); GFX.put(BLEND, BALL, xf(...q), [.5, .5, .5], [1, .45, .15], { m: MAT.SOFT, a: .6, e: 1.5, add: .7 }); break; } p = n; if (i > 2) GFX.put(NOCAST, BALL, xf(...p), [.035, .035, .035], [1, .6, .25], { e: 1.4 }); } }
    for (const l of World.loose) if (l.item && seen([l.x, 0, l.z])) { const a = .22 + .12 * sin(this.real * 3.2); GFX.put(BLEND, BALL, xf(l.x, l.y + .05, l.z), [.8, .3, .8], l.item.k === 'med' ? [.3, 1, .5] : l.item.k === 'nade' || l.item.k === 'c4' ? [1, .5, .15] : GEAR[l.item.k] ? [.8, .45, 1] : [.5, .75, 1], { m: MAT.SOFT, a, e: .8, add: .9 }); }
    if (opts.ai) for (const e of this.foes()) { if (V.dist(e.p, P.p) > 28) continue; let q = [e.p[0], .06, e.p[2]]; for (const w of e.path || []) { const n = [w.x, .06, w.z]; GFX.limb(NOCAST, q, n, .02, .02, e.role === 'flank' ? [1, .5, .1] : [.2, .7, 1], { e: 1.5 }); q = n; } if (e.cover) GFX.put(NOCAST, CYL, xf(e.cover.hide[0], .03, e.cover.hide[1]), [.4, .02, .4], [.2, 1, .4], { e: .8 }); }
    document.body.classList.toggle('calm', !!(World.level && World.level.calm)); if (this.mode !== 'menu' && !P.veh && !this.talk && !(World.level && World.level.calm)) drawViewGun(P, cam, rdt);
    const sky = World.sky, lv = World.level, c0 = World.cellAt(at[0], at[2]), two = c0 && c0.two && (!c0.field || c0.upper), l0 = two ? clamp(floor(at[1] / ST), 0, 2) : 0, inside = two && World.ray(at, [0, 1, 0], ST, { any: 1 });
    GFX.frame(cam, { ...(sky ? { sky, skya: sky.amb } : {}), ...(lv ? { cn: lv.n, far: lv.far || 90, cast: World.cast } : {}), ...(sky && lv.field ? { sun: V.norm(sky.dir), shadow: lv.shadow || 70, base: at[1] - 2 } : two ? { base: l0 * ST, top: (l0 + 1) * ST - .3 } : {}), hq: opts.gfx, tint: P.mech && this.mode !== 'menu' ? 1 : 0, chunks, center: [at[0], at[2]], fog: this.fog, power: World.power(), flash: P.flash && !P.dead && this.mode !== 'menu' ? 1 : 0, time: this.real, slow: this.slow, hurt: this.hurtFx, dead: P.dead ? clamp(P.deadT) : 0, lights: Fx.lights.map(l => ({ p: l.p, r: l.r, c: V.mul(l.c, clamp(l.life / l.max + .3)) })), shocks: Fx.shocks });
    mouse.sx = damp(mouse.sx || 0, 0, 16, rdt); mouse.sy = damp(mouse.sy || 0, 0, 16, rdt); this.hud();
  },
  hud() {
    const P = Player; if (!P.p) return; const g = P.gun; if (P.veh) { P.veh.hud(); this.tips(); return; } const A = P.mech, gr = P.gear, hp = A ? clamp(A.armor / A.max) : P.hp / 100; $('hp').style.transform = `scaleX(${hp})`; $('hp').classList.toggle('low', hp < .35); $('hpl').textContent = A ? 'Armour' : 'Health'; $('mt').style.transform = `scaleX(${P.meter})`; $('ammo').textContent = A ? A.rockets : P.reloadT > 0 ? '··' : g.ammo; $('res').textContent = A ? 'Rockets on right click, minigun on left' : `${GUNS[g.k].name}${g.res === Infinity ? '' : ' · ' + g.res}`; $('nades').textContent = A ? (A.hot > 0 ? 'Minigun overheated' : 'V stomps, E climbs out') : `${P.nades} grenade${P.nades === 1 ? '' : 's'} · ${P.c4} C4 · ${P.kits} health kit${P.kits === 1 ? '' : 's'}`; $('gear').textContent = A ? `3 field ${A.field ? 'on' : Math.ceil(A.fe * 100) + '%'} · 4 cloak ${A.cloak ? 'on' : Math.ceil(A.ce * 100) + '%'}` : !gr ? '' : gr.k === 'shield' ? `Shield ${Math.ceil(gr.hp / 2.6)}%${gr.on ? '' : ', lowered'}` : `Cloak ${Math.ceil(gr.ch * 100)}%${gr.on ? ', active' : ''}`; $('depth').textContent = this.story ? '' : `Area ${World.depth + 1}`;
    const sp = hypot(P.v[0], P.v[2]); $('cross').style.setProperty('--g', `${5 + GUNS[g.k].spread * 260 + sp * 1.4 + P.recoil * 130}px`); $('lock').style.opacity = 0; $('cross').style.opacity = this.mode === 'play' && !P.dead && !this.talk && !(World.level && World.level.calm) && P.ads < .5 && !P.sprint ? .85 : 0;
    this.tips();
    const D = $('dmg'); if (this.dmgDir) { const a = atan2(-(this.dmgDir.p[0] - P.p[0]), -(this.dmgDir.p[2] - P.p[2])); D.style.opacity = this.dmgDir.t; D.style.transform = `rotate(${-angDiff(a, P.yaw)}rad)`; } else D.style.opacity = 0;
    this.minds();
  },
  tips() {
    const P = Player, live = this.mode === 'play' && !P.dead && !this.talk, rg = live && P.rig(), vh = live && !rg && P.ride(), i = live && P.item(), t = this.mode === 'play' && !P.dead && !i && P.target(), u = this.mode === 'play' && !P.dead && !P.mech && P.suit(), tip = u ? '<kbd>E</kbd> Climb into the walker' : i && GEAR[i.item.k] ? `<kbd>E</kbd> Take ${GEAR[i.item.k]}` : i ? `<kbd>E</kbd> ${P.slots[1] ? 'Swap for' : 'Take'} ${GUNS[i.item.k].name.toLowerCase()}` : t ? `<kbd>E</kbd> ${t.p.act === 'flip' ? 'Flip ' + (t.p.k === 'desk' ? 'desk' : 'table') : 'Topple ' + ({ vending: 'vending machine', books: 'bookcase' }[t.p.k] || t.p.k)}` : '', all = !live ? '' : rg ? (typeof rg.tip === 'function' ? rg.tip() : rg.tip) : vh ? `<kbd>E</kbd> ${vh.k === 'heli' ? 'Board the helicopter' : 'Drive the buggy'}` : P.veh ? P.veh.tip() : tip; if (all !== this.tip) $('tip').innerHTML = this.tip = all;
  },
  minds() { const P = Player;
    const box = $('ai'); if (!opts.ai) { if (box.childElementCount) box.textContent = ''; return; } const F_ = this.foes().filter(e => V.dist(e.p, P.p) < 28); while (box.children.length < F_.length) box.append(document.createElement('div')); while (box.children.length > F_.length) box.lastChild.remove();
    F_.forEach((e, i) => { const q = GFX.VP && GFX.project(GFX.VP, V.add(e.J.he, [0, .4, 0])), d = box.children[i]; if (!q) { d.style.display = 'none'; return; } d.style.display = ''; d.style.transform = `translate(${q[0] * innerWidth}px,${q[1] * innerHeight}px) translate(-50%,-100%)`; const pl = [e.act && e.act.name, ...e.plan.map(a => a.name)].filter(Boolean).join(' > '); d.textContent = `${e.role}${e.sees ? ' (sees you)' : ''}\n${pl || 'thinking'}`; });
  },
};
function medkit(M) { const b = (x, y, z, a, h, d, c, o) => GFX.put(SOLID, BOX, xfMul(M, xf(x, y, z)), [a, h, d], c, o); b(0, .09, 0, .36, .18, .24, [.62, .64, .62]); b(0, .185, 0, .16, .01, .05, [.75, .05, .04]); b(0, .185, 0, .05, .011, .16, [.75, .05, .04]); for (const s of [-1, 1]) { b(0, .09, s * .121, .12, .04, .004, [.75, .05, .04]); b(0, .09, s * .121, .04, .12, .005, [.75, .05, .04]); } }

// ---------- input ----------
let locked = false, freeLook = false; const cv = $('c');
function lock() { try { const r = cv.requestPointerLock({ unadjustedMovement: true }); if (r && r.catch) r.catch(() => { try { const q = cv.requestPointerLock(); if (q && q.catch) q.catch(() => { freeLook = true; }); } catch { freeLook = true; } }); } catch { freeLook = true; } }
function play(m) { Snd.init(); if (Game.mode === 'menu') { Game.mode = 'play'; if (m === 'story') Story.hub(); else { Game.start(); Snd.pad([], 0); } } Game.mode = 'play'; $('full').hidden = false; $('endless').hidden = true; $('quit').hidden = false; $('menu').hidden = true; document.body.classList.add('playing'); lock(); }
function pause() { if (Game.mode !== 'play') return; Game.mode = 'pause'; for (const k in keys) keys[k] = false; mouse.fire = mouse.held = mouse.aim = false; Player.cook = 0; $('menu').hidden = false; $('go').textContent = 'Resume'; document.body.classList.remove('playing'); Snd.hush(); }
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
async function fullscreen() { const d = document, r = d.documentElement, was = !!fsEl(), no = () => { if (!!fsEl() === was) $('full').textContent = 'Blocked here, press F11'; }; setTimeout(no, 1500); try { if (fsEl()) await (d.exitFullscreen || d.webkitExitFullscreen).call(d); else await (r.requestFullscreen || r.webkitRequestFullscreen).call(r, { navigationUI: 'hide' }); } catch { no(); } }
const fsLabel = () => { $('full').textContent = fsEl() ? 'Exit fullscreen' : 'Fullscreen'; }; document.addEventListener('fullscreenchange', fsLabel); document.addEventListener('webkitfullscreenchange', fsLabel);
document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === cv; if (locked) freeLook = false; if (was && !locked) pause(); });
document.addEventListener('pointerlockerror', () => { freeLook = true; });
addEventListener('blur', pause);
addEventListener('mousemove', e => { if (Game.mode !== 'play') return; if (!locked && !freeLook) return; const P = Player; if (P.dead) return; const s = .0021 * opts.sens * lerp(1, .62, P.ads); P.yaw -= e.movementX * s; P.pitch = clamp(P.pitch - e.movementY * s, -1.5, 1.5); mouse.sx = (mouse.sx || 0) + e.movementX; mouse.sy = (mouse.sy || 0) + e.movementY; mouse.edge = freeLook ? (e.clientX < innerWidth * .06 ? 1 : e.clientX > innerWidth * .94 ? -1 : 0) : 0; });
addEventListener('mousedown', e => { if (Game.mode !== 'play' || Player.dead) return; if (Game.talk) { Story.next(); return; } if (e.button === 0) mouse.fire = mouse.held = true; if (e.button === 2) mouse.aim = true; if (e.button === 1) { e.preventDefault(); toggleSlow(); } });
addEventListener('mouseup', e => { if (e.button === 2) mouse.aim = false; if (e.button === 0) mouse.held = false; }); addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (Game.mode === 'play' && !Player.dead && abs(e.deltaY) > 2) { if (Game.talk) Story.move(e.deltaY > 0 ? 1 : -1); else Player.swap(1 - Player.cur); } }, { passive: true });
function toggleSlow() { if (!Game.slowOn && Player.meter < .12) return; Game.slowOn = !Game.slowOn; Snd.play(Game.slowOn ? 'slowIn' : 'slowOut'); if (Game.slowOn) { const s = Game.squads.find(s => s.mode === 'fight'); if (s && s.alive.length && rnd() < .3) setTimeout(() => s.alive[0] && s.say(s.alive[0], 'slow'), 900); } }
addEventListener('keydown', e => {
  if (Game.mode !== 'play') return; if (['Space', 'Tab', 'KeyS', 'KeyF', 'KeyR', 'KeyG', 'Slash', 'Quote'].includes(e.code) && !e.metaKey) e.preventDefault(); if (e.repeat) return; keys[e.code] = true;
  const P = Player; if (e.code === 'KeyL') fullscreen(); if (P.dead) { if (e.code === 'Enter') Game.story ? Story.retry() : Game.start(); return; } if (Game.talk) { Story.key(e.code); return; }
  switch (e.code) { case 'Space': P.jumpBuf = .14; break; case 'KeyQ': toggleSlow(); break; case 'KeyR': P.reload(); break; case 'KeyE': P.interact(); break; case 'KeyV': P.boot(); break; case 'KeyG': P.startThrow(); break; case 'Digit1': P.swap(0); break; case 'Digit2': P.swap(1); break; case 'Digit3': P.useGear(); break; case 'Digit4': P.useGear(4); break; case 'KeyH': P.heal(); break; case 'KeyT': P.plant(); break; case 'KeyB': P.detonate(); break; case 'KeyF': P.flash = !P.flash; Snd.play('click', null, .5); break; case 'Tab': opts.ai = !opts.ai; saveOpts(); break; case 'KeyP': if (document.exitPointerLock) document.exitPointerLock(); pause(); }
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyG' && Game.mode === 'play') Player.endThrow(); });
$('go').addEventListener('click', () => play('story')); $('endless').addEventListener('click', () => play('endless')); $('quit').addEventListener('click', () => location.reload()); $('full').addEventListener('click', fullscreen);
for (const [id, k] of [['sens', 'sens'], ['sway', 'sway'], ['diff', 'diff']]) { $(id).value = opts[k]; $(id).addEventListener('input', e => { opts[k] = +e.target.value; saveOpts(); }); } $('gfx').checked = !!opts.gfx; $('gfx').addEventListener('change', e => { opts.gfx = e.target.checked ? 1 : 0; saveOpts(); }); $('voice').checked = opts.voice; $('voice').addEventListener('change', e => { opts.voice = e.target.checked; saveOpts(); });

// ---------- main loop ----------
let last = 0, slowFrames = 0;
function loop(t) {
  requestAnimationFrame(loop); const rdt = min(.05, (t - last) / 1000 || .016), raw = t - last; last = t; if (document.hidden) return;
  if (mouse.edge && Game.mode === 'play') Player.yaw += mouse.edge * 2.2 * rdt;
  if (Game.mode === 'play') { Game.tick(rdt); slowFrames = clamp(slowFrames + (raw > 23 ? 1 : -1), 0, 90); if (slowFrames >= 90 && GFX.scale > .5) { GFX.scale *= .85; slowFrames = 0; } } else if (Game.mode === 'menu') Game.real += rdt; // drop resolution before dropping frames
  if (Game.mode !== 'pause' || !Game.drawn) Game.draw(rdt); Game.drawn = Game.mode === 'pause';
}
if (!GFX) { $('go').disabled = true; $('go').textContent = 'This game needs WebGL 2'; } else { Game.start(pick(['courtyard', 'warehouse', 'office', 'lobby'])); const k = World.nearestFree(17, 18.5); Game.menuAt = [World.cx(k), World.cz(k), .75]; Game.fog = [...World.cell.fog]; requestAnimationFrame(loop); }