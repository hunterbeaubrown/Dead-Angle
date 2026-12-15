// duelTest(): two copies of the game in iframes of this page, linked as two computers would be; one shoots the other until a kill and a respawn
window.duelTest=async()=>{
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const mk=()=>new Promise(r=>{const f=document.createElement('iframe');f.style.cssText='width:480px;height:270px';f.src='/?'+Math.random();f.onload=()=>r(f.contentWindow);document.body.appendChild(f)});
const wa=await mk(),wb=await mk();await sleep(2500);const R={};const G=w=>({Net:w.eval('Net'),Duel:w.eval('Duel'),Game:w.eval('Game'),World:w.eval('World'),V:w.eval('V'),P:()=>w.eval('Player'),err:()=>(w.__err||[]).slice(0,4)});const A=G(wa),B=G(wb);
const offer=await A.Net.host();R.len=offer.length;const ans=await B.Net.join(offer);R.alen=ans.length;await A.Net.finish(ans);
for(let i=0;i<100&&!(A.Duel.on&&B.Duel.on);i++)await sleep(100);R.on=[A.Duel.on,B.Duel.on,A.Net.host_,B.Net.host_];if(!A.Duel.on||!B.Duel.on){R.errA=A.err();R.errB=B.err();return R}
const h=W=>{let s=0;for(const q of W.World.solids.slice(0,3000))s=(s*31+Math.round((q.x0+q.z1*3+q.y1*7)*10))%1e9;return [W.World.solids.length,W.World.cells.size,s]};R.same=[h(A),h(B)];
const T=async n=>{for(let i=0;i<n;i++){A.Game.tick(1/60);B.Game.tick(1/60);if(i%3==0)await sleep(1)}};
await T(30);const PA=A.P(),PB=B.P();R.spawn=[PA.p.map(Math.round),PB.p.map(Math.round)];
let put=null;for(let a=0;a<12&&!put;a++){for(const r of [5,7,4]){const x=PA.p[0]+Math.cos(a)*r,z=PA.p[2]+Math.sin(a)*r,k=A.World.ci(x,z,PA.p[1]+.2);if(!A.World.walk[k]&&Math.abs(A.World.cy(k)-PA.p[1])<.3&&A.World.los([PA.p[0],PA.p[1]+1.5,PA.p[2]],[x,PA.p[1]+1.5,z])){put=[x,PA.p[1],z];break}}}R.put=put;if(!put)return R;
PB.p=[...put];PB.v=[0,0,0];await T(40);const rv=A.Duel.rival;R.rival=rv?[rv.p.map(v=>+v.toFixed(1)),PB.p.map(v=>+v.toFixed(1))]:'none';R.brival=!!B.Duel.rival;R.net=[!!A.Duel.net,!!B.Duel.net,A.Net.s&&A.Net.s.readyState,B.Net.s&&B.Net.s.readyState];if(!A.Duel.rival){R.errA=A.err();R.errB=B.err();return R}
PB.grace=0;for(let s=0;s<6&&!PB.dead;s++){const o=PA.eye(),t=A.Duel.rival.J.ne,d=A.V.norm(A.V.sub(t,o));A.Game.fire('player',o,d,300,40,null,0,1.2);await T(12);R['hp'+s]=PB.hp}
await T(30);R.score=[A.Duel.me,A.Duel.them,B.Duel.me,B.Duel.them,PB.dead,!!(A.Duel.rival&&A.Duel.rival.dead)];await T(220);R.back=[PB.dead,PB.hp,!!(A.Duel.rival&&!A.Duel.rival.dead)];
R.errA=A.err();R.errB=B.err();return R
};
