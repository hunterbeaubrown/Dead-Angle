'use strict';
/* wheel.js — the weapon wheel: hold Tab (or LB on a controller), point at a gun, your gear or a dream art, let go to choose.
   Time runs slow while it is open (not with another player). Blink, chosen here, is aimed first and goes off with the fire button. */
const Wheel = {
  on: 0, v: [0, 0], sel: -1, el: null,
  // eight places, clockwise from the top
  items() {
    const P = Player, S = P.slots || [], free = !P.mech && !P.veh && !P.dead, name = s => s ? (GUNS[s.k] || BLADES[s.k] || { name: s.k }).name : 'Empty';
    const art = k => ({ n: ARTS[k][0], art: k, ok: free && opts.arts && Arts.can(), low: Arts.will < ARTS[k][2], lit: (k === 'sight' && Arts.sight) || (k === 'shade' && Arts.shade) || (k === 'blink' && Arts.armed),
      d: { blink: 'Aim, then {fire} to step there', sight: 'See people through walls', shade: 'Harder to see, while it lasts', shove: 'A blow that knocks people over' }[k],
      go: () => { if (k === 'blink') { if (Arts.armed) { Arts.aim = 0; Arts.armed = 0; return; } Arts.press(ARTS.blink[1]); if (Arts.aim) { Arts.armed = 1; Game.note('Blink: aim, then {fire}'); } } else Arts.press(ARTS[k][1]); } });
    const gun = i => ({ n: name(S[i]), ok: free && !!S[i], lit: P.cur === i, d: ['Sidearm', 'Main gun', 'Blade: {fire} swings, {aim} blocks'][i], go: () => P.swap(i) });
    return [gun(1), gun(0), gun(2), { n: P.gear ? (P.gear.k === 'cloak' ? 'Cloak' : 'Shield') : 'No gear', ok: free && !!P.gear, lit: P.gear && P.gear.on, d: 'Switch it on or off', go: () => P.useGear() }, art('blink'), art('sight'), art('shade'), art('shove')];
  },
  can: () => Game.mode === 'play' && Player.p && !Player.dead && !Game.talk && !Player.veh && !Player.mech && !Limbo.on,
  open() {
    if (this.on || !this.can()) return; this.on = 1; this.v = [0, 0]; this.sel = -1; if (Arts.armed) { Arts.aim = 0; Arts.armed = 0; } mouse.fire = mouse.held = false;
    this.make(); this.el.hidden = false; this.draw(); Snd.play('click', null, .4);
  },
  close(pick) {
    if (!this.on) return; this.on = 0; this.el.hidden = true; const it = this.items()[this.sel];
    if (pick && it && it.ok && (it.art || !it.lit)) { it.go(); Snd.play('click', null, .6); } // the gun already in hand stays; an art that is on goes off
  },
  // the mouse moves a point inside the wheel; the stick points straight at a place
  move(dx, dy) { const k = .012; this.v = [this.v[0] + dx * k, this.v[1] + dy * k]; const l = hypot(...this.v); if (l > 1) this.v = this.v.map(q => q / l); this.aim(); },
  stick(R) { if (hypot(R[0], R[1]) > .5) { this.v = [R[0], R[1]]; this.aim(); } },
  aim() { if (hypot(...this.v) < .35) return; const a = atan2(this.v[0], -this.v[1]), i = ((Math.round(a / (PI / 4)) % 8) + 8) % 8; if (i !== this.sel) { this.sel = i; Snd.play('tick', null, .25); this.draw(); } },
  make() {
    if (this.el) return; const st = document.createElement('style'); st.textContent = `#wheel{position:fixed;left:50%;top:50%;width:0;height:0;z-index:30;pointer-events:none}
#wheel .wi{position:absolute;width:132px;margin-left:-66px;margin-top:-26px;padding:9px 4px;text-align:center;border-radius:12px;background:rgba(10,12,16,.72);color:#e8e2d6;font-size:15px;border:1px solid rgba(255,255,255,.12);box-shadow:0 2px 10px #000}
#wheel .wi small{display:block;font-size:11px;opacity:.6;margin-top:2px}
#wheel .wi.no{opacity:.35}#wheel .wi.low small{color:#ff9d7a;opacity:1}#wheel .wi.lit{border-color:#7fe0ff}
#wheel .wi.sel{background:rgba(255,157,60,.9);color:#1a1006;border-color:#ffd9a8;transform:scale(1.08)}
#wheel .ring{position:absolute;left:-175px;top:-175px;width:350px;height:350px;border-radius:50%;background:radial-gradient(circle,rgba(0,0,0,.45) 30%,rgba(0,0,0,.15) 70%,transparent 72%)}
#wheel .wc{position:absolute;width:190px;margin-left:-95px;margin-top:-30px;text-align:center;color:#fff;font-size:17px;text-shadow:0 1px 3px #000}
#wheel .wc small{display:block;font-size:12px;opacity:.75;margin-top:4px}`;
    document.head.append(st); const w = this.el = document.createElement('div'); w.id = 'wheel'; w.hidden = true; w.innerHTML = '<div class="ring"></div>' + Array.from({ length: 8 }, () => '<div class="wi"></div>').join('') + '<div class="wc"></div>'; document.body.append(w);
    [...w.querySelectorAll('.wi')].forEach((e, i) => { const a = i * PI / 4; e.style.left = `${sin(a) * 135}px`; e.style.top = `${-cos(a) * 135}px`; });
  },
  draw() {
    const its = this.items(), es = this.el.querySelectorAll('.wi'); its.forEach((it, i) => { const e = es[i]; e.className = 'wi' + (it.ok ? '' : ' no') + (it.low && it.art ? ' low' : '') + (it.lit ? ' lit' : '') + (i === this.sel ? ' sel' : ''); e.innerHTML = `${it.n}<small>${it.art ? `${Math.round(ARTS[it.art][2] * 100)}% will${it.art === 'sight' || it.art === 'shade' ? ' a second' : ''}` : it.lit ? 'In hand' : ''}</small>`; if (it.art && it.lit) e.querySelector('small').textContent = 'On: choose to stop'; });
    const s = its[this.sel], c = this.el.querySelector('.wc'); c.innerHTML = s ? `${s.n}<small>${Pad.text(s.d || '')}</small>` : Pad.text('Point at something<small>Let go of {wheel} to choose</small>');
  },
  tick() { if (this.on) { if (!this.can()) { this.on = 0; this.el.hidden = true; return; } if ((this.t = (this.t || 0) + 1) % 10 === 0) this.draw(); } },
};
addEventListener('blur', () => Wheel.close(0));
addEventListener('mousedown', e => { if (Wheel.on && e.button === 0) { e.stopImmediatePropagation(); Wheel.close(1); } }, true); // a click chooses too
