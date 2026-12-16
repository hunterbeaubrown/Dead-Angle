'use strict';
/* perks.js — experience, ranks and perks: earned everywhere (story, battles, Endless), kept between games, free to change at any time. */
const PERKS = [
  ['Soldier', { steady: ['Steady hands', 'Guns kick a third less.'], hands: ['Quick hands', 'Reload faster.'], rounds: ['Heavy rounds', 'Your bullets do 12% more damage.'], pockets: ['Deep pockets', 'More spare ammunition, and one more grenade and health kit to start with.'] }],
  ['Survivor', { skin: ['Thick skin', 'You take 15% less damage.'], medic: ['Field medic', 'Health kits work faster and heal you completely.'], thirst: ['Adrenaline', 'Every enemy you bring down heals you a little.'], wind: ['Second wind', 'Once every minute and a half, a deadly hit slows time instead of killing you.'] }],
  ['Ghost', { feet: ['Light feet', 'Move faster, and make half the noise.'], mind: ['Slow mind', 'Slow time lasts 40% longer.'], blade: ['Edge', 'Blades hit harder, and a kill with one refills slow time.'], eye: ['Hawk eye', 'Enemies you aim at stay marked, even behind walls.'] }],
  ['Driver', { plating: ['Plating', 'Your vehicles take 25% less damage.'], loader: ['Fast loader', 'Shells, rockets and missiles come back faster.'], mechanic: ['Mechanic', 'Vehicles repair themselves while nobody is hitting them, and while you stand next to them.'], eject: ['Ejector', 'When a vehicle goes, you come out with full health and slow time.'] }],
];
const PERK = Object.fromEntries(PERKS.flatMap(([, q]) => Object.entries(q)));
const Perks = {
  xp: 0, got: {}, seen: new Map(), tagT: 0,
  load() { try { const s = JSON.parse(localStorage.getItem('deadangle-perks') || 'null'); if (s) { this.xp = +s.xp || 0; for (const k in s.got || {}) if (PERK[k]) this.got[k] = 1; } } catch { } },
  store() { if (this.mute) return; try { localStorage.setItem('deadangle-perks', JSON.stringify({ xp: this.xp, got: this.got })); } catch { } },
  need: r => 125 * r * (r + 3) / 2, // experience for rank r: 250, 625, 1125...
  rank() { let r = 0; while (this.need(r + 1) <= this.xp) r++; return r; },
  spent() { return Object.keys(this.got).length; }, get points() { return min(16, this.rank()) - this.spent(); },
  gain(n) { if (Game.mode === 'menu') return; const a = this.rank(); this.xp += n; const b = this.rank(), e = $('xp'); if (b > a) { Snd.play('rank', null, 1); Game.msg(`Rank ${b}`, 3.2, this.points > 0 ? 'A new perk is waiting in the menu' : ''); } this.sum = (this.showT > 0 ? this.sum : 0) + n; e.textContent = `+${this.sum}`; e.style.opacity = 1; this.showT = 1.5; this.store(); },
  kill(e) { const big = e.arm ? 60 : e.air ? 80 : e.kind ? 25 : 10, P = Player; this.gain(big); if (perk('thirst') && !P.dead && !P.mech && !P.veh) P.hp = min(maxHp(), P.hp + 6); if (perk('blade') && P.G && P.G.melee) P.meter = 1; },
  step(dt) { if ((this.showT -= dt) < 0) $('xp').style.opacity = 0; const P = Player, v = P.veh; if (v && !v.dead && perk('mechanic') && v.hurtT > 5 && v.hp < v.max) v.hp = min(v.max, v.hp + dt * 18);
    if (!perk('eye') || !P.p) { if (this.seen.size) this.seen.clear(); return; } const t = Game.time; if ((this.tagT -= dt) < 0 && mouse.aim && !P.dead && !P.veh) { this.tagT = .15; const o = P.eye(), d = P.look(); for (const e of Game.foes()) { const q = V.sub(e.J.ne, o), l = V.len(q); if (l < 160 && V.dot(q, d) / l > .9985 - .01 / max(4, l) && World.los(o, e.J.ne)) this.seen.set(e, t + 7); } } for (const [e, u] of this.seen) if (u < t || e.dead) this.seen.delete(e); },
  draw() { for (const e of this.seen.keys()) { const m = Game.cam.m, q = [m[9], m[10], m[11]], p = V.add(e.J.he, [0, .5, 0]), d = V.sub(p, q), l = V.len(d), n = V.mul(d, 1 / l), s = min(l, 1.5), k = max(.010, .16 / l) * s; GFX.put(BLEND, BALL, xf(...V.add(q, n, s)), [k, k, k], [1, .25, .1], { m: MAT.SOFT, e: 5, a: .9, add: 1 }); } },
  list() {
    const el = $('pklist'), r = this.rank(), next = this.need(r + 1), had = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.perk : ''; el.textContent = ''; $('pkpts').textContent = `Rank ${r}. ${this.points > 0 ? `${this.points} ${this.points === 1 ? 'point' : 'points'} to spend. ` : ''}${next - this.xp} experience to the next rank. Fights, side jobs, missions and battles all count.`; $('pkreset').disabled = !this.spent();
    for (const [n] of PERKS) { const h = document.createElement('h3'); h.textContent = n; el.append(h); } for (let i = 0; i < 4; i++) for (const [, q] of PERKS) { const k = Object.keys(q)[i], b = document.createElement('button'), t = document.createElement('b'), d = document.createElement('small'), on = this.got[k]; b.className = 'job' + (on ? ' at' : ''); b.dataset.perk = k; t.textContent = q[k][0] + (on ? ' ✓' : ''); d.textContent = q[k][1]; b.append(t, d); b.disabled = !on && this.points < 1; b.addEventListener('click', () => { if (on) delete this.got[k]; else if (this.points > 0) this.got[k] = 1; else return; Snd.play(on ? 'click' : 'chime', null, .5); this.store(); this.list(); }); el.append(b); if (k === had) b.focus({ preventScroll: true }); }
  },
  reset() { this.got = {}; this.store(); this.list(); $('pklist').querySelector('button:not(:disabled)')?.focus(); },
};
const perk = k => !!Perks.got[k];
Perks.load();
