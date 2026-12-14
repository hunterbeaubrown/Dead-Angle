'use strict';
/* menu.js — the title and pause menus: choosing a side, replaying missions, options. Every page works with mouse, keyboard and controller. */
const Menu = {
  page: 'main',
  show(id) { this.page = id; for (const p of document.querySelectorAll('#menu .page')) p.hidden = p.id !== 'p-' + id; if (id === 'main') this.main(); if (id === 'missions') this.missions(); if (id === 'battles') Battles.list(); if (id === 'perks') Perks.list(); $('menu').scrollTop = 0; const p = $('p-' + id), b = p.querySelector('[autofocus]:not([hidden])') || p.querySelector('button:not([hidden])'); if (b) b.focus({ preventScroll: true }); },
  main() {
    const on = Game.mode !== 'menu', s = Story.save, n = MISSIONS.length, some = s.at > 0 || s.kit || Object.keys(s.jobs).length, t = (id, v) => { $(id).hidden = !v; }; t('cont', !on && some && s.at < n); t('go', 1); $('go').textContent = on ? 'Resume' : some ? 'New story' : 'Play'; $('go').classList.toggle('ghost', !on && some && s.at < n); t('mis', !on && (s.at > 0 || Object.keys(s.ends).length)); t('endless', !on); t('btl', !on); t('quit', on); t('mapb', on && Game.story); t('lead', !on);
    if (some && s.at < n) $('cont').textContent = `Continue: ${Story.t(MISSIONS[s.at].title)}`; $('where').textContent = on ? Game.story ? `${Story.M.floor}. ${Story.t(Story.M.title)}` : War.on ? War.cfg.name : `Endless, area ${World.depth + 1}` : '';
  },
  missions() {
    const el = $('mislist'), s = Story.save; el.textContent = ''; MISSIONS.forEach((m, i) => { const ok = i <= s.at || Object.keys(s.ends).length, b = document.createElement('button'), t = document.createElement('b'), d = document.createElement('small'), js = Object.keys(m.rewards); b.className = 'job'; t.textContent = ok ? Story.t(m.title) : 'Not reached yet'; d.textContent = m.floor + (ok && js.length ? `. ${js.filter(k => s.jobs[k]).length} of ${js.length} side jobs done` : ''); b.disabled = !ok; b.append(t, d); b.addEventListener('click', () => play('replay', i)); el.append(b); });
    $('misrole').textContent = s.role === 'mark' ? 'You are playing as Adrian Vale.' : 'You are playing as Rook, one of the crew.';
  },
  start(role) { const s = Story.save, ups = s.role === role && s.at >= MISSIONS.length ? { ups: s.ups, jobs: s.jobs } : {}; Story.save = { ...Story.fresh(role), ...ups }; Story.store(); play('story'); }, // a finished story can be played again with what you found
  big() { document.body.classList.toggle('big', opts.big === 1 || (opts.big < 0 && !!Pad.on)); },
  init() {
    for (const b of document.querySelectorAll('[data-go]')) b.addEventListener('click', () => this.show(b.dataset.go)); for (const b of document.querySelectorAll('[data-role]')) b.addEventListener('click', () => this.start(b.dataset.role));
    $('go').addEventListener('click', () => { if (Game.mode === 'pause') play(); else this.show('role'); }); $('cont').addEventListener('click', () => play('story')); $('endless').addEventListener('click', () => play('endless')); $('quit').addEventListener('click', () => Game.toMenu()); $('mapb').addEventListener('click', () => { play(); Game.map(1); }); $('mapx').addEventListener('click', () => Game.map(0));
    $('dgo').addEventListener('click', () => War.deploy()); $('dquit').addEventListener('click', () => Game.toMenu()); $('dmenu').addEventListener('click', () => Game.toMenu()); $('dnext').addEventListener('click', () => { Game.toMenu(); this.show('battles'); }); $('dagain').addEventListener('click', () => { const i = Battles.at; Game.toMenu(); play('battle', i); }); $('pkreset').addEventListener('click', () => Perks.reset()); $('btl').addEventListener('click', () => 0);
    const num = (id, k) => { const e = $(id); e.value = opts[k]; e.addEventListener('input', () => { opts[k] = +e.value; saveOpts(); if (k === 'big') this.big(); }); }, tick = (id, k) => { const e = $(id); e.checked = !!opts[k]; e.addEventListener('change', () => { opts[k] = e.checked ? 1 : 0; saveOpts(); }); };
    for (const k of ['sens', 'sway', 'diff', 'psens', 'assist', 'big', 'bsize']) num(k, k); for (const k of ['gfx', 'peek', 'invert', 'rumble', 'voice']) tick(k, k); const say = () => { const q = Snd.voices(); $('vq').textContent = q === 'good' ? 'natural' : q === 'plain' ? 'basic; Microsoft Edge has more natural ones' : 'none found in this browser'; }; say(); if (window.speechSynthesis && speechSynthesis.addEventListener) speechSynthesis.addEventListener('voiceschanged', () => setTimeout(say, 50));
    this.big(); this.show('main');
  },
};
addEventListener('keydown', e => { if (Game.mode === 'map' && (e.code === 'KeyM' || e.code === 'Escape')) { e.preventDefault(); Game.map(0); } else if (Game.mode !== 'play' && Game.mode !== 'map' && e.code === 'Escape' && Menu.page !== 'main') Menu.show('main'); });
