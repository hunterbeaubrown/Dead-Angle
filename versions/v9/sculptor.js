'use strict';
/* sculptor.js — a background worker that makes the models of models.js, so the game never has to wait for them. */
importScripts('maths.js', 'models.js');
onmessage = e => { try { const lods = JOBS[e.data]().map(Sculpt.pack); postMessage({ lods }, lods.flatMap(l => [l.buf, l.i.buffer])); } catch (x) { postMessage({ error: String(x) }); } };
