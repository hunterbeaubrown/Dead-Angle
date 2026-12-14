// A photo studio for models: load in the console, then stage([ids], bones, {yaw, at:[x,y,z], d: distance})
window.stage=(list,o={})=>{Game.mode='test';document.getElementById('menu').hidden=true;GFX.clear();const at=o.at||[0,1,0],d=o.d||3,yaw=(o.yaw===undefined?Math.PI:o.yaw),p=o.pitch||0,f=dirOf(yaw,p),e=V.add(at,f,-d),cam={m:xfLook(e,f),fov:o.fov||.6};
 // the models float in an empty field level lit by the sun
 const off=window.__spot||(window.__spot=[...Player.p]);const M0=xf(off[0],off[1],off[2]);const C={m:xfMul(M0,cam.m),fov:cam.fov};
 window.__list=()=>{for(const [ids,B,q] of list){const b=(B||[[1,0,0,0,1,0,0,0,1,0,0,0]]);GFX.model(q&&q.layer||0,ids,b.map(m=>xfMul(M0,m)),{...q,c:xfPt(M0,[0,1,0]),r:3,f:(q&&q.f)||.2});}};
 const cm=Player.camera,pc=Game.cam;Player.camera=()=>C;Game.cam=C;const dv=window.drawViewGun;const r=Story.hud;const vis=document.getElementById('hud');if(vis)vis.style.visibility=o.hud?'':'hidden';const rig={x:off[0],z:off[2],p:off,draw:window.__list};World.rigs.push(rig);const ps=Game.squads;Game.squads=[];Game._actors=null;Player.dead=true;try{Game.draw(1/60);Game.draw(1/60)}finally{World.rigs.splice(World.rigs.indexOf(rig),1);Player.camera=cm;Player.dead=false;Game.squads=ps;Game._actors=null;Game.mode='pause';Game.drawn=true}return __err};
'ok'

window.re=async(...f)=>{for(const n of f.length?f:['models.js']){let s=await (await fetch('/'+n+'?'+Math.random())).text();(0,eval)(s.replace(/^'use strict';/,'').replace(/^const /gm,'var '))}}; // reload a script in place
window.faces=(F,o={})=>{const t=performance.now();GFX.defModel('h',Sculpt.build([People.head(F)]));const ids=['h','ey'];GFX.defModel('ey',People.eyes(F));for(const k of ['hair','beard']){const g=People[k](F);if(g){GFX.defModel(k,Sculpt.build([g]));ids.push(k)}}const ms=performance.now()-t;const I=[1,0,0,0,1,0,0,0,1,0,0,0],L=(o.yaws||[-.45,.9,2.6]).map((y,i)=>[ids,Array.from({length:20},()=>xfMul(xf((i-1)*.27,0,0),xfMul(xf(...People.HE,y),xfInv(xf(...People.HE))))),{}]);return [ms|0,stage(L,{at:[0,1.60,0],d:1.1,fov:.42,...o})]};
'ok'

window.fresh=async()=>{mission('desert');Game.mode='play';Story.hang()};
'ok'

// soldiers on open ground, frozen in any pose: arena(); show([mk('rifle',{gun:1},yaw,x)],{at,d})
window.arena=(m='desert')=>{mission(m);Game.mode='play';Story.hang();let best=null;for(let i=0;i<900&&!best;i++){const x=rnd(30,World.SPAN-30),z=rnd(30,World.SPAN-30);let ok=1,y=World.floorAt(x,z,30);for(let a=0;a<8&&ok;a++)for(const r of [1.5,3,5]){const X=x+cos(a)*r,Z=z+sin(a)*r;if(World.walk[World.ci(X,Z,0)]||abs(World.floorAt(X,Z,30)-y)>.15)ok=0}if(ok)best=[x,y,z]}window.__spot=best;return best};
window.mk=(k,f={},yaw=0,x=0)=>{const b=window.__spot,S=new Squad([[b[0]+x,b[2]]],[k]),e=S.alive[0];e.p=[b[0]+x,b[1],b[2]];e.yaw=e.aimYaw=yaw;e.pitch=0;e.crouch=0;Object.assign(e,f);e.pose(0);return e};
window.show=(es,o)=>{const b=window.__spot,r={x:b[0],z:b[2],p:b,draw(){es.forEach(e=>e.draw?e.draw():e())}};World.rigs.push(r);const s=stage([],o);World.rigs.splice(World.rigs.indexOf(r),1);return s};
window.load=async()=>{for(let i=0;i<80&&!(window.Game||typeof Game!=='undefined');i++)await new Promise(r=>setTimeout(r,100));(0,eval)(await (await fetch('/tools/test.js?'+Math.random())).text())};
'ok'

