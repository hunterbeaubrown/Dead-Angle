'use strict';
/* duel.js — two players, one on each computer, first to ten.
   Net: a direct link between two browsers (WebRTC), set up by pasting two codes into any chat; no server of ours. A public STUN server
   only tells each browser its own address, so that the two can find each other across the internet.
   Duel: both build the same map from one number. Each computer runs only its own player; the other one is a puppet (Rival) that follows
   what the link says. Every shot and grenade is sent and fired again on the other side, so each computer decides what hurts its own player. */
const Net = {
  pc: null, s: null, e: null, on: 0, host_: 0,
  ice: [{ urls: 'stun:stun.l.google.com:19302' }],
  async pack(d) { const z = new Blob([JSON.stringify({ t: d.type, s: d.sdp })]).stream().pipeThrough(new CompressionStream('deflate-raw')), a = new Uint8Array(await new Response(z).arrayBuffer()); let s = ''; for (const x of a) s += String.fromCharCode(x); return 'DA1' + btoa(s); },
  async unpack(c) { c = (c || '').trim().replace(/\s+/g, ''); if (!c.startsWith('DA1')) throw Error('That is not a Dead Angle code.'); const s = atob(c.slice(3)), a = Uint8Array.from(s, ch => ch.charCodeAt(0)), t = await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(), o = JSON.parse(t); return { type: o.t, sdp: o.s }; },
  make() { this.close(); const pc = this.pc = new RTCPeerConnection({ iceServers: this.ice }); pc.onconnectionstatechange = () => { if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) this.lost(); }; return pc; },
  gathered(pc) { return new Promise(r => { if (pc.iceGatheringState === 'complete') return r(); const f = () => { if (pc.iceGatheringState === 'complete') { pc.removeEventListener('icegatheringstatechange', f); r(); } }; pc.addEventListener('icegatheringstatechange', f); setTimeout(r, 5000); }); },
  wire(ch) { ch.onmessage = m => { let d; try { d = JSON.parse(m.data); } catch (e) { return; } Duel.got(d); }; ch.onopen = () => { if (!this.on && this.s && this.e && this.s.readyState === 'open' && this.e.readyState === 'open') { this.on = 1; Duel.linked(); } }; ch.onclose = () => this.lost(); if (ch.readyState === 'open') ch.onopen(); },
  async host() { const pc = this.make(); this.host_ = 1; this.s = pc.createDataChannel('s', { ordered: false, maxRetransmits: 0 }); this.e = pc.createDataChannel('e'); this.wire(this.s); this.wire(this.e); await pc.setLocalDescription(await pc.createOffer()); await this.gathered(pc); return this.pack(pc.localDescription); },
  async join(code) { const offer = await this.unpack(code), pc = this.make(); this.host_ = 0; pc.ondatachannel = ev => { const c = ev.channel; this[c.label] = c; this.wire(c); }; await pc.setRemoteDescription(offer); await pc.setLocalDescription(await pc.createAnswer()); await this.gathered(pc); return this.pack(pc.localDescription); },
  async finish(code) { await this.pc.setRemoteDescription(await this.unpack(code)); },
  send(d, fast) { const c = fast ? this.s : this.e; if (c && c.readyState === 'open') try { c.send(JSON.stringify(d)); } catch (e) { } },
  lost() { if (!this.on) return; this.on = 0; Duel.lost(); },
  close() { this.on = 0; const pc = this.pc; this.pc = this.s = this.e = null; try { if (pc) pc.close(); } catch (e) { } },
};

