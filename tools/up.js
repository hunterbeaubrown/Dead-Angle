/* up.js: everything the tests need, in one go. (0,eval)(await (await fetch('/tools/up.js')).text()); await setUp() */
window.setUp=async()=>{for(const f of ['go','test','stage','perf','look']){const t=await (await fetch('/tools/'+f+'.js?'+Math.random())).text();(0,eval)(t)}boot0();for(const i of ['fade','hud'])document.getElementById(i).style.visibility='hidden';Perks.mute=1;return 'ready'};
