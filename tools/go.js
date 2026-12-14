// in a fresh page: (0,eval)(await (await fetch('/tools/go.js?'+Math.random())).text()); await go0();
window.go0=async()=>{for(const f of ['test','stage'])(0,eval)(await (await fetch('/tools/'+f+'.js?'+Math.random())).text());boot0();for(const i of ['fade','hud'])document.getElementById(i).style.visibility='hidden'};
