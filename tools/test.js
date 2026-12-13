window.__err=[];addEventListener('error',e=>{const m=e.message+' '+e.filename.split('/').pop()+':'+e.lineno+':'+e.colno;if(!__err.includes(m)&&__err.length<8)__err.push(m)});
window.view=(t,x,z,yaw,pitch=0)=>{Game.mode='test';document.getElementById('menu').hidden=true;const t0=performance.now();Game.start(t);const ms=performance.now()-t0;const c=World.cell;Game.fog=[...c.fog];const k=World.nearestFree(c.x+x,c.z+z);Player.p=[World.cx(k),0,World.cz(k)];Player.yaw=yaw;Player.pitch=pitch;Player.draw=0;Game.squads=[];Game._actors=null;return {t,ms:Math.round(ms),props:c.props.length}};
// run the simulation headlessly for s seconds
window.sim=(s,each)=>{const m=Game.mode;Game.mode='play';let worst=0,tot=0,n=0;for(let i=0;i<s*60;i++){const t=performance.now();if(each)each(i);Game.tick(1/60);const d=performance.now()-t;worst=Math.max(worst,d);tot+=d;n++;}Game.mode=m;return {avg:+(tot/n).toFixed(2),worst:+worst.toFixed(1)}};
// a bot that walks to random far places, shoots soldiers it can see, kicks, throws
window.bot=(secs,o={})=>{const R={deaths:0,kills:0,err:[],nan:0,depth:0,shifts:0,types:{},worst:0,slow:0,frames:0,vaults:0,breaks:0,stuck:0,picked:0,maxFoes:0,hist:[]};Game.mode='play';const P=Player;let path=[],pt=0,tot=0,lastP=[0,0],st=0,deadAt=0;
 for(let i=0;i<secs*60;i++){const t0=performance.now();try{
  if(P.dead){deadAt++;if(deadAt>60){R.deaths++;R.hist.push(World.depth+1);R.kills+=Game.kills;R.depth=Math.max(R.depth,World.depth);R.shifts+=World.shifts;Game.start(['office','warehouse','courtyard','lobby'][i%4]);path=[];deadAt=0}}
  else{ if(o.god)P.hp=100;R.types[World.cell.type]=(R.types[World.cell.type]||0)+1;
   const f=Game.foes();R.maxFoes=Math.max(R.maxFoes,f.length);let tgt=null,bd=26;for(const e of f){const d=V.dist(e.p,P.p);if(d<bd&&World.los(P.eye(),e.J.ne)){bd=d;tgt=e}}
   if(Game.fighting())R.fight=(R.fight||0)+1;pt-=1/60;if(!path.length||pt<0){pt=12;const cells=[...World.cells.values()].filter(c=>c!==World.cell);const c=(o.fresh?cells.filter(c=>!c.visited):cells);const q=(c.length?c:cells)[Math.floor(Math.random()*(c.length||cells.length))];const a=Game.free(q);if(a){const k=World.ci(a[0],a[1],a[2]),r=World.flood(P.p,null,(i,c)=>Math.hypot(World.cx(i)-World.cx(k),World.cz(i)-World.cz(k))<1?c:null,90);path=r?r.path:[];}}
   let mx=0,mz=0;if(path.length){const w=path[0],dx=w.x-P.p[0],dz=w.z-P.p[2],d=Math.hypot(dx,dz);if(d<.35)path.shift();else{mx=dx/d;mz=dz/d}if(w.vault){P.jumpBuf=.1}}
   const move=Math.atan2(-mx,-mz);if(tgt){R.tgt=(R.tgt||0)+1;if(o.stand&&i%240>60)mx=mz=0;const d=V.norm(V.sub(tgt.J.ne,P.eye()));const ty=Math.atan2(-d[0],-d[2]);P.yaw+=angDiff(ty,P.yaw)*.15;P.pitch+=(Math.asin(d[1])-P.pitch)*.15;mouse.held=mouse.fire=Math.abs(angDiff(ty,P.yaw))<(o.acc||.04);mouse.aim=bd>8}else{mouse.held=mouse.fire=mouse.aim=false;P.yaw+=angDiff(move,P.yaw)*.2;P.pitch*=.9}
   const rel=angDiff(move,P.yaw);keys.KeyW=(mx||mz)&&Math.cos(rel)>.38;keys.KeyS=(mx||mz)&&Math.cos(rel)<-.38;keys.KeyA=(mx||mz)&&Math.sin(rel)>.38;keys.KeyD=(mx||mz)&&Math.sin(rel)<-.38;keys.ShiftLeft=!tgt;
   if(i%40===0){if(P.gun.ammo<3)P.reload();if(P.item()){P.interact();R.picked++}}
   if(i%420===0&&tgt&&P.nades){P.startThrow()}if(i%420===30)P.endThrow();if(i%300===0)P.boot();if(o.boom&&i%(o.boom*60)===0)Game.boomAt([P.p[0]+rnd(-8,8),rnd(.1,1.5),P.p[2]+rnd(-8,8)]);
   R.use=R.use||{};const U=k=>R.use[k]=(R.use[k]||0)+1;if(!P.mech&&P.hp<50&&P.kits&&P.kitT<=0&&!o.god){P.heal();U('kit')}if(!P.mech&&i%500===0&&P.c4){P.plant();U('c4')}if(i%500===120&&Game.charges.length){P.detonate();U('det')}if(i%200===0){keys.KeyZ=rnd()<.3;keys.KeyX=!keys.KeyZ&&rnd()<.3}if(i%300===150&&P.gear){P.useGear();U(P.gear&&P.gear.k)}
   if(P.mech){U('mechFrames');mouse.aim=i%180<20&&!!tgt;if(i%400===0)P.boot();if(o.hop&&i%1500===0&&P.mech.boot<=0){P.interact();U('leave')}}else if(i%30===0&&P.suit()){P.interact();U('enter')}
   if(i%600===0&&o.spec&&Game.foes().length<9){const k=['mech','shield','wraith','sapper','hunter','blade'][(i/600)%6],a=Game.free([...World.cells.values()][Math.floor(Math.random()*World.cells.size)]);if(a){Game.squads.push(new Squad([a,[a[0]+.6,a[1]+.6]],[k,'rifle']));U('+'+k)}}
   R.bodies=Math.max(R.bodies||0,Phys.B.length);R.busy=Math.max(R.busy||0,Phys.busy);
   if(i%120===0){if(Math.hypot(P.p[0]-lastP[0],P.p[2]-lastP[1])<.4){st++;if(st>2){R.stuck++;path=[];pt=0}}else st=0;lastP=[P.p[0],P.p[2]]}
   if(!isFinite(P.p[0]+P.p[1]+P.p[2]+P.yaw+P.hp))R.nan++;for(const e of f)if(!isFinite(e.p[0]+e.p[1]+e.p[2]+e.yaw))R.nan++;
  P.draw=Math.max(0,P.draw-.08);Game.cam=P.camera();} Game.tick(1/60);}catch(e){if(R.err.length<6)R.err.push(e.stack.split('\n').slice(0,4).join(' | '));}
  const d=performance.now()-t0;tot+=d;if(d>R.worst)R.worst=d;if(d>14){R.slow++;(R.why=R.why||[]).length<12&&R.why.push(Math.round(d)+':'+[World.ver-R.pv,World.depth,World.queue.length,Game.grenades.length,Phys.B.length].join())}R.pv=World.ver;R.frames++;}
 R.kills+=Game.kills;R.depth=Math.max(R.depth,World.depth);R.shifts+=World.shifts;R.avg=+(tot/R.frames).toFixed(2);R.worst=+R.worst.toFixed(1);for(const k in R.types)R.types[k]=Math.round(R.types[k]/60);Game.mode='test';return R};
