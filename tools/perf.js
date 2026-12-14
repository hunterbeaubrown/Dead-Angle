/* perf.js: how long does a frame take? Load after go.js and go0().
   await perf()  -> {cpu: our own work, gpu: until the card is done, n: draw calls, tris} in ms, at the window's size */
window.glx=document.getElementById('c').getContext('webgl2');
window.fin=()=>glx.readPixels(0,0,1,1,glx.RGBA,glx.UNSIGNED_BYTE,new Uint8Array(4));
window.perf=async(n=20,o={})=>{const P=Player;GFX.scale=o.scale||1;let calls=0,tris=0,d0=glx.drawElementsInstanced,d1=glx.drawElements;Game.cam=P.camera();for(let i=0;i<3;i++)Game.draw(1/60);fin();
 glx.drawElementsInstanced=function(m,v,t,a,c){calls++;tris+=v*c/3;return d0.call(glx,m,v,t,a,c)};glx.drawElements=function(m,c,t,f){calls++;tris+=c/3;return d1.call(glx,m,c,t,f)};Game.draw(1/60);delete glx.drawElementsInstanced;delete glx.drawElements;fin();
 const C=[],G=[];for(let i=0;i<n;i++){const t=performance.now();Game.draw(1/60);const a=performance.now();fin();C.push(a-t);G.push(performance.now()-t);if(i%5===4)await new Promise(r=>setTimeout(r,0))}const md=a=>+a.sort((x,y)=>x-y)[a.length>>1].toFixed(1);return {cpu:md(C),all:md(G),calls,ktris:Math.round(tris/1000),size:glx.drawingBufferWidth+'x'+glx.drawingBufferHeight}};
window.card=()=>{const e=glx.getExtension('WEBGL_debug_renderer_info');return e?glx.getParameter(e.UNMASKED_RENDERER_WEBGL):'?'};
// perfAll(): every mission from where it starts, looking four ways; worst direction counts
window.perfAll=async(list=['city','hotel','desert','snow','limbo','mail','plum','giant'])=>{const R={};for(const m of list){mission(m,'crew');for(let i=0;i<30;i++)Game.tick(1/60);const P=Player;let w=null;for(let a=0;a<4;a++){P.yaw=a*Math.PI/2;const q=await perf(6);if(!w||q.all>w.all)w=q}R[m]=w;await breathe()}return R};
// passes(): how long the card spends on each part of a frame (ms), split where the target or program changes
window.passes=async(n=6)=>{const e=glx.getExtension('EXT_disjoint_timer_query_webgl2');if(!e)return 'no timers';const T={},qs=[];let q=null;const end=()=>{if(q){glx.endQuery(e.TIME_ELAPSED_EXT);q=null}},go=k=>{end();q=glx.createQuery();glx.beginQuery(e.TIME_ELAPSED_EXT,q);qs.push([k,q])};
 const bf=glx.bindFramebuffer,up=glx.useProgram;let names=new Map(),pn=new Map(),fb='x',pr='x',fresh=1;const nm=(m,o,p)=>{if(!o)return p+'0';if(!m.has(o))m.set(o,p+(m.size+1));return m.get(o)};
 const s0=V;Game.cam=Player.camera();glx.bindFramebuffer=function(t,f){bf.call(glx,t,f);if(t!==glx.READ_FRAMEBUFFER){fb=nm(names,f,'f');go(fb+'/'+pr)}};glx.useProgram=function(p){up.call(glx,p);pr=nm(pn,p,'p');go(fb+'/'+pr)};
 for(let i=0;i<n;i++){fb='x';Game.draw(1/60);end();fin()}
 delete glx.bindFramebuffer;delete glx.useProgram;fin();await new Promise(r=>setTimeout(r,400));for(const[k,x]of qs){if(!glx.getQueryParameter(x,glx.QUERY_RESULT_AVAILABLE)){T.missing=(T.missing||0)+1;continue}T[k]=(T[k]||0)+glx.getQueryParameter(x,glx.QUERY_RESULT)/1e6/n}for(const k in T)T[k]=+T[k].toFixed(2);return T};
