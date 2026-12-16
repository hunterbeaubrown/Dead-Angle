'use strict';
/* pad.js — playing with a controller (made for Xbox, in Edge): sticks, buttons, help with aiming, rumble, menus, and the right names on the screen. */

// What a control is called on the keyboard and on the controller. Text may say {use}, {gear}...; Pad.text fills it in.
const CONTROLS = {
  use: ['E', 'X'], reload: ['R', 'X'], jump: ['Space', 'A'], crouch: ['C', 'B'], swap: ['1 / 2', 'Y'], melee: ['4', 'Hold Y'], gear: ['3', 'D-pad left'], cloak: ['4', 'D-pad right'], heal: ['H', 'D-pad up'], flash: ['F', 'D-pad down'], plant: ['T', 'D-pad right'], blow: ['B', 'Hold D-pad right'],
  nade: ['G', 'RB'], slow: ['Q', 'Tap LB'], wheel: ['Tab', 'LB'], blink: ['5', 'LB + A'], sight: ['6', 'LB + B'], shade: ['7', 'LB + X'], shove: ['8', 'LB + Y'], kick: ['V', 'Right stick'], sprint: ['Shift', 'Left stick'], fire: ['left click', 'RT'], aim: ['right click', 'LT'], map: ['M', 'View'], pause: ['P', 'Menu'], ok: ['Enter', 'A'], back: ['Esc', 'B'], boost: ['Shift', 'B'], down: ['C', 'B'],
};
const Pad = {
  on: 0, gp: null, b: [], t: [], st: {}, l: [0, 0], r: [0, 0], mag: 0, run: 0, crouchT: 0, near: null, nearT: 0, last: null, snap: 0, rep: 0, fx: 0, xbox: /xbox/i.test(navigator.userAgent),
  text(s) { return s.replace(/\{(\w+)\}/g, (m, k) => CONTROLS[k] ? `<kbd>${CONTROLS[k][this.on]}</kbd>` : m).replace(/<kbd>E<\/kbd>/g, () => `<kbd>${CONTROLS.use[this.on]}</kbd>`); },
  plain(s) { return s.replace(/\{(\w+)\}/g, (m, k) => CONTROLS[k] ? CONTROLS[k][this.on] : m); },
  use(on) { if (this.on === on) return; this.on = on; document.body.classList.toggle('pad', !!on); if (typeof Menu !== 'undefined') Menu.big(); Game.tip = null; if (!on) this.clear(); if (typeof Story !== 'undefined') { Story.drawn = null; if (Game.talk && Story.show) Story.show(); } },
  clear() { for (const k in this.st) if (this.st[k]) { this.st[k] = 0; keys[k] = false; } if (this.ownAim) mouse.aim = false; if (this.ownFire) mouse.held = false; this.ownAim = this.ownFire = 0; this.run = 0; this.crouchT = 0; this.mag = 0; },
  hold(code, v) { v = v ? 1 : 0; if ((this.st[code] || 0) === v) return; this.st[code] = v; if (v) press(code); else release(code); },
  rumble(a, ms = 140) { const g = this.gp, v = g && g.vibrationActuator; if (!this.on || !opts.rumble || !v || !v.playEffect || a < .03) return; const n = performance.now(); if (n < this.fx && a < this.fa) return; this.fx = n + ms * .6; this.fa = a; try { const p = v.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(a), weakMagnitude: clamp(a * .7 + .05) }); if (p && p.catch) p.catch(() => { }); } catch { } },
  poll(dt) {
    let g = null; try { for (const q of navigator.getGamepads ? navigator.getGamepads() : []) if (q && q.connected && q.buttons.length > 11 && (!g || q.timestamp > g.timestamp)) g = q; } catch { } if (!g) { if (this.gp) { this.gp = null; if (this.on) { this.use(0); pause(); } } return; } this.gp = g;
    const was = this.b, B = this.b = g.buttons.map((b, i) => (i === 6 || i === 7 ? b.value > .28 : b.pressed) ? 1 : 0), ax = g.axes, stick = (x, y, dz) => { const m = hypot(x, y); if (m < dz) return [0, 0, 0]; const k = min(1, (m - dz) / (.96 - dz)); return [x / m * k, y / m * k, k]; }, L = stick(ax[0] || 0, ax[1] || 0, .2), R = stick(ax[2] || 0, ax[3] || 0, .13);
    if (B.some((v, i) => v && !was[i]) || L[2] > .3 || R[2] > .3) this.use(1); if (!this.on) return; this.l = L; this.r = R; this.mag = L[2]; const hit = i => B[i] && !was[i], up = i => !B[i] && was[i]; this.t = B.map((v, i) => v ? (this.t[i] || 0) + dt : 0); this.tw = this.tw || [];
    const P = Player, dirs = [hit(12), hit(13), hit(14), hit(15)]; // the left stick also steps through lists, repeating while held
    const sx = abs(L[0]) > abs(L[1]) ? L[0] : 0, sy = sx ? 0 : L[1], far = max(abs(sx), abs(sy)) > .6; if (far) { if (this.rep <= 0) { dirs[sy < 0 ? 0 : sy > 0 ? 1 : sx < 0 ? 2 : 3] = 1; this.rep = this.rep === 0 ? .38 : .14; } else if ((this.rep -= dt) <= 0) this.rep = -1; } else this.rep = 0;
    if (Game.mode !== 'play') { this.menu(dirs, hit); if (hit(9) && Game.mode === 'pause') play(); else if (hit(8) && Game.mode === 'map') Game.map(0); return; }
    if (hit(9)) { pause(); this.focus(); return; } if (P.dead) { this.clear(); if (hit(0)) press('Enter'); return; }
    if (Game.talk) { this.clear(); const T = Game.talk; if (T.pad) { T.cur = T.cur || 0; if (dirs[2] || dirs[1]) T.cur = mod(T.cur - 1, 10); if (dirs[3] || dirs[0]) T.cur = mod(T.cur + 1, 10); if (hit(0)) T.type(T.cur); else if (hit(2)) T.type(-1); else if (hit(1)) Story.hang(); if (Game.talk) Story.show(); } else if (hit(0) || hit(2)) Story.next(); else if (dirs[0]) Story.move(-1); else if (dirs[1]) Story.move(1); else if (hit(1) && T.menu && T.esc !== 0) Story.hang(); return; }
    if (hit(8) && Game.map) { Game.map(1); return; }
    // ---------- moving ----------
    const V_ = P.veh, buggy = V_ && V_.k !== 'heli' && !V_.ship, M = P.mech; this.hold('KeyW', L[1] < -.35); this.hold('KeyS', L[1] > .35); this.hold('KeyA', L[0] < -.35); this.hold('KeyD', L[0] > .35);
    if (V_) { this.hold('Space', B[0]); this.hold(buggy || V_.ship ? 'ShiftLeft' : 'KeyC', B[1] || ((buggy || V_.ship) && B[10])); if (V_.ship) this.hold('KeyC', B[5]); if (hit(2)) press('KeyE'); if (hit(11) || hit(3)) press('KeyV'); if (hit(4)) press('KeyQ'); this.run = 0; }
    else if (B[4] && !M || this.art) { // LB held: the face buttons cast the arts; LB on its own is slow time
      if (hit(4)) this.lbUsed = 0; if (B[4] && !this.lbUsed && this.t[4] > .22 && !Wheel.on) Wheel.open(); if (Wheel.on) { this.lbUsed = 1; } else { const A = ['Digit5', 'Digit6', 'Digit7', 'Digit8']; for (let i = 0; i < 4; i++) if (hit(i) && B[4]) { press(A[i]); this.lbUsed = 1; if (!i) this.art = 1; } if (this.art && !B[0]) { release('Digit5'); this.art = 0; } }
    }
    else {
      if (up(4) && Wheel.on) Wheel.close(1); if (up(4) && !this.lbUsed && !M) press('KeyQ'); if (up(4)) this.lbUsed = 0;
      if (hit(0)) { press('Space'); this.low = 0; } if (up(0)) release('Space'); if (hit(10)) { this.run = !this.run; if (this.run) this.low = 0; } if (this.mag < .4 || L[1] > -.2 || B[6]) this.run = 0; this.hold('ShiftLeft', this.run);
      if (hit(1)) { if (P.sprint || hypot(P.v[0], P.v[2]) > 5.2) { this.crouchT = .25; this.low = 0; } else this.low = !this.low; this.run = 0; } this.crouchT -= dt; this.hold('KeyC', this.low || this.crouchT > 0);
      // X: tap takes what is in front of you or reloads; holding always means "use", so that a table can be flipped
      if (hit(2)) { this.x = 0; if (P.rig() || P.ride() || P.item() || P.suit() || M || Hush.tip()) { press('KeyE'); this.x = 1; } } if (B[2] && !this.x && this.t[2] > .28) { this.x = 1; press('KeyE'); } if (up(2) && !this.x) press('KeyR');
      if (B[3] && this.t[3] > .28 && !this.y) { this.y = 1; press('Digit4'); } if (up(3)) { if (!this.y && !M) { const n = P.cur === 2 ? P.was : P.cur ? 0 : 1; if (P.slots[n]) P.swap(n); } this.y = 0; }
      if (hit(4) && M) press('KeyQ'); if (hit(5)) press('KeyG'); if (up(5)) release('KeyG'); if (hit(11)) press('KeyV'); if (hit(12)) press('KeyH'); if (hit(13)) press('KeyF'); if (hit(14)) press('Digit3');
      if (M) { if (hit(15)) press('Digit4'); } else { if (B[15] && this.t[15] > .3 && !this.c) { this.c = 1; press('KeyB'); } if (up(15)) { if (!this.c) press('KeyT'); this.c = 0; } }
    }
    // ---------- triggers ----------
    if (B[6] !== (this.ownAim || 0)) { this.ownAim = B[6]; mouse.aim = !!B[6]; if (B[6]) this.snap = .16; } if (hit(7)) { mouse.fire = mouse.held = true; this.ownFire = 1; } if (up(7)) { mouse.held = false; this.ownFire = 0; }
    if (Wheel.on) Wheel.stick(R); this.aim(dt, Wheel.on ? [0, 0] : R, L);
  },
  // Turning, with help: the stick slows over an enemy, follows one a little as they move, and aiming starts by leaning towards the nearest
  aim(dt, R, L) {
    const P = Player, m = R[2], k = m ** 1.7, a = P.ads, spin = lerp(3.5, 1.45, a) * opts.psens * (1 + (m > .97 ? .45 * (1 - a) * clamp((this.edge = (this.edge || 0) + dt * 2.2)) : (this.edge = 0))); let slow = 1, e = null, best = 9; const o = P.eye();
    if (opts.assist && !P.veh && !P.G.melee) {
      if ((this.nearT -= dt) < 0) { this.nearT = .08; this.seen = Game.foes().filter(q => !(q.kind === 'wraith' && q.cl > .5) && V.dist(q.p, o) < 60 && World.los(o, q.J.ne)); }
      for (const q of this.seen || []) { if (q.dead) continue; const d = V.sub(V.mix(q.J.pe, q.J.ne, .75), o), l = V.len(d), y = angDiff(atan2(-d[0], -d[2]), P.yaw), p = atan2(d[1], hypot(d[0], d[2])) - P.pitch, w = hypot(y, p * .8), r = .34 / l + .035; if (w < r * 3.2 && w / r < best) { best = w / r; e = { q, y, p, r, w }; } }
      if (e) {
        const s = clamp(1.6 - best); slow = 1 - .45 * opts.assist * s; const L0 = this.last; if (L0 && L0.q === e.q && (m > .05 || L[2] > .2)) { const dy = angDiff(L0.yaw + L0.y, P.yaw + e.y), dp = L0.pitch + L0.p - P.pitch - e.p; if (abs(dy) < .2) { P.yaw -= dy * .42 * s * opts.assist; P.pitch -= dp * .3 * s * opts.assist; } }
        if (this.snap > 0 && a < .9) { const c = min(1, dt * 11) * opts.assist * .8; P.yaw += e.y * c; P.pitch += e.p * c; }
      }
    } this.snap -= dt;
    if (m > 0) { P.yaw -= R[0] / m * k * spin * slow * dt; P.pitch = clamp(P.pitch - R[1] / m * k * spin * .68 * slow * (opts.invert ? -1 : 1) * dt, -1.5, 1.5); mouse.sx = (mouse.sx || 0) + R[0] * 400 * dt; mouse.sy = (mouse.sy || 0) + R[1] * 300 * dt; }
    if (e) { const d = V.sub(V.mix(e.q.J.pe, e.q.J.ne, .75), o); this.last = { q: e.q, yaw: P.yaw, pitch: P.pitch, y: angDiff(atan2(-d[0], -d[2]), P.yaw), p: atan2(d[1], hypot(d[0], d[2])) - P.pitch }; } else this.last = null;
  },
  // ---------- menus ----------
  items() { const all = [...document.querySelectorAll('[data-nav]')].filter(q => !q.hidden && q.getClientRects().length), top = all[all.length - 1]; return top ? [...top.querySelectorAll('button,select,input,[tabindex]')].filter(q => !q.disabled && q.offsetParent !== null) : []; },
  focus(el) { const l = this.items(); el = el || (l.includes(document.activeElement) ? document.activeElement : l.find(q => q.autofocus) || l[0]); if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest' }); } return el; },
  menu(dirs, hit) {
    const l = this.items(); if (!l.length) return; let el = document.activeElement; if (!l.includes(el)) { el = this.focus(); if (dirs.some(Boolean)) return; } const adj = d => { if (el.type === 'range') { el.value = +el.value + d * (+el.max - +el.min) / 12; el.dispatchEvent(new Event('input')); return 1; } if (el.tagName === 'SELECT') { el.selectedIndex = clamp(el.selectedIndex + d, 0, el.options.length - 1); el.dispatchEvent(new Event('input')); return 1; } };
    if (dirs[2] && adj(-1) || dirs[3] && adj(1)) return; const di = dirs.findIndex(Boolean); if (di >= 0) {
      const c = r => [(r.left + r.right) / 2, (r.top + r.bottom) / 2], A = el.getBoundingClientRect(), [ax, ay] = c(A); let b = null, bs = 1e9; for (const q of l) { if (q === el) continue; const [x, y] = c(q.getBoundingClientRect()), dx = x - ax, dy = y - ay, f = [-dy, dy, -dx, dx][di], s = abs(di < 2 ? dx : dy); if (f < 6 || di > 1 && s > f * 1.2) continue; const v = f + s * (di < 2 ? .45 : 2.5); if (v < bs) { bs = v; b = q; } }
      if (b) { this.focus(b); Snd.play('tick', null, .2); } else if (di < 2) { const s = document.querySelector('#menu'); if (s) s.scrollTop += di ? 90 : -90; }
    }
    if (hit(0)) { if (el.tagName === 'SELECT') { el.selectedIndex = (el.selectedIndex + 1) % el.options.length; el.dispatchEvent(new Event('input')); } else el.click(); } if (hit(1)) { const b = [...document.querySelectorAll('[data-back]')].filter(q => q.offsetParent !== null).pop(); if (b) b.click(); }
  },
};
try { if ('gamepadInputEmulation' in navigator) navigator.gamepadInputEmulation = 'gamepad'; } catch { }
// On a console, B is also the browser's "back": keep it from leaving the page in the middle of a fight
if (Pad.xbox) { try { history.pushState(1, ''); addEventListener('popstate', () => history.pushState(1, '')); } catch { } }