'ok'
window.still=()=>{for(const k in keys)keys[k]=false;mouse.held=mouse.fire=mouse.aim=false;Player.hp=100;Player.dead=false;Player.draw=0};window.at=(x,z,yaw,pitch=0)=>{const c=World.cell;Player.reset(c.x+x,c.z+z,yaw);Player.pitch=pitch;Player.draw=0;still()};'ok'

window.put=(k,x,z,yaw=0)=>{const c=World.cell,q=World.nearestFree(c.x+x,c.z+z),S=new Squad([[World.cx(q),World.cz(q)]],[k]);Game.squads.push(S);Game._actors=null;const e=S.alive[0];e.yaw=e.aimYaw=yaw;e.pose(0);return e};'ok'

// one special against a player who stands still: what does it do, and when?
window.trial=(kind,type,o={})=>{view(type,o.px||12,o.pz||20,0);at(o.px||12,o.pz||20,0);Game.mode='play';Game.corpses=[];const e=put(kind,o.x||12,o.z||5,Math.PI);const S=e.S;if(o.know){S.contact=true;S.lk.p=[...Player.p];S.lk.t=S.time}
 const L=[];let last='';const hp0=Player.hp;let br=0,ver=World.ver,dmgAt=0,charges=0;const op=Player.hurtT;for(let i=0;i<(o.t||25)*60;i++){if(o.know&&i%60===0&&!e.sees){S.lk.p=[...Player.p];S.lk.t=S.time-(o.old||0)}const h=Player.hp;Player.hp=100;try{Game.tick(1/60)}catch(x){L.push('ERR '+x.stack.split('\n').slice(0,3).join('|'));break}if(Player.hp<100&&!dmgAt){dmgAt=i/60}br+=Math.max(0,100-Player.hp);charges=Math.max(charges,Game.charges.length);
 const st=e.dead?'dead':(e.ph2||'')+(e.venting>0?'vent':'')+(e.plan[0]?e.plan[0].name:'')+(e.act?'/'+e.act.name:'')+(e.sees?' sees':'');if(st!==last){last=st;L.push((i/60).toFixed(1)+':'+st+'@'+d2(e.p,Player.p).toFixed(1))}}
 let holes=0;for(const ed of World.edges.values())holes+=ed.st.broken||0;for(const c of World.cells.values())holes+=c.st.broken||0;Game.mode='test';still();return {kind,type,dmg:Math.round(br),firstHit:dmgAt,holes,charges,end:d2(e.p,Player.p).toFixed(1),log:L.slice(0,16).join('  ')}};'ok'
// story helpers: finish any load at once, look from anywhere
window.ld=()=>{const t0=performance.now();let n=0;try{while(Game.L&&n++<2000)Game.tick(.05)}catch(e){return 'ERR '+e.stack.split('\n').slice(0,5).join(' | ')}return {ms:Math.round(performance.now()-t0),n,cells:World.cells.size,rigs:World.rigs.length,props:World.props.length,foes:Game.foes().length,steps:Story.steps.map(s=>s.t),p:Player.p.map(v=>+v.toFixed(1)),err:__err}};
window.mission=(k,li=0)=>{Game.mode='play';document.getElementById('menu').hidden=true;Game.talk=null;Story.hang();Story.begin(k);const r=ld();for(let i=0;i<li;i++){Story.deeper();Object.assign(r,ld())}Game.mode='test';return r};
window.eye=(x,y,z,yaw,pitch=0,ui=0)=>{Game.mode='test';Player.p=[x,y-1.62,z];Player.v=[0,0,0];Player.yaw=yaw;Player.pitch=pitch;Player.draw=0;Player.hp=100;World.cell=null;World.follow(Player,0,true);Game.fog=[...World.cell.fog];for(let i=0;i<80;i++)World.update(.02,.02);return 1};
'ok'