// the other player, as this computer sees them: a soldier's body with nobody inside, moved by the link
class Rival extends Soldier {
  constructor(p) {
    const no = () => { }, S = Object.assign(Object.create(Squad.prototype), { alive: [], contact: true, alert: true, time: 100, said: {}, tokens: new Set(), hot: [], lk: { p: [...p], v: [0, 0], t: -99 }, anchor: [0, 0, 0], update(dt) { S.alive = S.alive.filter(e => !e.dead); for (const e of S.alive) e.update(dt); }, hear: no, say: no, release: no, seedProb: no, trackProb: no, assign: no, fillProb: no });
    super(S, p[0], p[2], 1, 'rifle'); this.p[1] = p[1]; this.rival = 1; this.look = 'suit2'; this.ammo = 99; this.nades = 0; this.gun = this.gunTo = 1; S.alive.push(this); Game.squads.push(S); Game._actors = null;
  }
  update(dt) {
    const n = this.net; this.moving = 0; this.kick = max(0, this.kick - dt * 12); this.flinch = this.flinch.map(f => damp(f, 0, 6, dt));
    if (n) { const age = min(.25, (performance.now() - n.at) / 1000), t = V.add(n.p, n.v, age), d = V.sub(t, this.p); this.p = V.len(d) > 3 ? [...t] : V.add(this.p, d, min(1, dt * 14)); this.v = [n.v[0], 0, n.v[2]]; this.yaw = this.aimYaw = n.yaw; this.pitch = n.pitch; this.crouchTo = n.c; this.gunTo = 1; if (n.g !== this.gunK && GUNS[n.g]) { this.gunK = n.g; this.G = GUNS[n.g]; } }
    this.speed = hypot(this.v[0], this.v[2]); this.crouch = damp(this.crouch, this.crouchTo, 10, dt); this.gun = damp(this.gun, this.gunTo, 9, dt); this.blind = 0;
    const ph = this.ph; this.ph += Gait.rate(this.speed) * dt; if (floor(ph / PI) !== floor(this.ph / PI) && this.speed > .6) Snd.play('step', this.p, .25 + this.speed * .09);
    this.pose(dt);
  }
  hurt(dmg, dir, part) { this.flinch = [rnd(-.5, .5), part === 'head' ? -.6 : -.35]; } // what it does to them is worked out over there
  die() { } // only the other computer says when they are down
  fall(dir) { if (!this.dead) Soldier.prototype.die.call(this, dir || [0, 0, 1], 'body', 3); }
}

