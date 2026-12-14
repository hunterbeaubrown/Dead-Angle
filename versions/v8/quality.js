'use strict';
/* quality.js — how good the picture is and how hard the computer has to work for it. Presets, single settings, and an automatic mode
   that watches the frame rate: it lowers the sharpness first and the effects after that, and raises both again when there is room. */
const Quality = {
  //        sharpness, edge smoothing, shadows, far detail (higher = coarser), soft shading and reflections, light rays and weather
  SETS: {
    potato: { scale: .5, ms: 0, shadow: 0, detail: 4, ao: 0, fx: 0 }, low: { scale: .65, ms: 0, shadow: 1, detail: 2.4, ao: 0, fx: 0 }, medium: { scale: .8, ms: 2, shadow: 1, detail: 1.5, ao: 0, fx: 1 },
    high: { scale: 1, ms: 4, shadow: 2, detail: 1, ao: 1, fx: 1 }, ultra: { scale: 1.35, ms: 4, shadow: 3, detail: .5, ao: 1, fx: 1 },
  },
  TIERS: ['potato', 'low', 'medium', 'high'],
  now: null, tier: 3, scale: 1, t: 0, n: 0, sum: 0, good: 0, cap: 1, capT: 0, shown: 60,
  get auto() { return (opts.g || {}).preset === 'auto'; },
  init() { // the first start after an update: take over what the old switch said
    const K = Object.keys(this.SETS); if (!opts.g || typeof opts.g !== 'object' || !['auto', 'own', ...K].includes(opts.g.preset)) opts.g = { preset: opts.gfx === 0 ? 'medium' : 'auto', aim: 60, fps: 0 };
    const a = opts.auto || {}; this.tier = clamp(a.tier === undefined ? 3 : +a.tier || 0, 0, 3); this.scale = clamp(+a.scale || .9, .5, 1); this.apply();
  },
  values() { const g = opts.g; return this.auto ? { ...this.SETS[this.TIERS[this.tier]], scale: this.scale } : g.preset === 'own' ? { ...this.SETS.high, ...g.own } : this.SETS[g.preset]; },
  apply() { const v = this.now = this.values(); if (!GFX) return; GFX.coarse = v.detail; GFX.set(v.ms, [0, 1024, 2048, 4096][v.shadow]); GFX.over = max(1, v.scale); GFX.sharp = v.scale > 1 ? 1700 : 1200; GFX.scale = min(1, v.scale); },
  pick(preset) { opts.g.preset = preset; if (preset === 'own') opts.g.own = { ...(opts.g.own || this.now) }; this.apply(); saveOpts(); },
  own(k, v) { opts.g.own = { ...this.now, ...(opts.g.preset === 'own' ? opts.g.own : {}), [k]: v }; opts.g.preset = 'own'; this.apply(); saveOpts(); },
  // once per drawn frame, with the time since the last one in ms
  step(ms) {
    if (ms > 250) return; this.n++; this.sum += ms; if (this.sum < 700) return; const avg = this.sum / this.n, aim = 1000 / (opts.g.aim || 60); this.shown = 1000 / avg; this.n = this.sum = 0; $('fps').textContent = opts.g.fps ? `${Math.round(this.shown)} fps` : '';
    if (!this.auto || GFX.noScale) return; this.capT -= .7; if (this.hold > 0) { this.hold--; return; }
    if (avg > aim * 1.13) { // too slow. If less sharpness did not help last time, the picture was not the problem: leave it alone
      this.good = 0; if (this.was && avg > this.was * .97 && this.scale < .75 && this.dull++ > 2) { this.hold = 12; this.dull = 0; this.was = 0; return; }
      this.was = avg; this.cap = this.scale; this.capT = 45; if (this.scale > .62) this.scale = max(.6, this.scale * clamp(Math.sqrt(aim / avg) * 1.02, .75, .94)); else if (this.tier > 0) { this.tier--; this.scale = .75; } else if (this.scale > .5) this.scale = .5; else return; this.hold = 1; this.apply(); this.keep();
    } else if (avg < aim * 1.04) { this.was = 0; this.dull = 0; if (++this.good < 5) return; this.good = 0; const top = this.capT > 0 ? this.cap * .96 : 1; if (this.scale < min(1, top) - .02) { this.scale = min(1, top, this.scale + .06); this.apply(); this.keep(); } else if (this.tier < 3 && this.scale > .97 && this.capT <= 0) { this.tier++; this.scale = .75; this.capT = 0; this.hold = 1; this.apply(); this.keep(); } }
    else this.good = 0;
  }, dull: 0, was: 0, hold: 0,
  keep() { opts.auto = { tier: this.tier, scale: +this.scale.toFixed(2) }; saveOpts(); },
  // ---------- the page in the menu ----------
  page() {
    const g = opts.g, v = this.now, set = (id, x) => { const e = $(id); let b = 0, d = 1e9; [...e.options].forEach((o, i) => { const k = Math.abs(+o.value - x); if (k < d) { d = k; b = i; } }); e.selectedIndex = b; };
    $('gpre').value = g.preset; $('gaim').value = g.aim || 60; $('gaiml').hidden = !this.auto; $('gfps').checked = !!g.fps; set('gscale', v.scale); set('gms', v.ms); set('gshadow', v.shadow); set('gdetail', v.detail); $('gao').checked = !!v.ao; $('gfx').checked = !!v.fx;
    $('gnote').textContent = { auto: 'Watches the frame rate and adjusts everything below by itself.', potato: 'For very old computers. Everything off that can be.', low: 'Runs on almost anything.', medium: 'A good picture on an ordinary laptop.', high: 'Everything on.', ultra: 'For strong graphics cards only.', own: 'Your own mix.' }[g.preset];
  },
  bind() {
    const on = (id, f) => $(id).addEventListener('change', e => { f(e.target); this.page(); }); on('gpre', e => this.pick(e.value)); on('gaim', e => { opts.g.aim = +e.value; saveOpts(); }); on('gfps', e => { opts.g.fps = e.checked ? 1 : 0; $('fps').textContent = ''; saveOpts(); });
    for (const [id, k] of [['gscale', 'scale'], ['gms', 'ms'], ['gshadow', 'shadow'], ['gdetail', 'detail']]) on(id, e => this.own(k, +e.value)); for (const [id, k] of [['gao', 'ao'], ['gfx', 'fx']]) on(id, e => this.own(k, e.checked ? 1 : 0)); this.page();
  },
};