// plays a whole dream: walks the objectives, fights, solves, flies and drives
window.dream=(k,o={})=>{const P=Player,R={k,t:0,steps:[],tele:0,teleAt:[],deaths:0,dmg:0,err:[],nan:0,kills:0,worst:0,avg:0,veh:0,wreck:0,why:{}};Game.mode='play';Game.talk=null;Story.g=null;Story.begin(k);if(o.place){Story.guest().place=o.place;Story.begin(k)}
 let path=[],pt=0,stuck=0,lp=[0,0,0],last='',t0=0,rec=[],lit=[],hold=0,nt=0,c4=null,tot=0,n=0,hp=100,noP=0,li=-1;window.__h=-99;window.__w=false;const rel=()=>{for(const q in keys)keys[q]=false;mouse.held=mouse.fire=mouse.aim=false};
 const step=()=>Story.steps[Story.si],aim=p=>{const e=P.veh?(m=>[m[9],m[10],m[11]])(Game.cam.m):P.eye(),d=V.norm(V.sub(p,e)),y=Math.atan2(-d[0],-d[2]);P.yaw+=angDiff(y,P.yaw)*.2;P.pitch+=(Math.asin(d[1])-P.pitch)*.2;return Math.abs(angDiff(y,P.yaw))+Math.abs(Math.asin(d[1])-P.pitch)};
 for(let i=0;i<(o.max||420)*60;i++){n++;const tt=performance.now();P.draw=Math.max(0,P.draw-.08);try{Game.cam=P.camera()}catch(e){}
  try{
   if(Game.L){rel();Game.tick(1/60);path=[];c4=null;if(!Game.L&&Story.m===null){R.done=1;break}if(Story.li!==li&&!Game.L){li=Story.li;R.steps.push('#'+li)}continue}
   if(Story.m===null){R.done=1;break}
   R.t+=1/60;if(P.dead){R.deaths++;if(o.once){R.steps.push('died in '+(step()||{}).t);break}for(let j=0;j<90;j++)Game.tick(1/60);Story.retry();continue}
   if(P.hp<hp)R.dmg+=hp-P.hp;if(o.god)P.hp=100;hp=P.hp;const T=Game.talk,s=step();
   if(s&&s.t!==last){R.steps.push(Math.round(R.t)+'s '+s.t);last=s.t;path=[];pt=0;noP=0;rec=[];t0=R.t;c4=null}
   if(T){rel();if(i%25===0){if(T.pad){const g=s.d().match(/\d/g)||[];if(g.length<3)Story.hang();else for(const q of g)if(Game.talk&&Game.talk.pad)Game.talk.type(+q)}else{const op=Story.opts();op?Story.pickOpt(T.menu?(o.take?1:0):op.length-1):Story.next()}}Game.tick(1/60);continue}
   rel();const at=s&&s.at?s.at():[],A=at.filter(a=>a.n!=='Helicopter'&&a.n!=='Buggy'),rideW=at.find(a=>a.n==='Helicopter'||a.n==='Buggy');
   if(R.t-t0>(o.limit||110)){R.steps.push('STUCK '+(s&&s.t)+' at '+P.p.map(v=>v.toFixed(0))+' -> '+JSON.stringify(at.map(a=>[a.n,a.p.map(v=>+v.toFixed(0))])));R.stuck=1;break}
   if(P.veh){R.veh+=1/60;const v=P.veh,H=v.k==='heli',w=(A[0]||{p:[World.SPAN/2,10,World.SPAN/2]}),g=w.p,d=Math.hypot(g[0]-v.p[0],g[2]-v.p[2]),up=/Climb/.test(s?s.t:'');
    if(H){const land=/Find/.test(s.t);let q=g;if(/dish|gunship/i.test(s.t)){q=V.add(g,[0,-1.5,0]);const e=aim(q);mouse.held=e<.1;mouse.aim=e<.12&&v.lockT>.3;const want=Math.max(18,g[1]+5);keys.Space=v.p[1]<want;keys.KeyC=v.p[1]>want+8;keys.KeyW=d>45;keys.KeyS=d<25;keys.KeyD=i%600<300;keys.KeyA=!keys.KeyD}
     else if(land){const y=Math.atan2(-(g[0]-v.p[0]),-(g[2]-v.p[2]));P.yaw+=angDiff(y,P.yaw)*.1;P.pitch=-.2;const alt=v.p[1]-v.under();if(d>16){keys.KeyW=true;keys.Space=v.p[1]<20}else{keys.KeyW=false;const sp=Math.hypot(v.v[0],v.v[2]);if(sp<3)keys.KeyC=true;if(alt<1&&sp<3&&i%20===0)P.interact()}}
     else{keys.Space=true}
     if(v.boot<1)keys.Space=true}
    else{const y=Math.atan2(-(g[0]-v.p[0]),-(g[2]-v.p[2])),da=angDiff(y,v.yaw);P.yaw=y;P.pitch=-.15;nt=Math.max(0,nt-1);if(nt>0){keys.KeyS=true;keys.KeyA=true}else{keys.KeyW=Math.abs(da)<1.2||Math.hypot(v.v[0],v.v[2])<8;keys.KeyA=da>.1;keys.KeyD=da<-.1}const sp=Math.hypot(v.v[0],v.v[2]);if(i%90===0&&sp<1&&nt<=0)nt=70;if(d<14){keys.KeyW=false;keys.KeyS=sp>1.5;if(sp<5&&i%15===0)P.interact()}
     const f=Game.foes().find(e=>V.dist(e.p,v.p)<50&&World.los(P.eye(),e.J.ne));if(f){mouse.held=aim(f.J.ne)<.1;mouse.aim=v.lockT>.3}}
    if(v.dead)R.wreck++;Game.tick(1/60);}
   else{const f=Game.foes();let tg=null,bd=45;for(const e of f){const d=V.dist(e.p,P.p);if(d<bd&&!e.air&&World.los(P.eye(),e.J.ne)){bd=d;tg=e}}
    const heli=rideW&&rideW.n==='Helicopter';let goal=(heli||(rideW&&A[0]&&d2(A[0].p,P.p)>45)||!A.length)&&rideW?rideW:A.slice().sort((a,b)=>V.dist(a.p,P.p)-V.dist(b.p,P.p))[0];let mx=0,mz=0;
    const D=s&&s.d?s.d():'';
    // bells
    if(s&&/bells/.test(s.t)){const B=World.rigs.filter(r=>r.ring);if(/Watch/.test(D)&&!window.__w)rec=[];window.__w=/Watch/.test(D);B.forEach((b,j)=>{if(b.lit>.97&&!(lit[j]>.97)&&/Watch/.test(D)&&i-(window.__h||-99)>40)rec.push(j);lit[j]=b.lit});if(/Your turn/.test(D)&&rec.length&&i%40===0){const j=+D.match(/\d/)[0];if(j<rec.length){const b=B[rec[j]];b.shot();window.__h=i;if(j===rec.length-1)rec=[]}}}
    if(s&&/through the floor/.test(s.t)){ if(!c4&&P.ground&&i%30===0){P.pitch=-1.45;const n0=Game.charges.length;P.plant();c4={p:[...P.p],t:0}}if(c4){c4.t+=1/60;const dx=P.p[0]-c4.p[0],dz=P.p[2]-c4.p[2];if(c4.t<1.6){const a=c4.a===undefined?(c4.a=rnd(6.28)):c4.a;mx=Math.cos(a);mz=Math.sin(a)}else if(!c4.b){c4.b=1;P.detonate()}else if(c4.t>3){mx=c4.p[0]-P.p[0];mz=c4.p[2]-P.p[2];const l=Math.hypot(mx,mz)||1;mx/=l;mz/=l;if(c4.t>9){c4=null;P.c4=6}}}}
    else if(goal){const g=goal.p,dd=Math.hypot(g[0]-P.p[0],g[2]-P.p[2]),dy=g[1]-P.p[1];pt-=1/60;if(!path.length&&pt<0||pt<-4){pt=1.2;const r=World.flood(P.p,null,(i,c)=>{const h=Math.hypot(World.cx(i)-g[0],World.cz(i)-g[2]),y=World.cy(i);return h<1.7&&y-g[1]<1&&y-g[1]>-3.6?c+h*3:null},400);path=r?r.path.slice():[];if(!r&&dd>2.5)noP+=1;else noP=0;if(noP>6){R.tele++;R.teleAt.push(goal.n+' '+g.map(v=>v.toFixed(0))+' from '+P.p.map(v=>v.toFixed(0))+' '+World.cellAt(g[0],g[2]).type);const k2=World.nearestFree(g[0],g[2],g[1]-.5);P.p=[World.cx(k2),World.cy(k2)+.1,World.cz(k2)];noP=0}}
     if(path.length){const w=path[0],dx=w.x-P.p[0],dz=w.z-P.p[2],d=Math.hypot(dx,dz);if(d<.35)path.shift();else{mx=dx/d;mz=dz/d}if(w.vault)P.jumpBuf=.1}
     if(dd<2.6&&Math.abs(dy)<(heli?7:2.8)&&!tg){P.yaw+=angDiff(Math.atan2(-(g[0]-P.p[0]),-(g[2]-P.p[2])),P.yaw)*.3;P.pitch+=(Math.atan2(g[1]-P.p[1]-1.6,Math.max(dd,.3))-P.pitch)*.2;if(i%15===0){const r=P.rig();if(r||P.ride())P.interact()}if(dd>1.2){mx=(g[0]-P.p[0])/dd;mz=(g[2]-P.p[2])/dd}}
     if(goal.n==='Picture'&&World.los(P.eye(),V.add(g,V.norm(V.sub(P.eye(),g)),.2))&&dd<6){aim(g);tg=null}}
    const mv=Math.atan2(-mx,-mz);if(tg){const e=aim(tg.J.ne);mouse.held=mouse.fire=e<.07;mouse.aim=bd>9;if(i%200<90&&bd<30&&!/bells|Stay/.test(s?s.t:'')&&P.hp<60)mx=mz=0}else if(goal&&goal.n!=='Picture'||!goal||Math.hypot(mx,mz)>0&&!(goal.n==='Picture'&&d2(goal.p,P.p)<5)){if(mx||mz){P.yaw+=angDiff(mv,P.yaw)*.2;P.pitch*=.9}}
    if(i%30===0){const q=window.__q||[0,0];if((mx||mz)&&Math.hypot(P.p[0]-q[0],P.p[2]-q[1])<.12)window.__sd={t:28,k:(window.__sd&&window.__sd.k===1)?-1:1};window.__q=[P.p[0],P.p[2]]}let re=angDiff(mv,P.yaw),m=mx||mz;if(window.__sd&&window.__sd.t-->0&&m)re+=1.75*window.__sd.k;keys.KeyW=m&&Math.cos(re)>.38;keys.KeyS=m&&Math.cos(re)<-.38;keys.KeyA=m&&Math.sin(re)>.38;keys.KeyD=m&&Math.sin(re)<-.38;keys.ShiftLeft=!tg;
    if(i%40===0){if(P.gun.ammo<3)P.reload();if(P.hp<55&&P.kits&&P.kitT<=0)P.heal()}if(i%420===0&&tg&&P.nades&&bd>9)P.startThrow();if(i%420===30)P.endThrow();
    if(i%120===0){if(V.dist(P.p,lp)<.5&&(mx||mz)){stuck++;path=[];pt=0;P.jumpBuf=.2;if(stuck>4)P.boot()}else stuck=0;lp=[...P.p]}
    Game.tick(1/60)}
   if(!isFinite(P.p[0]+P.p[1]+P.p[2]+P.yaw+P.hp))R.nan++;
  }catch(e){if(R.err.length<4)R.err.push(e.stack.split('\n').slice(0,4).join(' | '));try{Game.real+=1/60}catch{}}
  const d=performance.now()-tt;tot+=d;if(d>R.worst&&!Game.L)R.worst=d}
 R.avg=+(tot/n).toFixed(2);R.worst=Math.round(R.worst);R.t=Math.round(R.t);R.dmg=Math.round(R.dmg);R.veh=Math.round(R.veh);R.kills=Game.kills;delete R.why;Game.mode='test';rel();return R};'ok'

