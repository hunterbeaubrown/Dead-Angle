'use strict';
/* maths.js — vectors, transforms, and the numbers that name materials, shapes and layers. Used by the page and by the sculpting workers. */

// ---------- math ----------
const { sin, cos, tan, acos, abs, min, max, sqrt, PI, floor, hypot, atan2, exp } = Math;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - exp(-k * dt));
const smooth = t => (t = clamp(t), t * t * (3 - 2 * t));
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[floor(Math.random() * a.length)];
const angDiff = (a, b) => { let d = (a - b) % (2 * PI); return d > PI ? d - 2 * PI : d < -PI ? d + 2 * PI : d; };
const V = {
  add: (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: a => hypot(a[0], a[1], a[2]),
  dist: (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  norm: a => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  mix: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)],
};
// Forward is -Z at yaw 0; positive yaw turns left, positive pitch looks up.
const dirOf = (yaw, pitch = 0) => [-sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch)];
// 3x4 transforms: [xAxis, yAxis, zAxis, translation]
const xf = (x, y, z, yaw = 0, pitch = 0, roll = 0) => {
  const a = cos(yaw), b = sin(yaw), c = cos(pitch), d = sin(pitch), e = cos(roll), f = sin(roll);
  return [a * e + b * d * f, c * f, -b * e + a * d * f, -a * f + b * d * e, c * e, b * f + a * d * e, b * c, -d, a * c, x, y, z];
};
const xfMul = (a, b) => {
  const r = new Array(12);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++)
    r[i * 3 + j] = a[j] * b[i * 3] + a[3 + j] * b[i * 3 + 1] + a[6 + j] * b[i * 3 + 2] + (i === 3 ? a[9 + j] : 0);
  return r;
};
const xfPt = (m, p) => [0, 1, 2].map(j => m[j] * p[0] + m[3 + j] * p[1] + m[6 + j] * p[2] + m[9 + j]);
// Transform whose -Z looks along d
const xfLook = (p, d, up = [0, 1, 0]) => {
  const z = V.norm(V.mul(d, -1)), x = V.norm(V.cross(up, z)), y = V.cross(z, x);
  return [...x, ...y, ...z, ...p];
};
const m4mul = (a, b) => { const r = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[i * 4 + j] += a[k * 4 + j] * b[i * 4 + k]; return r; };
const perspective = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]; };
const viewFrom = m => [m[0], m[3], m[6], 0, m[1], m[4], m[7], 0, m[2], m[5], m[8], 0, -(m[0] * m[9] + m[1] * m[10] + m[2] * m[11]), -(m[3] * m[9] + m[4] * m[10] + m[5] * m[11]), -(m[6] * m[9] + m[7] * m[10] + m[8] * m[11]), 1];

// ---------- materials & layers ----------
const MAT = { PAINT: 0, WALL: 1, CARPET: 2, CEIL: 3, WOOD: 4, METAL: 5, CLOTH: 6, FABRIC: 7, SOFT: 8, GLASS: 9, TILE: 10, SCREEN: 11, BRICK: 12, CONC: 13, ASPH: 14, LED: 15, LAMP: 16, CHUNK: 17, SAND: 18, SNOW: 19, ROCK: 20, GRASS: 21, PAPER: 22, PARQ: 23, BLOCK: 24, SKIN: 25, WATER: 26, FIELD: 27, RIFT: 28, CAMO: 29, GUN: 30, POLY: 31, LEATHER: 32, HAIR: 33, EYE: 34, WEB: 35, GLOW: 36, WIN: 37, CAR: 38, LEAF: 39, BLADE: 40 };
const BOX = 0, CYL = 1, BALL = 2, RBOX = 3, SHARD = 4, CARB = 5, CARG = 6, BOULD = 7, TUFT = 8, LEAFS = 9;
const SOLID = 0, NOCAST = 1, BLEND = 2, VIEW = 3;