// cmp(['city']): with and without drawing depth first; parts of the main pass
window.cmp=async(list=['city','hotel','snow'])=>{const R={};for(const m of list){mission(m,'crew');for(let i=0;i<20;i++)Game.tick(1/60);GFX.scale=1;R[m]=[await perf(8)];GFX.noEarly=1;R[m].push((await perf(8)).all);GFX.noEarly=0;R[m].push(await passes())}return R};
// short(): the main pass only, for the mission that is loaded: [everything, main shader, depth]
window.short=async()=>{const p=await passes(8),b=await perf(8);return [b.all,p['f2/p3'],p['f2/p4']]};
// trial(): the same three views, middle of 15 frames each
window.trial=async()=>{const R=[];for(const m of ['city','hotel','snow']){mission(m,'crew');for(let i=0;i<20;i++)Game.tick(1/60);GFX.scale=1;await perf(6);R.push((await perf(15)).all)}return R};
// seed(n): the same "random" numbers every time, so that two measurements see the same level; seed() stops it
window.seed=n=>{if(n===undefined){if(window.R0)Math.random=R0;return}window.R0=window.R0||Math.random;let a=n>>>0;Math.random=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
window.trial=async(list=['city','hotel','snow'])=>{const R=[];for(const m of list){seed(7);mission(m,'crew');for(let i=0;i<20;i++)Game.tick(1/60);seed();GFX.scale=1;await perf(6);R.push((await perf(15)).all)}return R};
// who(): triangles (thousands) by mesh size, and pieces, in one frame
window.who=()=>{const d0=glx.drawElementsInstanced,d1=glx.drawElements,T={};const add=(k,n,c)=>{const t=T[k]=T[k]||[0,0,0];t[0]+=n;t[1]+=c;t[2]++};glx.drawElementsInstanced=function(m,v,t,a,c){add('verts'+v,v*c/3000,c);d0.call(glx,m,v,t,a,c)};glx.drawElements=function(m,c,t,f){add('model',c/3000,1);d1.call(glx,m,c,t,f)};Game.draw(1/60);delete glx.drawElementsInstanced;delete glx.drawElements;for(const k in T)T[k]=T[k].map(Math.round).join('/');return T};
// fps(): frames per second as they really come, for 3 seconds, with the sharpness fixed
window.fps=async(s=3)=>{let n=0,t0=0;Game.noScale=1;GFX.scale=1;return await new Promise(r=>{const f=t=>{Game.tick(1/60);Game.draw(1/60);if(!t0)t0=t;else n++;if(t-t0>s*1000)r(+(n*1000/(t-t0)).toFixed(1));else requestAnimationFrame(f)};requestAnimationFrame(f)})};
// parts(): the same frame with groups of drawing left out, to see what each really costs
window.parts=async(scale=.1)=>{const R={},P=glx,o={};const on=(n,f)=>{o[n]=P[n];P[n]=f},off=()=>{for(const n in o)delete P[n]};const go=async k=>{R[k]=(await perf(12,{scale})).all};
 let t=performance.now();for(let i=0;i<20;i++)fin();R.fin=+((performance.now()-t)/20).toFixed(2);await go('all');
 const d0=glx.drawElementsInstanced,d1=glx.drawElements,d2=glx.drawArrays;const test=async(k,f)=>{const saved=perf;glx.drawElementsInstanced=function(m,v,t,a,c){if(f('i',v,c))d0.call(glx,m,v,t,a,c)};glx.drawElements=function(m,c,t,x){if(f('m',c,1))d1.call(glx,m,c,t,x)};glx.drawArrays=function(m,a,c){if(f('f',c,1))d2.call(glx,m,a,c)};
  Game.cam=Player.camera();const G=[];for(let i=0;i<15;i++){const t=performance.now();Game.draw(1/60);fin();if(i>2)G.push(performance.now()-t)}G.sort((a,b)=>a-b);R[k]=+G[6].toFixed(1);delete glx.drawElementsInstanced;delete glx.drawElements;delete glx.drawArrays};
 GFX.scale=scale;await test('none',()=>0);await test('onlyFull',k=>k==='f');await test('onlyModels',k=>k==='m');await test('onlyBoxes',(k,v)=>k==='i'&&v===36);await test('noLand',(k,v)=>!(k==='i'&&v>1e5));await test('onlyLand',(k,v)=>k==='i'&&v>1e5);await test('onlyRest',(k,v)=>k==='i'&&v!==36&&v<1e5);await test('all2',()=>1);return R};
// flow(): milliseconds per frame when many frames follow each other, as in play. cpu: our share of it
window.flow=async(n=40,scale=1)=>{GFX.scale=scale;Game.cam=Player.camera();for(let i=0;i<10;i++)Game.draw(1/60);fin();const t=performance.now();let c=0;for(let i=0;i<n;i++){const a=performance.now();Game.draw(1/60);c+=performance.now()-a;if(i%4===3)glx.flush()}fin();return [+((performance.now()-t)/n).toFixed(1),+(c/n).toFixed(1)]};
window.flows=async(list=['city','hotel','snow'])=>{const R={};for(const m of list){await trial([m]);R[m]=[await flow(),await flow(40,.1)]}return R};
// doors(): the cost of looking through every open odd door of a mission, against the same view with it shut
window.doors=async(list=['city','snow'],d=3)=>{const R={};for(const m of list){await trial([m]);const out=R[m]=[];for(const r of Rifts.list.slice(0,3))for(const E of [r.a,r.b]){const P=Player;P.p=xfPt(E.M,[0,0,d]);P.p[1]=World.floorAt(P.p[0],P.p[2],E.p[1]+1);P.rp=null;P.yaw=E.yaw;P.pitch=0;World.setZone(E.z);for(const c of World.cells.values())c.seen=c.seen||c.zone===E.z||c.zone===E.f.z;r.k=0;r.want=0;const a=await flow(20);r.k=r.want=1;const b=await flow(20);r.k=r.want=0;out.push([a[0],b[0],b[1]])}}return R};
// presets(['city']): ms per frame with every quality setting
window.presets=async(list=['city','snow'])=>{const R={};for(const m of list){await trial([m]);R[m]={};for(const p in Quality.SETS){opts.g={preset:p};Quality.apply();const a=await flow(30,Math.min(1,Quality.now.scale));R[m][p]=a[0]}}return R};
// think(['mail']): ms per game step (without drawing), average and worst, while things happen
window.think=async(list,n=240)=>{const R={};for(const m of list){await trial([m]);God=1;const T=[];for(let i=0;i<n;i++){const t=performance.now();Game.tick(1/60);T.push(performance.now()-t);if(i%60===59)await new Promise(r=>setTimeout(r,0))}T.sort((a,b)=>a-b);R[m]={avg:+(T.reduce((a,b)=>a+b)/n).toFixed(1),p95:+T[n*.95|0].toFixed(1),max:+T[n-1].toFixed(1),draw:await flow(20)}}return R};