// walk from where the player stands to a point, reporting the trail
window.walk=(g,secs=25)=>{const P=Player,r=World.flood(P.p,null,(i,c)=>{const h=Math.hypot(World.cx(i)-g[0],World.cz(i)-g[2]);return h<1&&Math.abs(World.cy(i)-g[1])<1?c+h:null},500);if(!r)return 'no path';const path=r.path.slice(),T=[path.map(w=>[w.x,+(w.y||0).toFixed(1),w.z].join('/')).join(' ')];Game.mode='play';for(let i=0;i<secs*60&&path.length;i++){P.hp=100;const w=path[0],dx=w.x-P.p[0],dz=w.z-P.p[2],d=Math.hypot(dx,dz);if(d<.35){path.shift();T.push(P.p.map(v=>+v.toFixed(1)).join('/'))}P.yaw=Math.atan2(-dx,-dz);keys.KeyW=true;Game.tick(1/60)}keys.KeyW=false;Game.mode='test';T.push('left '+path.length+' at '+P.p.map(v=>+v.toFixed(2)).join('/'));return T};'ok'

// can every tower in the level be climbed? tests nav and the actual walk
window.towers=()=>{Game.squads=[];return [...World.cells.values()].filter(c=>c.type==='tower').map(c=>{const i=c.spots.in[0].p,t=c.spots.top[0].p;Player.v=[0,0,0];Player.p=[i[0],World.terr(i[0],i[2])+.1,i[2]];const w=walk(t,40);return typeof w==='string'?w+' '+i+' > '+t:/left 0/.test(w[w.length-1])?'ok':[w[w.length-1],Player.yaw.toFixed(1),World.near(Player.p[0],Player.p[2],.6).filter(s=>!s.gone&&s.y1>Player.p[1]+.01&&s.y0<Player.p[1]+2.4&&s.x0<Player.p[0]+.6&&s.x1>Player.p[0]-.6&&s.z0<Player.p[2]+.6&&s.z1>Player.p[2]-.6).map(s=>[s.step?'step':s.deck?'deck':s.prop?s.prop.k:s.door?'door':Object.keys(s).slice(6).join(),...[s.x0,s.x1,s.y0,s.y1,s.z0,s.z1].map(v=>+v.toFixed(2))].join(' '))]})};
window.boot0=()=>{document.body.classList.add('playing');document.getElementById('menu').hidden=true};'ok'

