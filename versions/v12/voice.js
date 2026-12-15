'use strict';
/* voice.js — the soldiers' voices, made from nothing: a model of a throat (a buzzing source, breath, and five resonances that move the way
   a tongue does), then pressed through the radio in their helmets. Only words in WORDS can be said; for anything else Snd uses the browser's voices.
   Because these are real sounds and not the browser's speech, they come from where the soldier stands, echo, and slow down with the world. */
const Voice = (() => {
  const SR = 22050;
  // vowels: three resonances in Hz, length in ms; two sets for those that glide
  const VW = {
    iy: [[285, 2250, 3000], 135], ih: [[400, 1950, 2600], 95], eh: [[560, 1800, 2520], 115], ae: [[700, 1700, 2450], 150], aa: [[740, 1130, 2480], 155], ao: [[580, 880, 2500], 155], ah: [[640, 1220, 2500], 105], ax: [[500, 1420, 2480], 60], uh: [[450, 1080, 2300], 95], uw: [[320, 980, 2280], 140], er: [[470, 1290, 1680], 140],
    ey: [[500, 1880, 2550], 165, [330, 2220, 2850]], ay: [[740, 1230, 2500], 190, [370, 2050, 2700]], ow: [[560, 980, 2450], 165, [370, 840, 2350]], aw: [[740, 1280, 2500], 190, [420, 900, 2350]], oy: [[560, 860, 2450], 200, [360, 2000, 2650]],
  };
  // the rest: kind, length, resonances, and for hissing sounds where the noise sits [Hz, width, strength]
  const CN = {
    m: ['n', 75, [260, 1050, 2250]], n: ['n', 70, [270, 1600, 2600]], ng: ['n', 80, [270, 2050, 2650]], l: ['l', 70, [360, 1080, 2750]], r: ['l', 75, [340, 1120, 1550]], w: ['l', 70, [300, 680, 2250]], y: ['l', 60, [275, 2250, 3000]],
    s: ['f', 115, [320, 1500, 2600], [6400, 1700, .80]], z: ['v', 85, [270, 1500, 2600], [6300, 1700, .34]], sh: ['f', 115, [320, 1800, 2500], [3100, 900, 1]], zh: ['v', 80, [280, 1800, 2500], [3000, 900, .5]], f: ['f', 100, [340, 1050, 2200], [4200, 6000, .30]], v: ['v', 65, [270, 1080, 2250], [4200, 6000, .13]], th: ['f', 90, [320, 1350, 2600], [5200, 5000, .26]], dh: ['v', 50, [290, 1400, 2600], [5000, 5000, .08]], hh: ['h', 65, null],
    p: ['p', 80, [300, 850, 2150], [900, 1600, .45], 45], b: ['b', 70, [230, 850, 2150], [800, 1400, .35], 8], t: ['p', 75, [310, 1780, 2700], [4300, 2600, .85], 45], d: ['b', 62, [230, 1780, 2700], [3800, 2400, .5], 10], k: ['p', 80, [310, 0, 0], [0, 900, .85], 50], g: ['b', 70, [230, 0, 0], [0, 900, .5], 14],
  };
  // how the words are said; a digit after a vowel: 1 = strong, 2 = half strong
  const WORDS = `somebody s ah1 m b aa2 d iy|killed k ih1 l d|body b aa1 d iy|dead d eh1 d|who hh uw1|did d ih1 d|huh hh ah1|hello hh ax l ow1|show sh ow1|yourself y er s eh1 l f|must m ah1 s t|been b ih1 n|your y ao1 r|post p ow1 s t|quiet k w ay1 ax t|night n ay1 t|hate hh ey1 t|this dh ih1 s|two t uw1|hours aw1 er z|are aa1 r|guarding g aa1 r d ih ng|anyway eh1 n iy w ey2|door d ao1 r|voice v oy1 s|any eh1 n iy|coffee k aa1 f iy|left l eh1 f t|having hh ae1 v ih ng|same s ey1 m|dream d r iy1 m|doors d ao1 r z|when w eh1 n|look l uh1 k|sharp sh aa1 r p|owe ow1|ten t eh1 n|all ao1 l|units y uw1 n ih t s|everybody eh1 v r iy b aa2 d iy|an ae1 n|intruder ih n t r uw1 d er|change ch ey1 n jh|safe s ey1 f|again ax g eh1 n|every eh1 v r iy|week w iy1 k|top t aa1 p|floor f l ao1 r|building b ih1 l d ih ng|time t ay1 m|four f ao1 r|seven s eh1 v ax n|daughter d ao1 t er|think th ih1 ng k|anybody eh1 n iy b aa2 d iy|read r eh1 d|letters l eh1 t er z|them dh eh1 m|nobody n ow1 b aa2 d iy|wrote r ow1 t|they dh ey1|now n aw1|old ow1 l d|house hh aw1 s|nine n ay1 n|zero z ih1 r ow|steals s t iy1 l z|mail m ey1 l|contact k aa1 n t ae2 k t|there dh eh1 r|open ow1 p ax n|fire f ay1 er|i ay1|see s iy1|him hh ih m|target t aa1 r g ax t|spotted s p aa1 t ih d|flanking f l ae1 ng k ih ng|moving m uw1 v ih ng|to t ax|flank f l ae1 ng k|i'm ay1 m|going g ow1 ih ng|around er aw1 n d|take t ey1 k|the dh ax|side s ay1 d
covering k ah1 v er ih ng|suppressing s ax p r eh1 s ih ng|keep k iy1 p|his hh ih z|head hh eh1 d|down d aw1 n|cover k ah1 v er|me m iy1|need n iy1 d|making m ey1 k ih ng|table t ey1 b ax l|get g eh1 t|behind b ih hh ay1 n d|it ih t|getting g eh1 t ih ng|something s ah1 m th ih ng|blocking b l aa1 k ih ng|way w ey1|slow s l ow1|cut k ah1 t|off ao1 f
reloading r iy l ow1 d ih ng|changing ch ey1 n jh ih ng|mags m ae1 g z|grenade g r ax n ey1 d|out aw1 t|flush f l ah1 sh|in ih n|hole hh ow1 l|move m uw1 v|clear k l ih1 r|where w eh1 r|is ih z|he hh iy1|lost l ao1 s t|no n ow1|visual v ih1 zh uw ax l|spread s p r eh1 d|find f ay1 n d|check ch eh1 k|rooms r uw1 m z|search s er1 ch|area eh1 r iy ax|nothing n ah1 th ih ng|here hh ih1 r
man m ae1 n|he's hh iy1 z|we w iy|one w ah1 n|last l ae1 s t|falling f ao1 l ih ng|back b ae1 k|backup b ae1 k ah2 p|hit hh ih1 t|taking t ey1 k ih ng|what w ah1 t|was w ah z|that dh ae1 t|you y uw1|hear hh ih1 r|us ah1 s|using y uw1 z ih ng|for f er|pinned p ih1 n d|too t uw1|fast f ae1 s t|hell hh eh1 l|through th r uw1|window w ih1 n d ow|blew b l uw1|wall w ao1 l|use y uw1 z
tearing t eh1 r ih ng|place p l ey1 s|walker w ao1 k er|coming k ah1 m ih ng|bring b r ih1 ng|up ah1 p|stand s t ae1 n d|of ah v|charge ch aa1 r jh|opening ow1 p ax n ih ng|breaching b r iy1 ch ih ng|shield sh iy1 l d|front f r ah1 n t|stay s t ey1|away ax w ey1|from f r ah m|wired w ay1 er d|c4 s iy1 f ao1 r|took t uh1 k|heavy hh eh1 v iy|weapons w eh1 p ax n z|ghost g ow1 s t|has hh ae z|eyes ay1 z|on aa1 n
closing k l ow1 z ih ng|want w aa1 n t|close k l ow1 s|mine m ay1 n|more m ao1 r|shooting sh uw1 t ih ng|tracking t r ae1 k ih ng|have hh ae1 v|a ax|lock l aa1 k|guided g ay1 d ih d|rounds r aw1 n d z|painting p ey1 n t ih ng`
    .split(/[|\n]/).reduce((m, l) => { const [w, ...p] = l.trim().split(' '); if (w) m[w] = p; return m; }, Object.create(null));
  const bare = w => w.toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9']/g, ''), tokens = t => t.split(/\s+/).filter(bare), can = t => tokens(t).every(w => WORDS[bare(w)]);
  // who speaks: pitch, size of the head (smaller = deeper), roughness, pace
  const WHO = [[118, .97, .035, 1.02], [139, 1.04, .02, .96], [104, .93, .05, 1.06], [150, 1.06, .025, .94], [126, .99, .06, 1], [111, .95, .03, .98]];

  // text -> a row of sounds with lengths, strengths and pitch
  function plan(text, W) {
    const out = [], T = tokens(text); let seed = text.length * 7 + W[0];
    T.forEach((raw, wi) => {
      const ph = WORDS[bare(raw)].flatMap(p => p[0] === 'c' && p[1] === 'h' ? ['t*', 'sh*'] : p === 'jh' ? ['d*', 'zh*'] : [p]), end = /[.!?,]$/.test(raw), q = /\?$/.test(raw), last = wi === T.length - 1;
      const vs = ph.map((p, i) => VW[p.replace(/\d|\*/, '')] ? i : -1).filter(i => i >= 0), lv = vs[vs.length - 1];
      ph.forEach((p0, i) => { const st = +(p0.match(/\d/) || [0])[0], p = p0.replace(/\d|\*/g, ''), v = VW[p], half = p0.includes('*'), c = CN[p]; let d = v ? v[1] * (st === 1 ? 1.06 : st ? .95 : .74) : c[1] * (half ? .72 : 1); if (end && i >= lv) d *= last ? 1.42 : 1.22; if (!v && ph[i + 1] && !VW[ph[i + 1].replace(/\d|\*/g, '')] && !half) d *= .82; if (v && ph[i + 1] && /^(p|t|k|f|s|th|sh|t\*)$/.test(ph[i + 1])) d *= .84; out.push({ p, v, c, st, d: d * W[3] / 1000, wi, half, q, first: !i }); });
      if (end && !last) out.push({ p: '_', d: raw.endsWith(',') ? .10 : .17, wi });
    }); return out;
  }
  const res = (f, bw) => { const r = Math.exp(-Math.PI * bw / SR), b = 2 * r * Math.cos(2 * Math.PI * f / SR), c = -r * r; return [1 - b - c, b, c]; };
  const band = (f, bw) => { const r = Math.exp(-Math.PI * bw / SR); return [(1 - r * r) / 2, 2 * r * Math.cos(2 * Math.PI * f / SR), -r * r]; };
  const LV = { hiss: 1, cq: .06, lift: .75, breath: .5, low: 260, high: 5200, drive: 1.5, nas: 2, hum: .6 };
  function make(text, who = 0, loud = 1) {
    const W = WHO[who % WHO.length], S = plan(text, W), k = W[1], tot = S.reduce((a, s) => a + s.d, 0), N = Math.ceil((tot + .16) * SR), y = new Float32Array(N), FR = 110; let rs = who * 977 + text.length * 131 + 1; const rn = () => ((rs = rs * 16807 % 2147483647) / 1073741824) - 1;
    let t = .03; for (const s of S) { s.t0 = t; t += s.d; s.t1 = t; } const yell = /!/.test(text) ? 1 : 0, quest = /\?\s*$/.test(text), nw = S[S.length - 1].wi;
    // consonants made at the back of the mouth lean on the vowel beside them
    S.forEach((s, i) => { const nb = [S[i + 1], S[i + 2], S[i - 1]].find(q => q && q.v); if (s.p === 'hh') s.F = nb ? nb.v[0] : VW.ax[0]; else if (s.c) { s.F = s.c[2]; s.N = s.c[3]; if (s.p === 'k' || s.p === 'g') { const f2 = nb ? nb.v[0][1] : 1500, l = f2 > 1500 ? f2 + 150 : f2 + 200; s.F = [s.F[0], l, f2 > 1500 ? l + 450 : 2250]; s.N = [l * 1.04, s.N[1], s.N[2]]; } } });
    // where each sound wants its resonances, as points in time
    const K = []; for (const s of S) { if (s.p === '_') continue; if (s.v) { const a = s.v[0], b = s.v[2], m = Math.min(.045, s.d * .3), f1 = yell && s.st === 1 ? 1.09 : 1; const A = [a[0] * f1, a[1], a[2]]; K.push([s.t0 + m, A], [b ? s.t0 + s.d * .42 : s.t1 - m, A]); if (b) K.push([s.t1 - Math.min(.03, m), b]); } else if (s.F) { const m = s.d * .25; K.push([s.t0 + m, s.F], [s.t1 - m * (s.c[0] === 'p' || s.c[0] === 'b' ? .4 : 1), s.F]); } }
    const track = T => { while (ki < K.length - 1 && K[ki + 1][0] < T) ki++; const a = K[ki], b = K[ki + 1]; if (!b || T <= a[0]) return a[1]; let u = (T - a[0]) / (b[0] - a[0]); u = u * u * (3 - 2 * u); return a[1].map((v, i) => v + (b[1][i] - v) * u); }; let ki = 0;
    // pitch: every strong vowel gets a push, the whole line sinks, questions climb at the end
    const strong = S.filter(s => s.st === 1), peak = strong.map((s, i) => [(s.t0 + s.t1) / 2 - .01, (i === 0 ? .30 : i === strong.length - 1 ? (quest ? .10 : .24) : .16) * (yell ? 1.35 : .62)]);
    const pitch = T => { const u = T / tot; let f = 1.10 - .20 * u; for (const [c, h] of peak) { const d = (T - c) / (T < c ? .085 : .13); f += h * Math.exp(-d * d); } if (quest) f += .42 * Math.max(0, (u - .72) / .28) ** 1.5; else f -= .20 * Math.max(0, (u - .80) / .2) ** 1.4; return W[0] * f * (yell ? 1.22 : 1) * (1 + .012 * Math.sin(T * 31) + .008 * Math.sin(T * 17.3)); };
    const Z = Array.from({ length: 7 }, () => [0, 0]), run = (i, c, x) => { const z = Z[i], o = c[0] * x + c[1] * z[0] + c[2] * z[1]; z[1] = z[0]; z[0] = o; return o; };
    let si = 0, ph = 0, per = 1, C = null, av = 0, ah = 0, af = 0, Nz = [4000, 2000, 0], nas = 0, tilt = 0, shim = 1, nz2 = 0, w1 = 0, w2 = 0;
    for (let n = 0; n < N; n++) {
      const T = n / SR; if (n % FR === 0) {
        while (si < S.length - 1 && T >= S[si].t1) si++; const s = S[si], e = T - s.t0, L = s.t1 - T, F = track(T); nas = s.c && s.c[0] === 'n' ? 1 : 0; if (s.N) Nz = s.N;
        const ty = T < .03 || T > tot + .03 || s.p === '_' ? '_' : s.v ? 'V' : s.c[0], nx = S[si + 1], pv = S[si - 1], burst = s.c ? s.c[4] / 1000 : 0; let V = 0, H = 0, R = 0;
        if (ty === 'V') { V = s.st === 1 ? 1 : s.st ? .85 : .70; H = .05; if (pv && pv.c && pv.c[0] === 'p' && !(S[si - 2] && S[si - 2].p === 's' && S[si - 2].wi === pv.wi) && !pv.half && e < .030) { V *= .15; H = .55; } if (L < .05 && (!nx || nx.p === '_')) V *= .5; }
        else if (ty === 'n') V = LV.hum; else if (ty === 'l') { V = .74; if (pv && pv.c && pv.c[0] === 'p' && e < .03) { V = .2; H = .5; } } else if (ty === 'f') { R = Math.min(1, e / .025, Math.max(.1, L / .02)); } else if (ty === 'v') { V = .42; R = Math.min(1, e / .02, Math.max(.1, L / .015)); } else if (ty === 'h') { H = .62; V = .10; }
        else if (ty === 'p' || ty === 'b') { const fin = !nx || nx.p === '_', b = s.half ? .012 : fin ? .03 : Math.min(burst * .45 + .006, .026); if (L < b) { R = 1; if (ty === 'p') H = .35; } else if (ty === 'b') V = .16; }
        av = V; ah = H; af = R; const sp = [60 + 40 * (nas), 85, 130, 240, 330]; C = [...F.map((f, i) => res(f * (i ? k : 1 + (k - 1) * .5), (i === 0 && ah > .3 ? 220 : sp[i]) * (nas && i ? LV.nas : 1))), res(3500 * k, sp[3]), res(4600 * k, sp[4]), band(Math.min(Nz[0] * (k * .5 + .5), SR * .46), Nz[1])];
      }
      // the source: one opening and quick closing of the vocal folds per period
      ph += per; if (ph >= 1) { ph -= 1; const f = pitch(T) * (1 + W[2] * rn() * .6); per = f / SR; shim = 1 + W[2] * rn() * 1.8; } const oq = .56, cq = LV.cq; const g = ph < oq ? Math.sin(Math.PI * ph / oq) * .55 * (Math.PI / oq) * .18 * Math.cos(Math.PI * ph / oq / 2) : ph < oq + cq ? -1.5 * (1 - (ph - oq) / cq) : 0;
      const w = rn(); sa += (av - sa) * .006; sh += (ah - sh) * .010; sf += (af - sf) * (af > sf ? .03 : .012); const src = g * sa * shim + w * (sh * .16 * LV.breath + sa * .012 * (ph < oq ? 1.6 : .5));
      let x = src; for (let i = 0; i < 5; i++) x = run(i, C[i], x); tilt = x - nz2 * LV.lift; nz2 = x; const fr = run(5, C[5], w - w2) * sf * Nz[2]; w2 = w1; w1 = w; y[n] = tilt * 1.15 + fr * LV.hiss * .2;
    }
    // even out the loudness, as a throat mike does
    let env = 0, pk = .0001; for (let n = 0; n < N; n++) { env = Math.max(Math.abs(y[n]), env * .9994); y[n] /= Math.max(env, .12) ** .45; pk = Math.max(pk, Math.abs(y[n])); } for (let n = 0; n < N; n++) y[n] = y[n] / pk * .9 * loud; return y;
  }
  let sa = 0, sh = 0, sf = 0;
  // the helmet radio: narrow, a little overdriven, with a click and a hiss round the words
  function radio(x) {
    const a = .05, pre = Math.floor(SR * .06), post = Math.floor(SR * .09), n = x.length + pre + post, y = new Float32Array(n); let l1 = 0, h1 = 0, p = 0, l2 = 0, b1 = 0, b2 = 0; const c = band(2100, 1600), kh = 1 - Math.exp(-2 * Math.PI * LV.low / SR), kl = 1 - Math.exp(-2 * Math.PI * LV.high / SR); let q1 = 0, q2 = 0;
    for (let i = 0; i < n; i++) { const s = i >= pre && i < pre + x.length ? x[i - pre] : 0; h1 += (s - h1) * kh; let q = s - h1; const o = c[0] * (q - q2) + c[1] * b1 + c[2] * b2; b2 = b1; b1 = o; q2 = q1; q1 = q; q = q + o * .7; q = Math.tanh(q * LV.drive) / Math.tanh(LV.drive * 1.3) * .8; const w = Math.random() * 2 - 1, gate = i < pre ? i / pre : i > n - post ? (n - i) / post : 1; q += w * .022 * gate; if (i < 130) q += w * .30 * (1 - i / 130); if (i > n - 420) q += w * .22 * ((i - n + 420) / 420); l1 += (q - l1) * kl; l2 += (l1 - l2) * kl; y[i] = l2; } return y;
  }
  return { SR, LV, can, make, radio, WORDS, WHO, tokens, bare };
})();