const Duel = {
  on: 0, me: 0, them: 0, goal: 10, rival: null, net: null, sendT: 0, deadT: 0, next: null, endT: 0,
  kit: () => ({ slots: [{ k: 'pistol', ammo: 15, res: 9999 }, { k: pick(['rifle', 'smg', 'shotgun']), ammo: 30, res: 120 }, { k: 'knife', ammo: 1, res: 0 }], cur: 1, nades: 2, c4: 0, kits: 1, gear: null }),
  maps: {
    city: () => district(6, [['offices', .2], ['shop', .5], ['flats', .8], ['plaza', .5], ['shop', .9]], { fill: ['offices', 'shop', 'flats', 'lot', 'market'] }),
    desert: () => country('desert', 6, [['ruin', 1.5], ['house', 2.2], ['camp', 2.8], ['ruin', 3.4], ['house', 4]], { hills: 4, fill: ['ruin', 'house', 'mesa'] }),
    snow: () => country('snow', 6, [['house', 1.5], ['ruin', 2.2], ['camp', 2.8], ['house', 3.4], ['ruin', 4]], { hills: 3, fill: ['ruin', 'house'] }),
  },
  // the same numbers on both computers, while the map is built
  rng(n) { let a = n >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; },
  build(seed, map) {
    const R0 = Math.random; Math.random = this.rng(seed);
    try {
      const L = this.maps[map] ? this.maps[map]() : this.maps.city(); L.own = 'duel'; World.load(L); for (let n = 0; n < 200 && World.loadStep(1e9) < 1; n++); World.refreshNow();
      const cells = [...World.cells.values()].filter(c => !['row', 'mesa', 'tower'].includes(c.type) && c.I > 0 && c.J > 0 && c.I < L.n - 1 && c.J < L.n - 1);
      this.spots = cells.map(c => freeAt(c, 0)).filter(Boolean); this.L = L;
    } finally { Math.random = R0; }
  },
  start(seed, map) {
    Game.reset(); Story.hang(); Object.assign(Game, { story: 0, endless: 0, L: null }); this.build(seed, map); Object.assign(this, { on: 1, me: 0, them: 0, rival: null, net: null, deadT: 0, endT: 0, sendT: 0 });
    const S = this.spots, a = S[0], b = S.reduce((x, y) => V.dist(y, a) > V.dist(x, a) ? y : x, a); this.spawn(Net.host_ ? a : b); this.hud(); Game.note('First to ten. The other player is the one in a suit');
  },
  spawn(p) {
    const P = Player; if (!p) { const o = this.rival && !this.rival.dead ? this.rival.p : this.net ? this.net.p : null; p = o ? this.spots.reduce((x, y) => V.dist(y, o) > V.dist(x, o) ? y : x) : pick(this.spots); }
    P.reset(p[0], p[2], rnd(6)); P.p[1] = p[1]; Object.assign(P, JSON.parse(JSON.stringify(this.kit()))); P.hp = 100; P.grace = 1.5; World.cell = null; World.follow(P, 0, true); if (World.cell) Game.fog = [...World.cell.fog]; this.deadT = 0; Game.msg('', 0);
  },
  // every frame: say where we are, come back after dying, keep the score
  tick(dt) {
    if (!this.on) return; const P = Player; if (!Net.on && !this.endT) { this.lost(); return; }
    this.sendT -= dt; if (this.sendT <= 0) { this.sendT = .045; const g = P.slots && P.slots[P.cur]; Net.send({ t: 's', p: P.p.map(v => +v.toFixed(2)), v: P.v.map(v => +v.toFixed(2)), yaw: +P.yaw.toFixed(3), pitch: +P.pitch.toFixed(3), c: P.crouched ? 1 : 0, g: g && g.k, dead: P.dead ? 1 : 0 }, 1); }
    if (P.dead && !this.endT) { this.deadT += dt; if (this.deadT > 3.2) this.spawn(); }
    if (this.endT) { this.endT -= dt; if (this.endT <= 0) { this.stop(); Game.toMenu(); } }
  },
  died(from) { if (!this.on) return; this.them++; Net.send({ t: 'dead', dir: V.norm(V.sub(Player.p, from || Player.p)) }); this.hud(); Game.msg('Down', 3, `You ${this.me} · ${this.them} Them`); this.check(); },
  check() { if (this.endT || max(this.me, this.them) < this.goal) return; const won = this.me > this.them; this.endT = 7; Game.msg(won ? 'You win' : 'They win', 7, `${this.me} to ${this.them}`); Net.send({ t: 'end' }); },
  hud() { const h = $('duelhud'); if (!h) return; h.hidden = !this.on; h.innerHTML = `You <b>${this.me}</b> · <b>${this.them}</b> Them`; },
  got(d) {
    if (d.t === 'go' && d.mode === 'coop') { Wander.coNext = d.seed; play('wander'); return; } if (Wander.co && Wander.on && Wander.got(d)) return;
    if (d.t === 'go') { this.next = [d.seed, d.map]; play('duel'); return; }
    if (!this.on) return;
    if (d.t === 's') { this.net = { ...d, at: performance.now() }; if (!d.dead && (!this.rival || this.rival.dead)) this.rival = new Rival(d.p); if (this.rival && !this.rival.dead) this.rival.net = this.net; }
    else if (d.t === 'b') { const own = this.rival && !this.rival.dead ? this.rival : { G: GUNS[(this.net && this.net.g) || 'rifle'] || GUNS.rifle }; this.echo = 1; Game.fire(own, d.p, d.d, d.sp, d.dmg * .8, null, d.i, d.k); this.echo = 0; }
    else if (d.t === 'g') { this.echo = 1; Game.grenade(d.p, d.v); this.echo = 0; }
    else if (d.t === 'dead') { if (this.rival) this.rival.fall(d.dir); this.me++; this.hud(); Game.note(`Down. You ${this.me} · ${this.them} Them`); Perks.gain && Perks.gain(25); this.check(); }
    else if (d.t === 'end') { this.check(); }
  },
  linked() { $('dsay').textContent = 'Linked.'; if (Net.host_) { const seed = (Math.random() * 2 ** 31) | 0, map = $('dpick').value; if ($('dmode') && $('dmode').value === 'coop') { Net.send({ t: 'go', seed, mode: 'coop' }); Wander.coNext = seed; play('wander'); return; } Net.send({ t: 'go', seed, map }); this.next = [seed, map]; play('duel'); } },
  lost() { if (!this.on) return; Game.msg('The other player is gone', 4, 'Back to the menu'); this.endT = 4; Net.close(); },
  stop() { this.on = 0; this.rival = null; Net.close(); this.hud(); },
};