window.blockers=(r=.6)=>World.near(Player.p[0],Player.p[2],r).filter(s=>!s.gone&&s.y1>Player.p[1]+.01&&s.y0<Player.p[1]+1.8&&s.x0<Player.p[0]+r&&s.x1>Player.p[0]-r&&s.z0<Player.p[2]+r&&s.z1>Player.p[2]-r).map(s=>[s.step?'step':s.deck?'deck':s.prop?s.prop.k:s.door?'door'+s.door.o:Object.keys(s).slice(6).join(),...[s.x0,s.x1,s.y0,s.y1,s.z0,s.z1].map(v=>+v.toFixed(2))].join(' '));
window.diag=(g)=>{const P=Player,s=Story.steps[Story.si];Game.squads=[];g=g||s.at().slice().sort((a,b)=>V.dist(a.p,P.p)-V.dist(b.p,P.p))[0].p;const r=World.flood(P.p,null,(i,c)=>{const h=Math.hypot(World.cx(i)-g[0],World.cz(i)-g[2]),y=World.cy(i);return h<1.7&&y-g[1]<1&&y-g[1]>-3.6?c+h*3:null},400);return {p:P.p,g,path:r&&r.path.slice(0,4).map(w=>[w.x,+w.y.toFixed(1),w.z,w.vault||''].join('/')),cost:r&&r.cost,b:blockers(),cell:World.cellAt(P.p[0],P.p[2]).type}};'ok'

window.many=(ks,o={})=>JSON.stringify(ks.map(k=>{const r=dream(k,{god:1,max:450,...o});return [k,r.t,r.done,r.steps,r.err,r.teleAt,r.dmg,r.deaths,r.worst,r.avg]}).concat([__err]))+(Story.m?JSON.stringify(diag()):'');'ok'
window.features=()=>{const P=Player,o={};const tick=(n,f)=>{Game.mode='play';for(let i=0;i<n;i++){P.hp=100;if(f)f(i);Game.tick(1/60)}Game.mode='test';for(const k in keys)keys[k]=false};
 // ladder: a lift of the body along the outside of a tower, then down again
 mission('oskar');Game.squads=[];const l=World.rigs.filter(r=>r.ladder&&r.y0<.5);o.ladder=l.slice(0,3).map(r=>{P.v=[0,0,0];const b=V.add([r.x,0,r.z],r.f,-.45);P.p=[b[0],World.floor(b[0],b[2])+.05,b[2]];P.yaw=Math.atan2(-r.f[0],-r.f[2]);P.pitch=.4;let top=0;tick(300,()=>{if(P.p[1]<r.y1-.01||top<2)keys.KeyW=top<40;if(P.p[1]>r.y1-.02)top++});const up=P.p.map(v=>+v.toFixed(2));P.yaw+=Math.PI;P.p=[r.x+r.f[0]*.5,r.y1,r.z+r.f[2]*.5];P.pitch=0;tick(240,()=>{keys.KeyW=P.p[1]>r.y1-.3;});return {y1:r.y1,up,down:+P.p[1].toFixed(2)}});
 // lift and hatch
 let t=0;do{mission('walkin');Story.guest().place='hotel';Story.begin('walkin');ld();}while(!World.rigs.some(r=>r.lift)&&++t<4);Game.squads=[];const f=World.rigs.find(r=>r.lift);if(f){P.p=[f.x,.06,f.z];tick(20);f.use();tick(240);o.lift=[+P.p[1].toFixed(2),f.h,f.lock||'',f.tip()];f.use();tick(240);o.liftDown=+P.p[1].toFixed(2)}else o.lift='none found';
 let h=null;for(t=0;t<6&&!h;t++){Story.begin('you');ld();h=World.rigs.find(r=>'open' in r&&r.o===0)}Game.squads=[];if(h){P.v=[0,0,0];P.p=[h.x,h.p[1]+.05,h.z];tick(20);const a=P.p[1];h.use();tick(30);P.pitch=-1;P.yaw=0;const ld2=World.rigs.filter(r=>r.ladder).find(r=>Math.hypot(r.x-h.x,r.z-h.z)<1);P.yaw=Math.atan2(-ld2.f[0],-ld2.f[2]);tick(120,()=>{keys.KeyW=true});o.hatch=[+a.toFixed(2),+P.p[1].toFixed(2),P.hp]}else o.hatch='none';
 // blasting a floor with one charge from above
 Story.begin('you');ld();Game.squads=[];const a0=Game.free(World.cell,200,1);P.p=[a0[0],a0[2]+.05,a0[1]];P.v=[0,0,0];P.pitch=-1.5;tick(20);P.draw=0;const c0=P.c4;P.plant();tick(30);const q=[...P.p];P.p=[q[0],q[1],q[2]];P.grace=9;P.detonate();tick(90);o.blast={c4:[c0,P.c4],from:+q[1].toFixed(2),to:+P.p[1].toFixed(2)};
 // walker
 mission('oskar');Game.squads=[];const s=Game.suits[0];o.suit=!!s;if(s){P.p=[s.p[0],s.p[1],s.p[2]+1.2];Suit.enter(P,s);tick(200);const m=P.mech;if(m){const ar=m.armor;P.useGear(3);tick(20);const on=m.field;Game.hurtPlayer(30,V.add(P.p,[0,1,-5]));tick(5);o.field={on,armor:[ar,m.armor],fe:+m.fe.toFixed(2)};P.useGear(3);tick(10);P.useGear(4);tick(60);o.cloak={on:m.cloak,cl:+P.cl.toFixed(2),ce:+m.ce.toFixed(2)};mouse.held=true;tick(20,()=>{mouse.held=true});o.cloakFire=+P.cl.toFixed(2);mouse.held=false;tick(120);o.cloakAfter=+P.cl.toFixed(2)}}
 return o};'ok'