// first-person view with a given weapon: fp('rifle',{ads:1})
window.fp=(k,o={})=>{const b=window.__spot,P=Player;Game.mode='test';P.dead=false;P.p=[...b];P.v=[0,0,0];P.yaw=o.yaw||0;P.pitch=o.pitch||0;P.draw=0;P.bob=0;P.run=0;P.sl=0;P.sway=[0,0];mouse.aim=0;P.ads=o.ads||0;P.reloadT=o.q?GUNS[k].reload*(1-o.q):0;P.cook=o.cook||0;P.cool=0;P.kickZ=0;P.kitT=o.kit||0;P.cur=0;P.slots[0]={k,ammo:9,res:30};for(const id of ['menu'])document.getElementById(id).hidden=true;Game.draw(1e-5);Game.mode='pause';Game.drawn=true;return __err};
'ok'

// several views on one sheet: await sheet([()=>fp('rifle'),()=>fp('smg')],2)
window.sheet=async(list,cols=2,w=400,h=300)=>{const cv=document.getElementById('c'),o=document.createElement('canvas');o.width=w*cols;o.height=h*Math.ceil(list.length/cols);const g=o.getContext('2d');list.forEach((f,i)=>{f();g.drawImage(cv,(i%cols)*w,Math.floor(i/cols)*h,w,h)});let im=document.getElementById('sheet');if(!im){im=document.createElement('img');im.id='sheet';im.style.cssText='position:fixed;inset:0;width:100%;height:100%;object-fit:contain;z-index:99;background:#000';document.body.append(im)}im.style.display='';im.src=o.toDataURL('image/jpeg',.92);await im.decode();return __err};
window.boot=async m=>{};'ok'

window.waitAll=async(ids=Models.all(),s=40)=>{Models.want(ids);const t=performance.now();while(Models.left(ids)&&performance.now()-t<s*1e3)await new Promise(r=>setTimeout(r,50));return [performance.now()-t|0,Models.left(ids),Models.broken]};'ok'

// load any level by itself and stand at its start: lev(district(8,[...])); then look([x,y,z],yaw,pitch)
window.lev=(L,ready)=>{Story.hang();Game.story=0;Game.mode='play';document.getElementById('menu').hidden=true;Game.enter({...L,hold:0,ready(l){const s=l.start||[1,1],c=World.cellAt(s[0]*C+12,s[1]*C+12);const k=World.nearestFree(c.x+12,c.z+12);Player.reset(World.cx(k),World.cz(k),-Math.PI/2);if(l.hall&&typeof crown!=='undefined')crown(l);ready&&ready(l)}});const t=performance.now();let n=0;while(Game.L&&performance.now()-t<40000){Game.loadTick(1);n++}window.__map=()=>{const o=[];for(let J=0;J<L.n;J++)o.push(Array.from({length:L.n},(_,I)=>(World.cellAt(I*C+12,J*C+12)||{}).type).join(' '));return o.join('\n')};return (performance.now()-t|0)+' ms'};
window.eyeAt=(p,yaw=0,pitch=0,fov)=>{Player.god=1;const cm=Player.camera;Player.camera=()=>({m:xf(p[0],p[1],p[2],yaw,pitch,0),fov:fov||1.2});for(const c of World.cells.values())c.seen=true;for(const e of World.edges.values())e.shown=true;const d=drawViewGun;Game.draw(1/60);Game.draw(1/60);Player.camera=cm};
'ok'