// what this player does that the other one must see
{
  const fire = Game.fire, nade = Game.grenade, reset = Game.reset, menu = Game.toMenu;
  Game.fire = function (own, p, d, sp, dmg, off, i, block) { const b = fire.apply(this, arguments); if (Duel.on && own === 'player' && !Duel.echo) Net.send({ t: 'b', p: p.map(v => +v.toFixed(3)), d: d.map(v => +v.toFixed(4)), sp, dmg, i: i || 0, k: block }); return b; };
  Game.grenade = function (p, v) { const g = nade.apply(this, arguments); if (Duel.on && !Duel.echo) Net.send({ t: 'g', p, v }); return g; };
  Game.reset = function () { if (Duel.on && !Duel.starting) Duel.stop(); return reset.apply(this, arguments); };
  Game.toMenu = function () { if (Duel.on) Duel.stop(); return menu.apply(this, arguments); };
}

// the menu page: host, or join, by swapping two codes
const DuelMenu = {
  mode: '',
  say(a, b, out, inp, btn) { $('dbox').hidden = false; $('dsay').textContent = a; $('dsay2').textContent = b || ''; $('dout').hidden = !out; $('dcopy').hidden = !out; $('din').hidden = !inp; $('dlink').hidden = !btn; if (btn) $('dlink').textContent = btn; },
  async host() { this.mode = 'host'; this.say('Making your code…'); try { const c = await Net.host(); $('dout').value = c; this.say('1. Send this code to the other player (any chat will do):', '2. Paste the answer they send back, then Connect.', 1, 1, 'Connect'); $('din').value = ''; } catch (e) { this.say('Could not start: ' + e.message); } },
  join() { this.mode = 'join'; $('din').value = ''; this.say("Paste the host's code here, then press Answer.", '', 0, 1, 'Answer'); },
  async go() {
    try {
      if (this.mode === 'host') { this.say('Connecting…', 'If nothing happens in half a minute, the two computers could not reach each other. Try again, or both join the same network.'); await Net.finish($('din').value); }
      else if (this.mode === 'join') { this.say('Making your answer…'); const c = await Net.join($('din').value); $('dout').value = c; this.say('Send this answer back to the host. The duel starts as soon as they connect.', '', 1, 0, ''); }
    } catch (e) { this.say(e.message || 'That code did not work.', '', this.mode === 'host', 1, this.mode === 'host' ? 'Connect' : 'Answer'); }
  },
  copy() { const t = $('dout'); t.select(); (navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).then(() => $('dcopy').textContent = 'Copied', () => { document.execCommand && document.execCommand('copy'); $('dcopy').textContent = 'Copied'; }); setTimeout(() => $('dcopy').textContent = 'Copy', 2000); },
  init() { if (!$('dhost')) return; $('dhost').addEventListener('click', () => this.host()); $('djoin').addEventListener('click', () => this.join()); $('dlink').addEventListener('click', () => this.go()); $('dcopy').addEventListener('click', () => this.copy()); },
};
DuelMenu.init();