window.lookAt=(c,d=3.5,h=2)=>{const P=Player;for(let i=0;i<60;i++){const a=i*2.4,e=[c[0]+Math.cos(a)*d,c[1]+h,c[2]+Math.sin(a)*d];if(World.los(e,[c[0],c[1]+1,c[2]])&&!World.walk[World.ci(e[0],e[2],c[1])]){P.p=[e[0],e[1]-1.6,e[2]];P.yaw=Math.atan2(-(c[0]-e[0]),-(c[2]-e[2]));P.pitch=-Math.atan2(h-.6,d);P.draw=0;P.v=[0,0,0];return i}}return -1};
window.peekTest=(crouch=true)=>{const R2={};let t=null;for(let i=0;i<8&&!t;i++){view('lobby',12,12,0);Game.squads=[];t=World.props.find(p=>p.act==='flip'&&p.cell===World.cell&&World.ways(p).length&&!World.ways(p)[0].wall)}
 const d=World.shoveDir(t,t.x,t.z-9);World.shove(t,d);for(let i=0;i<60;i++)World.update(1/60,1/60);const b=t.box,X=d[0]!==0,yaw=Math.atan2(-d[0],-d[1]);const P=Player;const cx=(b.x0+b.x1)/2,cz=(b.z0+b.z1)/2,half=(X?b.z1-b.z0:b.x1-b.x0)/2;
 World.loose.length=0;R2.h=b.y1-b.y0;R2.half=half;R2.at=[-1.2,-.85,-.5,0,.5,.85,1.2].map(u=>{const s=u*half;P.reset(cx-d[0]*.6+(X?0:s),cz-d[1]*.6+(X?s:0),yaw);P.draw=0;keys.KeyC=crouch;mouse.aim=false;Game.mode='play';for(let i=0;i<40;i++)Game.tick(1/60);mouse.aim=true;for(let i=0;i<40;i++)Game.tick(1/60);const e=P.eye(),f=dirOf(P.yaw);const free=!World.ray(e,f,2,{});const r=[u,'lean',+P.lean.toFixed(2),'peek',+P.peek.toFixed(2),'eye',+(e[1]).toFixed(2),free].join(' ');mouse.aim=false;keys.KeyC=false;return r});Game.mode='test';return R2};'ok'

// every staircase and ladder of an area type, in every rotation: is there a way from below to the floor above, and does a body make it?
window.climbs=(types,reps=6)=>{const R={};for(const t of types)for(let i=0;i<reps;i++){Game.mode='play';Story.hang();Game.story=1;const L=['tower','house','ruin','pad','camp','wreck','grove','maze'].includes(t)?{...country('garden',3,[],{start:t,hills:0}),}:{...floors([t],{n:2,start:t})};let cell;L.hold=0;L.title='';L.ready=()=>{Player.reset(5,5,0)};Story.m='test';Story.steps=[];Game.enter(L);ld();Game.squads=[];
 for(const c of [...World.cells.values()].filter(c=>c.type===t).slice(0,2)){const st=c.st.panels.filter(p=>p.step);for(const p of st){const n=p.nx*p.nz;let lo=null,hi=null;const cols={};for(let k=0;k<n;k++){let h=0;for(let b=0;b<p.ny;b++)if(p.hp[b*n+k]>0)h=b+1;const x=p.x0+(k%p.nx+.5)*p.sx,z=p.z0+(Math.floor(k/p.nx)+.5)*p.sz;(cols[h]=cols[h]||[]).push([x,z])}
  const av=a=>[a.reduce((s,q)=>s+q[0],0)/a.length,a.reduce((s,q)=>s+q[1],0)/a.length];const hs=Object.keys(cols).map(Number);lo=av(cols[Math.min(...hs)]);hi=av(cols[Math.max(...hs)]);const u=V.norm([hi[0]-lo[0],0,hi[1]-lo[1]]);const from=[lo[0]-u[0]*1,p.y0+.05,lo[1]-u[2]*1],to=[hi[0]+u[0]*1,p.y0+3.6,hi[1]+u[2]*1];Player.p=[...from];Player.v=[0,0,0];Player.hp=100;const key=t+' '+(p.y0>1?'up':'low');R[key]=R[key]||{ok:0,bad:[]};
  // free walk straight up, at three offsets across the width
  let ok=0;const side=[u[2],0,-u[0]];for(const o of [-.45,0,.45]){Player.p=[from[0]+side[0]*o,from[1],from[2]+side[2]*o];Player.v=[0,0,0];Player.yaw=Math.atan2(-u[0],-u[2]);for(let q=0;q<60*4;q++){Player.hp=100;keys.KeyW=true;Game.tick(1/60);if((Player.p[0]-to[0])*u[0]+(Player.p[2]-to[2])*u[2]>-.3)break}keys.KeyW=false;if(Player.p[1]>p.y0+3.4&&(Player.p[0]-hi[0])*u[0]+(Player.p[2]-hi[1])*u[2]>.2)ok++;}
  if(ok===3)R[key].ok++;else{R[key].bad.push([ok,...Player.p.map(v=>+v.toFixed(1)),blockers(.5).slice(0,3).join(' & ')].join(' '))}}}}Game.mode='test';return R};'ok'