// walk round the prop of a kind nearest to the player: await propShow('car')
window.propShow=(k,d=4.6)=>{Game.mode='test';const c=World.props.filter(p=>p.k===k&&!p.down).sort((a,b)=>Math.hypot(a.x-Player.p[0],a.z-Player.p[2])-Math.hypot(b.x-Player.p[0],b.z-Player.p[2]))[0],at=(a,h)=>()=>eyeAt([c.x+Math.sin(a)*d,(c.y||0)+h,c.z+Math.cos(a)*d],a,-Math.atan2(h-.7,d),1);return sheet([at(.9,1.7),at(2.2,1.5),at(3.6,1.2),at(5.2,2.6)],2,640,480)};
// the start of several missions, from a little above: await starts(['hotel','snow'])
window.starts=(ms,role,h=6)=>sheet(ms.map(m=>()=>{mission(m,role);document.getElementById('fade').style.display='none';document.getElementById('hud').style.visibility='hidden';const p=Player.p,H=World.level.hall,t=H?[(H.I+H.w/2)*24,0,(H.J+H.h/2)*24]:center(ofType('plaza')[0]||World.main()[0]);eyeAt([p[0],p[1]+h,p[2]],Math.atan2(-(t[0]-p[0]),-(t[2]-p[2])),-.02,1.2)}),2,640,480);

// the gun and both hands as an onlooker sees them: await hold('rifle',{ads:0}) - from the left, the right, below and the front
window.hold=async(k,o={})=>{fp(k,o);const P=Player,b=window.__spot,cam={m:xf(b[0],b[1]+3.6,b[2],0,0,0),fov:1.2},views=[[-Math.PI/2,0],[Math.PI/2,0],[-.6,.9],[Math.PI*.8,-.2]],at=V.add(b,o.at||[.12,3.44,-.70]);
 const rig={x:b[0],z:b[2],p:b,draw(){const q=GFX.put,m=GFX.model,l=GFX.limb,f=x=>x===VIEW?SOLID:x;GFX.put=(L,...a)=>q(f(L),...a);GFX.model=(L,...a)=>m(f(L),...a);GFX.limb=(L,...a)=>l(f(L),...a);try{P.dead=false;dv(P,cam,1e-5)}finally{GFX.put=q;GFX.model=m;GFX.limb=l}}};
 World.rigs.push(rig);const dv=window.drawViewGun,cm=P.camera;window.drawViewGun=()=>{};try{await sheet(views.map(([y,p])=>()=>{const f=dirOf(y,p);P.dead=true;P.camera=()=>({m:xfLook(V.add(at,f,-(o.d||.75)),f),fov:o.fov||.6});Game.mode='test';for(const c of World.cells.values())c.seen=true;Game.draw(1e-5)}),2,640,480)}finally{P.camera=cm;P.dead=false;window.drawViewGun=dv;World.rigs.splice(World.rigs.indexOf(rig),1)}return __err};




// stand at a place without hands or gun in the picture: look(p, distance, yaw, height, pitch, fov)
window.look=(p,d,yaw,h=1.6,pitch=0,fov=.9)=>{const g=drawViewGun;Player.dead=true;Player.deadT=0;eyeAt([p[0]+Math.sin(yaw)*d,p[1]+h,p[2]+Math.cos(yaw)*d],yaw,pitch,fov);Player.dead=false};
// a camera that stays where it is put: see(p, yaw, pitch, fov), seeB(distance, yaw, height, pitch) round the giant; see0() gives the player's back
window.see0=()=>{if(window.cam0)Player.camera=cam0};
window.see=(p,yaw,pitch,fov)=>{window.cam0=window.cam0||Player.camera;Player.camera=()=>({m:xf(p[0],p[1],p[2],yaw,pitch,0),fov:fov||1.2});for(const c of World.cells.values())c.seen=true;Game.draw(1/60);Game.draw(1/60)};
window.seeB=(d,yaw,h,pitch,fov)=>{const B=Story.beast;see([B.p[0]+Math.sin(yaw)*d,h,B.p[2]+Math.cos(yaw)*d],yaw,pitch,fov)};
window.step=(n,f)=>{Game.mode='play';for(let i=0;i<n;i++){Player.hp=100;if(f)f(i);Game.cam=Player.camera();Game.tick(1/60)}Game.draw(1/60);Game.mode='test'};
