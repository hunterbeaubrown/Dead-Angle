'use strict';
/* gfx.js — tiny instanced WebGL2 renderer.
   Everything on screen is one of four unit meshes (box, cylinder, ball, rounded box)
   stretched by a 3x4 transform. No textures: surfaces are procedural in the shader. */

// ---------- math ----------
const { sin, cos, abs, min, max, sqrt, PI, floor, hypot, atan2, exp } = Math;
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
const MAT = { PAINT: 0, WALL: 1, CARPET: 2, CEIL: 3, WOOD: 4, METAL: 5, CLOTH: 6, FABRIC: 7, SOFT: 8, GLASS: 9, TILE: 10, SCREEN: 11, BRICK: 12, CONC: 13, ASPH: 14, LED: 15, LAMP: 16, CHUNK: 17 };
const BOX = 0, CYL = 1, BALL = 2, RBOX = 3, SHARD = 4;
const SOLID = 0, NOCAST = 1, BLEND = 2, VIEW = 3;

const GFX = (() => {
  const cv = document.getElementById('c');
  const gl = cv.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
  gl.getExtension('OES_texture_float_linear');

  // --- meshes (non-indexed pos+normal) ---
  const faces = [[0, 1, 2], [1, 2, 0], [2, 0, 1]];
  function cubeMesh(grid, p) { // p = superellipsoid exponent; 0 = plain cube
    const out = [];
    const vert = (ax, s, u, v) => {
      const q = [0, 0, 0]; q[ax[0]] = s; q[ax[1]] = u; q[ax[2]] = v;
      if (!p) { const n = [0, 0, 0]; n[ax[0]] = s; out.push(q[0] / 2, q[1] / 2, q[2] / 2, ...n); return; }
      const l = (abs(q[0]) ** p + abs(q[1]) ** p + abs(q[2]) ** p) ** (1 / p);
      out.push(...q.map(c => c / l / 2), ...V.norm(q.map(c => Math.sign(c) * abs(c / l) ** (p - 1))));
    };
    for (const ax of faces) for (const s of [-1, 1])
      for (let i = 0; i < grid.length - 1; i++) for (let j = 0; j < grid.length - 1; j++) {
        const [a, b, c, d] = [grid[i], grid[i + 1], grid[j], grid[j + 1]];
        vert(ax, s, a, c); vert(ax, s, b, c); vert(ax, s, b, d); vert(ax, s, a, c); vert(ax, s, b, d); vert(ax, s, a, d);
      }
    return out;
  }
  function cylMesh(n) {
    const o = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI, A = [cos(a), sin(a)], B = [cos(b), sin(b)];
      const v = (p, y, nx, ny, nz) => o.push(p[0] / 2, y, p[1] / 2, nx, ny, nz);
      v(A, -.5, A[0], 0, A[1]); v(B, -.5, B[0], 0, B[1]); v(B, .5, B[0], 0, B[1]);
      v(A, -.5, A[0], 0, A[1]); v(B, .5, B[0], 0, B[1]); v(A, .5, A[0], 0, A[1]);
      for (const y of [-.5, .5]) { v(A, y, 0, y * 2, 0); v(B, y, 0, y * 2, 0); v([0, 0], y, 0, y * 2, 0); }
    }
    return o;
  }
  function shardMesh() { // a broken lump: a cube with bitten-off corners and a kinked middle, flat shaded
    const r = n => { const s = sin(n * 12.9898) * 43758.5453; return s - floor(s); }, ring = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]], P = [-1, .15, 1].map((y, j) => ring.map(([x, z], i) => { const k = (x && z ? .70 : .94) * (j === 1 ? 1.06 : .84) * (.82 + .26 * r(i * 3 + j * 11)); return [x * k / 2, (y + .34 * (r(i + j * 17) - .5)) / 2, z * k / 2]; })), out = [];
    const tri = (a, b, c) => { let n = V.norm(V.cross(V.sub(b, a), V.sub(c, a))); const m = V.mul(V.add(V.add(a, b), c), 1 / 3); if (V.dot(n, m) < 0) { n = V.mul(n, -1);[b, c] = [c, b]; } for (const p of [a, b, c]) out.push(...p, ...n); };
    for (let j = 0; j < 2; j++) for (let i = 0; i < 8; i++) { const k = (i + 1) % 8; tri(P[j][i], P[j][k], P[j + 1][k]); tri(P[j][i], P[j + 1][k], P[j + 1][i]); } for (const j of [0, 2]) { const c = [.04, (j - 1) * .52, -.05]; for (let i = 0; i < 8; i++) tri(P[j][i], P[j][(i + 1) % 8], c); } return out;
  }
  const ballGrid = [-1, -.66, -.33, 0, .33, .66, 1].map(u => Math.tan(u * PI / 4));
  const meshes = [cubeMesh([-1, 1], 0), cylMesh(12), cubeMesh(ballGrid, 2), cubeMesh([-1, -.82, -.5, 0, .5, .82, 1], 6), shardMesh()];

  // --- instance batches ---
  const STR = 20, vbs = meshes.map(data => { const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); return vb; });
  const slot = mesh => {
    const vao = gl.createVertexArray(), ib = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbs[mesh]);
    for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
    gl.bindBuffer(gl.ARRAY_BUFFER, ib);
    [[3, 0], [3, 3], [3, 6], [3, 9], [4, 12], [4, 16]].forEach(([n, o], i) => {
      gl.enableVertexAttribArray(i + 2); gl.vertexAttribPointer(i + 2, n, gl.FLOAT, false, STR * 4, o * 4); gl.vertexAttribDivisor(i + 2, 1);
    });
    return { vao, ib, verts: meshes[mesh].length / 6, n: 0 };
  };
  const grid4 = f => [0, 1, 2, 3].map(() => meshes.map((_, m) => f(m)));
  const batches = grid4(m => ({ ...slot(m), a: new Float32Array(STR * 64) })); // rebuilt every frame
  const stage = grid4(() => ({ a: new Float32Array(STR * 64), n: 0 })); let cur = batches;
  gl.bindVertexArray(null);
  // Chunks hold geometry that rarely changes: draw into one between into() and seal(), then show it by passing it to frame()
  const into = () => { cur = stage; for (const l of stage) for (const b of l) b.n = 0; };
  function seal(ch) {
    ch = ch || { g: [{}, {}, {}, {}] };
    stage.forEach((l, i) => l.forEach((b, m) => {
      let s = ch.g[i][m]; if (!s) { if (!b.n) return; s = ch.g[i][m] = slot(m); } s.n = b.n; if (!b.n) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, s.ib); gl.bufferData(gl.ARRAY_BUFFER, b.a.subarray(0, b.n * STR), gl.STATIC_DRAW);
    })); gl.bindVertexArray(null); cur = batches; return ch;
  }
  const free = ch => { if (ch) for (const l of ch.g) for (const m in l) { gl.deleteVertexArray(l[m].vao); gl.deleteBuffer(l[m].ib); } };

  /* put(layer, mesh, transform, size, colour, {m: material, e: emissive, a: alpha, t: taper}) */
  let ghost = 0; // while set, solid things are drawn as a faint shimmer (cloaks)
  function put(layer, mesh, m, s, c, o = {}) {
    if (ghost && layer !== BLEND) { layer = BLEND; o = { m: MAT.GLASS, a: ghost }; c = V.mix(c, [.6, .8, .9], .8); }
    const b = cur[layer][mesh];
    if ((b.n + 1) * STR > b.a.length) { const n = new Float32Array(b.a.length * 2); n.set(b.a); b.a = n; }
    const a = b.a; let i = b.n++ * STR;
    a[i] = m[0] * s[0]; a[i + 1] = m[1] * s[0]; a[i + 2] = m[2] * s[0];
    a[i + 3] = m[3] * s[1]; a[i + 4] = m[4] * s[1]; a[i + 5] = m[5] * s[1];
    a[i + 6] = m[6] * s[2]; a[i + 7] = m[7] * s[2]; a[i + 8] = m[8] * s[2];
    a[i + 9] = m[9]; a[i + 10] = m[10]; a[i + 11] = m[11];
    a[i + 12] = c[0]; a[i + 13] = c[1]; a[i + 14] = c[2]; a[i + 15] = o.e || 0;
    a[i + 16] = o.m || 0; a[i + 17] = o.a === undefined ? 1 : o.a; a[i + 18] = o.add || 0; a[i + 19] = o.t === undefined ? 1 : o.t;
  }
  // Tapered cylinder between two points
  function limb(layer, p, q, r1, r2, c, o = {}) {
    const d = V.sub(q, p), l = V.len(d) || 1e-4, y = V.mul(d, 1 / l);
    const x = V.norm(V.cross(y, abs(y[1]) > .95 ? [1, 0, 0] : [0, 1, 0])), z = V.cross(x, y);
    put(layer, CYL, [...x, ...y, ...z, ...V.mix(p, q, .5)], [r1 * 2, l, r1 * 2], c, { ...o, t: r2 / r1 });
  }
  const clear = () => { for (const l of batches) for (const b of l) b.n = 0; };
  let shown = [];
  function drawLayer(i, upload) {
    for (const ch of shown) for (const m in ch.g[i]) { const s = ch.g[i][m]; if (s.n) { gl.bindVertexArray(s.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, s.verts, s.n); } }
    for (const b of batches[i]) if (b.n) {
      gl.bindVertexArray(b.vao);
      if (upload) { gl.bindBuffer(gl.ARRAY_BUFFER, b.ib); gl.bufferData(gl.ARRAY_BUFFER, b.a.subarray(0, b.n * STR), gl.DYNAMIC_DRAW); }
      gl.drawArraysInstanced(gl.TRIANGLES, 0, b.verts, b.n);
    }
  }

  // --- shaders ---
  const H = '#version 300 es\nprecision highp float;precision highp sampler2DShadow;\n';
  const VS = H + `
layout(location=0) in vec3 p; layout(location=1) in vec3 n;
layout(location=2) in vec3 ax; layout(location=3) in vec3 ay; layout(location=4) in vec3 az; layout(location=5) in vec3 at;
layout(location=6) in vec4 col; layout(location=7) in vec4 ex;
uniform mat4 VP; out vec3 wp,wn,lp,sz,ln; out vec4 vc; flat out vec4 vx;
void main(){ vec3 q=p; q.xz*=mix(1.,ex.w,p.y+.5);
 wp=ax*q.x+ay*q.y+az*q.z+at; vec3 l2=vec3(dot(ax,ax),dot(ay,ay),dot(az,az))+1e-9;
 wn=normalize(ax*n.x/l2.x+ay*n.y/l2.y+az*n.z/l2.z); sz=sqrt(l2); lp=p; ln=n; vc=col; vx=ex; gl_Position=VP*vec4(wp,1.); }`;
  const FS = H + `
in vec3 wp,wn,lp,sz,ln; in vec4 vc; flat in vec4 vx; out vec4 O;
uniform vec3 eye,fdir,fogc,cl[9]; uniform float flash,time,bevel,fogd,vm; uniform mat4 SM; uniform vec2 mapS;
uniform sampler2D LM,LD; uniform sampler2DShadow SH; uniform vec4 dp[8]; uniform vec3 dc[8];
vec3 pw(vec2 p){ vec2 q=mod(floor(p/24.),3.); return cl[int(q.y)*3+int(q.x)]; }
float h(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return ns(p)*.5+ns(p*2.1)*.3+ns(p*4.3)*.2;}
vec2 at3(vec3 p){return vec2(p.x+p.z,p.y);}
void main(){
 vec3 N=normalize(wn),E=normalize(eye-wp); int m=int(vx.x+.5); if(m==9&&dot(N,E)<0.) discard; float D=length(eye-wp);
 if(m==8){ float f=abs(dot(N,E)); float a=f*f*f*f*vx.y*smoothstep(0.,.25,wp.y+.05); vec3 c=vc.rgb;
   if(vc.a<=0.){ c*=texture(LM,wp.xz/mapS).rgb*pw(wp.xz)*.8+.03; for(int i=0;i<8;i++){vec3 d=dp[i].xyz-wp;c+=vc.rgb*dc[i]*max(0.,1.-length(d)/dp[i].w)*.4;} } else c*=vc.a;
   O=vec4(c*a,a*(1.-vx.z)); return; }
 vec3 an=abs(ln); bool world=(m==1||m==2||m==3||m==10||m==12||m==13||m==14);
 vec3 P=world?wp:lp*sz; vec3 aw=world?abs(N):an;
 vec2 uv=aw.y>.6?P.xz:(aw.x>.6?P.zy:P.xy);
 vec3 c=vc.rgb; float rough=.7,spec=.04,edge=0.,bk=.004;
 // fake bevel: bend normals near the edges of plain boxes
 if(bevel>0.&&!world&&max(an.x,max(an.y,an.z))>.999&&sz.x*sz.y*sz.z>1e-7){ vec3 d=(.5-abs(lp))*sz; vec3 k=(1.-an)*smoothstep(.014,0.,d); edge=max(k.x,max(k.y,k.z)); }
 if(m==1){ float w=fb(uv*1.3)*.5+fb(uv*9.)*.16; c*=.74+.4*w; float y=wp.y;
   if(aw.y<.5){ c=mix(c,vec3(.075,.085,.09),step(y,.14)); c*=mix(.62,1.,smoothstep(0.,.8,y))*mix(.75,1.,smoothstep(3.1,2.5,y)); c*=1.-.25*smoothstep(.55,.8,fb(vec2(uv.x*3.,uv.y*.35)));
     c=mix(c,c*.55,smoothstep(.012,.0,abs(y-1.05))); } rough=.8; }
 else if(m==2){ float g=h(floor(wp.xz*90.)); vec2 t=wp.xz-.5*floor(wp.xz*2.); vec2 id=floor(wp.xz); c*=.72+.35*g; c*=.9+.16*h(id); vec2 f=abs(fract(wp.xz)-.5); c*=1.-.25*smoothstep(.485,.5,max(f.x,f.y)); c*=.75+.4*fb(wp.xz*.8); rough=1.; spec=.01; }
 else if(m==3){ vec2 f=abs(fract(wp.xz/vec2(1.,.5))-.5)*vec2(1.,.5); float g=min(.5-f.x,.25-f.y); c*=.8+.2*smoothstep(.0,.02,g); c*=.9+.14*h(floor(wp.xz*60.)); c*=1.-.45*smoothstep(.62,.82,fb(wp.xz*.55+7.)); }
 else if(m==10){ vec2 f=abs(fract(wp.xz*1.25)-.5); float g=smoothstep(.485,.497,max(f.x,f.y)); c*=mix(.9+.15*h(floor(wp.xz*1.25)),.4,g); c*=.8+.35*fb(wp.xz*1.5); rough=mix(.24,.62,smoothstep(.35,.75,fb(wp.xz*2.3)));spec=.05; }
 else if(m==4){ vec2 q=sz.x>sz.z?uv.yx:uv; float g=fb(vec2(q.x*22.+fb(q*2.)*3.,q.y*1.4)); c*=.65+.6*g; rough=.45; spec=.05; }
 else if(m==5){ float g=ns(uv*vec2(3.,160.)); c*=.82+.2*g; float w=fb(uv*7.); c*=.8+.3*w; rough=.36; spec=.35; c=mix(c,c*1.8+.03,edge*.6); }
 else if(m==6){ vec3 q=lp*sz; float g=fb(q.xy*9.+q.z*7.); c*=.7+.5*step(.48,g)*.6+.25*ns(q.xy*120.); rough=.9; spec=.02; }
 else if(m==12){ vec2 b=uv/vec2(.5,.125); float r=floor(b.y); b.x+=.5*mod(r,2.); vec2 f=fract(b); float g=step(f.x,.035)+step(f.y,.12); vec2 id=vec2(floor(b.x),r); c*=.62+.55*h(id)+.25*ns(uv*40.); c=mix(c,vec3(.17,.16,.15),min(g,1.)); c*=.65+.6*fb(uv*.9); c*=mix(.55,1.,smoothstep(0.,.9,wp.y+aw.y*9.)); rough=.85; spec=.03; }
 else if(m==13){ vec2 q=uv/vec2(3.,2.5); vec2 f=abs(fract(q)-.5); float s=smoothstep(.497,.4995,max(f.x,f.y*1.001)); vec2 hl=abs(fract(uv/vec2(1.5,1.25))-.5); c*=.62+.5*fb(uv*1.1)+.2*ns(uv*28.); c*=1.-.5*s; c*=1.-.4*smoothstep(.035,.02,length(hl*vec2(1.5,1.25)))*step(aw.y,.5); c*=1.-.35*smoothstep(.55,.85,fb(vec2(uv.x*2.5,uv.y*.3))); rough=mix(.5,.85,fb(uv*1.7)); spec=.035; }
 else if(m==14){ float w=smoothstep(.5,.62,fb(wp.xz*.35+3.)); c*=.6+.5*h(floor(wp.xz*70.))*.5+.4*fb(wp.xz*2.); c*=mix(1.,.45,w); rough=mix(.85,.06,w); spec=mix(.02,.12,w); if(N.y>.5&&w>.01) N=normalize(N+w*.07*vec3(ns(wp.xz*7.+time*1.3)-.5,0.,ns(wp.zx*8.+20.-time*1.1)-.5)); }
 else if(m==17){ vec3 q=lp*sz+vc.rgb*9.; c*=.55+.5*fb(q.xy*7.+q.z*5.)+.3*ns(q.zy*30.); rough=.95; spec=.01; }
 else if(m==7){ c*=.78+.3*ns(uv*260.)+.14*fb(uv*6.); rough=1.; spec=.015; }
 else if(m==11){ vec2 q=lp.xy+.5; float l=step(.35,h(vec2(floor(q.y*14.),floor(q.x*9.+h(vec2(floor(q.y*14.),2.))*5.)))); c*=an.z>.5?.25+.9*l*step(.08,q.x)*step(q.x,.92)+.1*sin(wp.y*700.+time*9.):.02; }
 else { c*=.86+.2*fb(uv*11.); rough=.5; spec=.06; c=mix(c,c*1.35+.01,edge*.5); }
 // relief: treat the pattern's own brightness as height and tilt the normal down its slope
 if(m==12) bk=.034; else if(m==13) bk=.016; else if(m==1) bk=.010; else if(m==10) bk=.007; else if(m==14) bk=.014; else if(m==2) bk=.012; else if(m==17) bk=.03; else if(m==4) bk=.008; else if(m==6) bk=.014; else if(m==11||m==15||m==16||m==9) bk=0.;
 { float H=dot(c,vec3(.33))/max(dot(vc.rgb,vec3(.33)),.02); vec3 dx=dFdx(wp),dy=dFdy(wp); vec3 r1=cross(dy,N),r2=cross(N,dx); float dt=dot(dx,r1); vec3 g=sign(dt)*(dFdx(H)*r1+dFdy(H)*r2)*bk/(1.+D*.12); float gm=length(g),mx=abs(dt)*.75; if(gm>mx) g*=mx/gm; if(abs(dt)>1e-12&&vm<.5) N=normalize(abs(dt)*N-g); }
 float gs=0.; if(wn.y>.9&&wp.y<.1) gs=m==10?clamp((1.-rough)*1.15,0.,.9):m==14?clamp((.85-rough)*1.15,0.,.92):m==13?(1.-rough)*.6:0.;
 // baked room light with a dominant direction
 vec2 mu=(wp.xz+N.xz*.36)/mapS; vec3 PW=pw(wp.xz+N.xz*.36); vec3 L=texture(LM,mu).rgb*PW; vec4 ld=texture(LD,mu); vec3 dl=normalize(ld.xyz+vec3(0,.001,0));
 vec4 sp=SM*vec4(wp+wn*(abs(wn.y)<.5?.11:.05),1.); sp.xyz=sp.xyz*.5+.5; float sh=0.; vec2 px=vec2(1./2048.);
 float ra=h(floor(gl_FragCoord.xy)*.0371)*6.283; for(int i=0;i<8;i++){ float an2=ra+float(i)*2.4; sh+=texture(SH,vec3(sp.xy+vec2(cos(an2),sin(an2))*sqrt(float(i)+.5)*.95*px,sp.z-.0018)); } sh/=8.; if(world&&abs(N.y)<.5) sh=1.; if(max(abs(sp.x-.5),abs(sp.y-.5))>.495) sh=1.;
 float nd=max(dot(N,dl),0.); float di=nd*mix(.22,1.,sh);
 float ao=N.y>.5&&wp.y<.1?ld.a:1.;
 vec3 lit=L*(.17+.07*N.y+.86*di)*ao+vec3(.010,.013,.018);
 float gl=exp2(10.*(1.-rough)+1.); vec3 Hh=normalize(dl+E); vec3 sc=L*pow(max(dot(N,Hh),0.),gl)*spec*(gl*.12+1.)*sh;
 float fr=pow(1.-max(dot(N,E),0.),5.); sc+=L*fr*(1.-rough)*.35;
 for(int i=0;i<8;i++){ if(dp[i].w<=0.)continue; vec3 d=dp[i].xyz-wp; float r=length(d); d/=r; float a=max(0.,1.-r/dp[i].w); a*=a/(1.+r*r*.35);
   lit+=dc[i]*a*(max(dot(N,d),0.)*.9+.1); sc+=dc[i]*a*pow(max(dot(N,normalize(d+E)),0.),gl)*spec*2.; }
 if(flash>0.){ vec3 lo=eye+vec3(0,-.12,0); vec3 d=lo-wp; float r=length(d); d/=r; float k=dot(-d,fdir); float co=smoothstep(.86,.965,k)*(.75+.25*smoothstep(.995,.97,k)); float a=flash*co*6./(1.+r*r*.16);
   vec3 fc=vec3(1.,.94,.82); lit+=fc*a*max(dot(N,d),0.)*.55; sc+=fc*a*pow(max(dot(N,normalize(d+E)),0.),gl)*spec*1.5; }
 float vc2=vc.a; vec3 o=c*lit+sc*(m==5?mix(vec3(1),c*3.,.5):vec3(1)); if(m==15) vc2*=step(.0,sin(time*(2.+5.*h(floor(at3(wp)*9.)))+40.*h(floor(at3(wp)*9.)+3.))); if(m==16) vc2*=dot(PW,vec3(.3,.6,.1)); o+=vc.rgb*vc2*(m==11?c/max(vc.rgb,vec3(.01)):vec3(1));
 float fg=1.-exp(-D*fogd); o=mix(o,fogc+L*.022,fg);
 if(m==9){ float a=(.10+.5*fr)*min(1.,vx.y); O=vec4(vc.rgb*L*.15+sc*4.+L*fr*.25,a); return; }
 O=vec4(o*vx.y,vx.y<.999?vx.y:vm>.5?1.:gs);
}`;
  // Screen-space pass at half size: rgb = what polished or wet floors reflect, a = how enclosed a point is
  const AFS = H + `in vec2 uv; out vec4 O; uniform sampler2D T,DZ; uniform vec2 pr,px; uniform vec3 up; uniform float ey,time;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 P(vec2 u){ float d=texture(DZ,u).r*2.-1.; float z=9./(90.05-d*89.95); return vec3((u*2.-1.)*pr*z,-z); }
void main(){ if(texture(DZ,uv).r>=1.){O=vec4(0,0,0,1);return;} vec3 p=P(uv); vec3 l=p-P(uv-vec2(px.x,0)),r=P(uv+vec2(px.x,0))-p,b=p-P(uv-vec2(0,px.y)),t=P(uv+vec2(0,px.y))-p; vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
 float rn=h(uv),o=0.,rs=min(.95/(-p.z)/pr.y*.5,.2); for(int i=0;i<12;i++){ float a=rn*6.283+float(i)*2.4,q=rs*sqrt((float(i)+.5)/12.); vec3 v=P(uv+vec2(cos(a)*pr.y/pr.x,sin(a))*q)-p; float vv=dot(v,v); o+=max(0.,dot(v,n)-.012+p.z*.0025)/(vv+.02)*(1.-smoothstep(0.,1.1,vv)); }
 float ao=clamp(1.-o/12.*1.15,.16,1.); vec3 s=vec3(0); float g=texture(T,uv).a;
 if(g>.03&&g<.96&&dot(n,up)>.85&&ey+dot(p,up)<.12){ vec3 e=normalize(p),d=reflect(e,up); float tt=.12; for(int i=0;i<36;i++){ tt*=1.16; vec3 q=p+d*tt*(.92+.16*rn); if(q.z>-.06) break; vec2 u=q.xy/(-q.z)/pr*.5+.5; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) break; float dz=P(u).z-q.z; if(dz>0.&&dz<.18+tt*.22){ u+=(vec2(h(uv+3.1),h(uv+7.7))-.5)*(1.-g)*.035; vec2 m=smoothstep(vec2(0),vec2(.12),u)*smoothstep(vec2(1),vec2(.88),u); s=min(texture(T,u).rgb,vec3(5.))*m.x*m.y; break; } }
  s*=g*(.14+1.25*pow(1.-max(0.,dot(-e,up)),2.1)); }
 O=vec4(s,ao); }`;
  const SVS = H + `
layout(location=0) in vec3 p; layout(location=2) in vec3 ax; layout(location=3) in vec3 ay; layout(location=4) in vec3 az; layout(location=5) in vec3 at; layout(location=7) in vec4 ex;
uniform mat4 VP; void main(){ vec3 q=p; q.xz*=mix(1.,ex.w,p.y+.5); gl_Position=VP*vec4(ax*q.x+ay*q.y+az*q.z+at,1.); }`;
  const QVS = H + `out vec2 uv; void main(){ uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(uv*2.-1.,0,1); }`;
  const BFS = H + `in vec2 uv; out vec4 O; uniform sampler2D T; uniform vec2 d; uniform float th;
void main(){ vec3 c=vec3(0); float w=0.; for(int i=-5;i<=5;i++){ float g=exp(-float(i*i)/9.); vec3 s=min(texture(T,uv+d*float(i)).rgb,vec3(20.)); if(th>0.) s=max(s-th,0.); c+=s*g; w+=g; } O=vec4(c/w,1.); }`;
  const PFS = H + `in vec2 uv; out vec4 O; uniform sampler2D T,B,A; uniform vec4 sh[4]; uniform vec2 apx; uniform float slow,hurt,time,asp,dead,hq,tint;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){ vec2 q=uv-.5; vec2 u=uv;
 for(int i=0;i<4;i++){ if(sh[i].w<=0.)continue; vec2 d=uv-sh[i].xy; d.x*=asp; float r=length(d); float k=smoothstep(.07,.0,abs(r-sh[i].z))*sh[i].w; u-=d/(r+.001)*k*.05; }
 u-=q*dot(q,q)*.10*slow; float ca=(.0006+.006*slow+.006*hurt)*dot(q,q)*4.;
 vec3 c=vec3(texture(T,u+q*ca).r,texture(T,u).g,texture(T,u-q*ca).b);
 if(slow>0.01){ vec3 z=c; for(int i=1;i<5;i++) z+=texture(T,u-q*float(i)*.006*slow).rgb; c=mix(c,z/5.,slow*.7); }
 if(hq>.5&&texture(T,u).a<.97){ vec4 a=vec4(0); for(int i=0;i<9;i++) a+=texture(A,u+(vec2(i%3,i/3)-1.)*apx*1.1); a/=9.; float lu=dot(c,vec3(.3,.6,.1)); c=c*mix(a.a,1.,smoothstep(.8,2.5,lu))+a.rgb; }
 c+=texture(B,u).rgb*(.5+.5*slow); if(tint>0.) c=mix(c,c*vec3(1.08,.98,.80)+vec3(.006,.004,0.),tint);
 c*=1.-dot(q,q)*(.9+.7*slow);
 float g=dot(c,vec3(.3,.6,.1)); c=mix(c,vec3(g)*vec3(.86,1.,1.12),slow*.55);
 c=mix(c,vec3(g*1.1,g*.12,g*.1),clamp(hurt*dot(q,q)*3.2,0.,.9)); c=mix(c,vec3(g*.7,g*.06,g*.06),dead*.8);
 c*=.94; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2));
 c=mix(c,c*c*(3.-2.*c),.22); c+=(h(uv+fract(time))-.5)*.035; O=vec4(c,1.); }`;

  function prog(vs, fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o));
      gl.attachShader(p, o);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  const main = prog(VS, FS), shadow = prog(SVS, H + 'void main(){}'), blur = prog(QVS, BFS), post = prog(QVS, PFS), aop = prog(QVS, AFS);
  const emptyVao = gl.createVertexArray();

  // --- targets ---
  const tex = (w, h, ifmt, fmt, type, filt, data = null) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const fbo = t => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; };
  const shT = tex(2048, 2048, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  const shF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shF);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shT, 0); gl.drawBuffers([gl.NONE]);

  let W = 0, HH = 0, R = null, scale = 1;
  function resize() {
    const r = min(devicePixelRatio || 1, 1200 / max(1, innerHeight)) * scale, w = max(2, floor(innerWidth * r)), h = max(2, floor(innerHeight * r));
    if (w === W && h === HH) return;
    W = cv.width = w; HH = cv.height = h;
    if (R) { R.t.forEach(t => gl.deleteTexture(t)); R.f.forEach(f => gl.deleteFramebuffer(f)); R.rb.forEach(b => gl.deleteRenderbuffer(b)); }
    const fmt = hdr ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];
    const ms = gl.createFramebuffer(), rb = [gl.createRenderbuffer(), gl.createRenderbuffer()], S = min(4, gl.getParameter(gl.MAX_SAMPLES));
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    [[fmt[0], gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([f, a], i) => {
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb[i]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, S, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, rb[i]);
    });
    const bw = max(1, w >> 2), bh = max(1, h >> 2);
    const t = [tex(w, h, ...fmt, gl.LINEAR), tex(bw, bh, ...fmt, gl.LINEAR), tex(bw, bh, ...fmt, gl.LINEAR)];
    const f = t.map(fbo), dt = tex(w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, f[0]); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dt, 0);
    const aw = max(1, w >> 1), ah = max(1, h >> 1), at = tex(aw, ah, ...fmt, gl.LINEAR); R = { t: [...t, dt, at], f: [...f, ms, fbo(at)], rb, bw, bh, dt, at, aw, ah, af: 4 };
    R.f.length === 5 || console.warn('targets');
  }

  // --- baked light textures (see world.js) ---
  let LM = null, LD = null, mapW = 1, mapH = 1, shadowM = null; const SH = 46;
  function setLight(w, h, mw, mh, col, dir) {
    if (LM) { gl.deleteTexture(LM); gl.deleteTexture(LD); }
    LM = tex(w, h, gl.RGBA16F, gl.RGBA, gl.FLOAT, gl.LINEAR, col); LD = tex(w, h, gl.RGBA16F, gl.RGBA, gl.FLOAT, gl.LINEAR, dir);
    for (const t of [LM, LD]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); }
    mapW = mw; mapH = mh;
  }
  const patchLight = (x, y, n, col, dir) => [[LM, col], [LD, dir]].forEach(([t, d]) => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, n, n, gl.RGBA, gl.FLOAT, d); });

  function frame(cam, fx) {
    resize(); shown = fx.chunks;
    { const q = SH / 2048 * 16, l = xfLook([Math.round(fx.center[0] / q) * q, 0, Math.round(fx.center[1] / q) * q], [.2, -1, .13], [0, 0, 1]); shadowM = m4mul([2 / SH, 0, 0, 0, 0, 2 / SH, 0, 0, 0, 0, -.08, 0, 0, 0, 0, 1], viewFrom(l)); }
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.viewport(0, 0, 2048, 2048); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(shadow.p); gl.uniformMatrix4fv(shadow.u.VP, false, shadowM); drawLayer(SOLID, true);

    gl.bindFramebuffer(gl.FRAMEBUFFER, R.f[3]); gl.viewport(0, 0, W, HH);
    gl.clearColor(fx.fog[0], fx.fog[1], fx.fog[2], 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const u = main.u, view = viewFrom(cam.m), asp = W / HH;
    const VP = m4mul(perspective(cam.fov, asp, .05, 90), view);
    gl.useProgram(main.p);
    [[LM, 'LM'], [LD, 'LD'], [shT, 'SH']].forEach(([t, n], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u[n], i); });
    gl.uniformMatrix4fv(u.VP, false, VP); gl.uniformMatrix4fv(u.SM, false, shadowM);
    gl.uniform3f(u.eye, cam.m[9], cam.m[10], cam.m[11]); gl.uniform3f(u.fdir, -cam.m[6], -cam.m[7], -cam.m[8]);
    gl.uniform3f(u.fogc, fx.fog[0], fx.fog[1], fx.fog[2]); gl.uniform1f(u.fogd, fx.fog[3]); gl.uniform3fv(u.cl, fx.power); gl.uniform1f(u.flash, fx.flash); gl.uniform1f(u.time, fx.time); gl.uniform2f(u.mapS, mapW, mapH); gl.uniform1f(u.bevel, 1); gl.uniform1f(u.vm, 0);
    const dp = new Float32Array(32), dc = new Float32Array(24);
    fx.lights.slice(-8).forEach((l, i) => { dp.set([...l.p, l.r], i * 4); dc.set(l.c, i * 3); });
    gl.uniform4fv(u.dp, dp); gl.uniform3fv(u.dc, dc);
    drawLayer(SOLID); drawLayer(NOCAST, true);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false); drawLayer(BLEND, true); gl.depthMask(true); gl.disable(gl.BLEND);
    if (fx.hq) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, R.f[3]); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, R.f[0]); gl.blitFramebuffer(0, 0, W, HH, 0, 0, W, HH, gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, R.f[3]); }
    gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniform1f(u.vm, 1);
    gl.uniformMatrix4fv(u.VP, false, m4mul(perspective(.95, asp, .01, 10), view)); gl.uniform1f(u.flash, fx.flash * .12);
    shown = []; drawLayer(VIEW, true);

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, R.f[3]); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, R.f[0]);
    gl.blitFramebuffer(0, 0, W, HH, 0, 0, W, HH, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(emptyVao); gl.useProgram(blur.p); gl.viewport(0, 0, R.bw, R.bh); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(blur.u.T, 0);
    if (fx.hq) {
      const a = aop.u, tf = Math.tan(cam.fov / 2), m = cam.m; gl.useProgram(aop.p); gl.bindFramebuffer(gl.FRAMEBUFFER, R.f[4]); gl.viewport(0, 0, R.aw, R.ah); gl.bindTexture(gl.TEXTURE_2D, R.t[0]); gl.uniform1i(a.T, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, R.dt); gl.uniform1i(a.DZ, 1); gl.uniform2f(a.pr, tf * asp, tf); gl.uniform2f(a.px, 1 / W, 1 / HH); gl.uniform3f(a.up, m[1], m[4], m[7]); gl.uniform1f(a.ey, m[10]); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE0); gl.useProgram(blur.p); gl.viewport(0, 0, R.bw, R.bh);
    }
    const pass = (src, dst, x, y, th) => { gl.bindFramebuffer(gl.FRAMEBUFFER, R.f[dst]); gl.bindTexture(gl.TEXTURE_2D, R.t[src]); gl.uniform2f(blur.u.d, x / R.bw, y / R.bh); gl.uniform1f(blur.u.th, th); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    pass(0, 1, 1, 0, .85); pass(1, 2, 0, 1, 0); pass(2, 1, 2.2, 0, 0); pass(1, 2, 0, 2.2, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, HH); gl.useProgram(post.p);
    gl.bindTexture(gl.TEXTURE_2D, R.t[0]); gl.uniform1i(post.u.T, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, R.t[2]); gl.uniform1i(post.u.B, 1); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, R.at); gl.uniform1i(post.u.A, 2); gl.uniform2f(post.u.apx, 1 / R.aw, 1 / R.ah); gl.uniform1f(post.u.hq, fx.hq ? 1 : 0); gl.uniform1f(post.u.tint, fx.tint || 0);
    const sh = new Float32Array(16);
    fx.shocks.slice(-4).forEach((s, i) => { const q = project(VP, s.p); if (q) sh.set([q[0], 1 - q[1], s.t * s.s / max(q[2], 1), (1 - s.t) * s.k], i * 4); });
    gl.uniform4fv(post.u.sh, sh);
    for (const k of ['slow', 'hurt', 'time', 'dead']) gl.uniform1f(post.u[k], fx[k]); gl.uniform1f(post.u.asp, asp);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    api.VP = VP;
  }
  // World point -> [x 0..1, y 0..1 from top, depth], or null when behind the camera
  function project(m, p) {
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; if (w < .05) return null;
    return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * .5 + .5, .5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * .5, w];
  }
  const api = { put, limb, clear, into, seal, free, frame, setLight, patchLight, project, VP: null, set ghost(v) { ghost = v; }, get scale() { return scale; }, set scale(s) { scale = s; } };
  return api;
})();