// one soldier of a kind in an empty lobby, dist metres in front of you
window.duel=(kind,dist=3,blade)=>{view('lobby',12,12,0);Game.squads=[];World.loose.length=0;for(const p of World.props)p.act=0;const P=Player;const k=World.nearestFree(12+World.cell.x,18+World.cell.z);P.reset(World.cx(k),World.cz(k),0);P.draw=0;let best=null;for(let a=0;a<24;a++){const y=a*Math.PI/12,x=P.p[0]-Math.sin(y)*dist,z=P.p[2]-Math.cos(y)*dist;if(!World.walk[World.ci(x,z,0)]&&World.los(P.eye(),[x,1.2,z])){P.yaw=y;best=[x,z,0];break}}
 const s=new Squad([best],[kind]);Game.squads.push(s);Game._actors=null;const e=s.alive[0];e.yaw=e.aimYaw=P.yaw+Math.PI;if(blade)e.blade=blade;e.pose(0);Game.mode='play';return e};
window.ticks=(n,f)=>{for(let i=0;i<n;i++){Game.tick(1/60);if(f&&f(i))return i}return n};'ok'

window.shots=async(list,cols=3,w=400,h=253)=>{const cv=document.getElementById('c'),o=document.createElement('canvas');o.width=w*cols;o.height=h*Math.ceil(list.length/cols);const g=o.getContext('2d');for(let i=0;i<list.length;i++){list[i]();Game.draw(1/60);Game.draw(1/60);g.drawImage(cv,(i%cols)*w,Math.floor(i/cols)*h,w,h)}let im=document.getElementById('sheet');if(!im){im=document.createElement('img');im.id='sheet';im.style.cssText='position:fixed;inset:0;width:100%;height:100%;object-fit:contain;z-index:99;background:#000';document.body.append(im)}im.style.display='';im.src=o.toDataURL();await im.decode();return 'ok'};'ok'

window.door=(i,dist=4,side=0,pitch=0,open=1)=>{const E=Rifts.ends[i],r=E.r;if(open&&!r.want)Rifts.swing(r,1);r.k=open?1:r.k;World.update(.01,.01);const p=xfPt(E.M,[side,1.62,dist]);const t=V.sub(xfPt(E.M,[0,1.3,0]),p);eye(...p,Math.atan2(-t[0],-t[2]),pitch);Game.squads=[];Game._actors=null;World.follow(Player,0,true);Game.talk=null;$('fade').style.opacity=0;};
window.go=async()=>1;

// walk through door i, shoot back through it, get chased through it
window.riftTest=(i=0)=>{const R={};door(i,3,0);Game.mode='play';const z0=World.zone.id,P=Player;P.grace=99;keys.KeyW=true;let n=0,yaw0=P.yaw;while(World.zone.id===z0&&n++<200)Game.tick(1/60);keys.KeyW=false;R.walk=[z0,World.zone.id,n,P.p.map(v=>+v.toFixed(2)),World.cell.type];
 const E=Rifts.ends.find(e=>e===Rifts.ends[i]).f;P.v=[0,0,0];const p=xfPt(E.M,[0,0,4]);P.p=p;P.p[1]=World.floorAt(p[0],p[2],p[1]+1);const d=dirOf(E.yaw);P.yaw=Math.atan2(-d[0],-d[2]);P.pitch=0;P.rp=null;Game.tick(1/60);
 // a soldier in the other world, straight behind the door
 const q=xfPt(E.f.M,[0,0,4]);const S=new Squad([[q[0],q[2],.2]],['rifle']);Game.squads=[S];Game._actors=null;const e=S.alive[0];e.p=[q[0],World.floorAt(q[0],q[2],q[1]+1),q[2]];e.pose(0);const hp=e.hp;for(let k=0;k<6;k++){Game.fire('player',P.eye(),V.norm(V.sub(Rifts.map(E.f,e.J.ne),P.eye())),300,20,[0,0,0],0,1);Game.tick(1/60);for(let j=0;j<10;j++){Game.stepBullets(1/60)}}R.shot=[hp,+e.hp.toFixed(0),e.dead];
 // chase
 const S2=new Squad([[q[0],q[2],.2]],['smg']);Game.squads=[S2];Game._actors=null;S2.contact=true;S2.lk.p=[...P.p];S2.lk.t=S2.time;let t=0;const f=S2.alive[0];const zf=()=>World.zoneAt(f.p[0],f.p[2]).id;const a=zf();while(zf()===a&&t++<1500){S2.lk.t=S2.time;S2.lk.p=[...P.p];Game.tick(1/60);if(f.dead)break}R.chase=[a,zf(),t,f.role,f.act&&f.act.name,f.dead];
 // grenade
 const g0=[P.eye(),V.add(V.mul(dirOf(P.yaw,.12),13),[0,0,0])];Game.grenade(...g0);let c=0;while(Game.grenades.length&&c++<60)Game.tick(1/60);R.nade=Game.grenades[0]&&World.zoneAt(Game.grenades[0].p[0],Game.grenades[0].p[2]).id;Game.grenades=[];Game.mode='test';still();R.err=__err;return R};
window.ms=(n=40)=>{const g=$('c').getContext('webgl2'),px=new Uint8Array(4);const t=performance.now();for(let i=0;i<n;i++){Game.draw(1/60);}g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,px);return +((performance.now()-t)/n).toFixed(1)};

window.esim=(secs,o={})=>{const P=Player;Game.mode='play';const L=[];let u='';for(const k in o.keys||{})keys[k]=o.keys[k];for(let i=0;i<secs*60;i++){P.hp=100;if(o.f)o.f(i);Game.tick(1/60);const n=P.B?Stick.up(P).join():'';if(n!==u){u=n;L.push([+(i/60).toFixed(2),n,P.p.map(v=>+v.toFixed(1)).join(' ')])}}for(const k in keys)keys[k]=false;Game.mode='test';return L};
window.show=(n=8)=>{Game.mode='play';for(let i=0;i<n;i++)Game.tick(1/60);Game.draw(1/60);Game.mode='test'};
window.wander=(secs=150,jump=.3)=>{const P=Player,R={falls:0,ups:{},air:0,stuck:0,inside:0,maxAir:0},nt=Game.note;let air=0,lp=[...P.p];Game.note=t=>{if(/fell/.test(t))R.falls++};const sq=Game.squads;Game.squads=[];esim(secs,{f:i=>{if(i%50===0){P.yaw+=(Math.random()-.5)*2.5;keys.Space=Math.random()<jump;keys.ShiftLeft=Math.random()<.5}keys.KeyW=true;if(i%300===0){if(V.dist(lp,P.p)<1)R.stuck++;lp=[...P.p]}const u=Stick.up(P);R.ups[u]=(R.ups[u]||0)+1;if(!P.ground){air++;R.maxAir=Math.max(R.maxAir,air)}else air=0;R.air+=P.ground?0:1;if(Stick.hit(Stick.box(V.add(P.p,u,.03),u,P.r*.8,1),World.near(P.p[0],P.p[2],3)))R.inside++}});Game.squads=sq;Game._actors=null;Game.note=nt;return R};
// look at a body that stands on any surface, from d metres in front of it
window.eyeOn=(e,d=3,side=.6,h=1.5)=>{const P=Player;P.B=[...e.B];P.q=P.off=null;P.lift=P.dip=0;P.draw=0;const f=dirOf(e.yaw||0),s=[Math.cos(e.yaw||0),0,-Math.sin(e.yaw||0)],l=[f[0]*d+s[0]*side,h-1.62,f[2]*d+s[2]*side];P.p=V.add(e.p,Stick.w(e.B,l));P.v=[0,0,0];P.ground=1;P.yaw=Math.atan2(l[0],l[2]);P.pitch=-.15;Game.mode='test'};'ok'

// plays the space battle: from outside, or through the hangar
window.battle=(secs=240,o={})=>{const P=Player,R={t:0,steps:[],wrecks:0,dmg:0,shots:0,err:[]};const hu=Fighter.prototype.hurt,wr=Fighter.prototype.wreck;Fighter.prototype.hurt=function(n){R.dmg+=n;if(!o.god)hu.call(this,n)};Fighter.prototype.wreck=function(){R.wrecks++;wr.call(this)};
 Game.mode='play';let last='',off=0,away=null;try{for(let i=0;i<secs*60;i++){const s=Story.steps[Story.si];if(!s||Story.over||Game.L&&i>5){R.over=1;break}if(s.t!==last){last=s.t;R.steps.push([s.t,+(i/60).toFixed(0)])}R.t=i/60;
  for(const k in keys)keys[k]=false;mouse.held=mouse.aim=false;if(Game.talk){Story.pickOpt(0);Game.tick(1/60);continue}
  if(P.veh){const v=P.veh,near=k=>Space.parts.filter(p=>p.kind===k&&!p.dead),L=[...near('dome'),...near('engine'),...near('bridge'),...near('turret')];let t=s.t.includes('toy')||s.t.includes('home')?s.at()[0].p:L[0]?L[0].p:Space.M;if(s.t.includes('toy'))t=Story.relic.p;if(o.inside&&s.t.includes('Destroy')){const g=V.add(Space.M,[0,-2,14]);t=Math.abs(v.p[0]-g[0])<8&&Math.abs(v.p[1]-g[1])<4?g:V.add(g,[0,0,45])}const l=V.dist(t,v.p);const go=!s.t.includes('Destroy')||o.inside;if(!go){if(l<32&&off<=0){off=2.6;away=V.add(v.p,V.mul([v.p[0]-Space.M[0]+(Math.random()-.5)*60,50,v.p[2]-Space.M[2]+(Math.random()-.5)*60],1.5))}off-=1/60;if(off>0)t=away}
   const cm=v.camera(P).m,d=V.norm(V.sub(t,go||off>0?v.p:[cm[9],cm[10],cm[11]]));P.yaw+=angDiff(Math.atan2(-d[0],-d[2]),P.yaw)*.15;P.pitch+=(Math.asin(clamp(d[1],-1,1))-P.pitch)*.15;keys.KeyW=off>0||l>90;const a=V.dot(d,dirOf(P.yaw,P.pitch));mouse.held=!go&&off<=0&&a>.997&&l<150;mouse.aim=mouse.held&&v.lockT>.3}
  else if(o.foot&&Space.inside()){o.foot(P,s,i)}
  else{const f=Game.vehicles.find(v=>v.k==='fighter');if(f&&!Space.gate&&!P.dead){P.p=V.add(f.p,[2.6,.05,0]);f.enter(P)}}
  if(P.dead){R.dead=s.t;break}Game.cam=P.camera();P.draw=0;Game.tick(1/60);if(P.p.some(v=>!isFinite(v))){R.err.push('nan '+i);break}}}catch(e){R.err.push(e.stack.split('\n').slice(0,4).join(' | '))}
 Fighter.prototype.hurt=hu;Fighter.prototype.wreck=wr;for(const k in keys)keys[k]=false;mouse.held=mouse.aim=false;Game.mode='test';R.hp=Space.hp|0;R.parts=Space.parts.filter(p=>!p.dead).map(p=>p.kind+':'+(p.hp|0));R.p=P.p.map(v=>v|0);return R};'ok'

// a pretend controller: padOn(); then pad({b:[7],l:[0,-1],r:[.2,0]},frames)
window.padOn=()=>{window.__pad={connected:true,timestamp:1,buttons:Array.from({length:17},()=>({pressed:false,value:0})),axes:[0,0,0,0]};navigator.getGamepads=()=>[__pad];};
window.pad=(o={},n=1,tick=1)=>{const b=o.b||[];__pad.buttons.forEach((q,i)=>{q.pressed=b.includes(i);q.value=q.pressed?1:0});const l=o.l||[0,0],r=o.r||[0,0];__pad.axes=[l[0],l[1],r[0],r[1]];__pad.timestamp++;for(let i=0;i<n;i++){Pad.poll(1/60);if(tick&&Game.mode==='play'){Game.cam=Player.camera();Game.tick(1/60)}}};
window.tap=b=>{pad({b:[b]},4);pad({},4)};'ok'
