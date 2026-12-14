// in a fresh page: (0,eval)(await (await fetch('/tools/go.js?'+Math.random())).text()); await go0();
window.go0=async()=>{for(const f of ['test','stage'])(0,eval)(await (await fetch('/tools/'+f+'.js?'+Math.random())).text());boot0();for(const i of ['fade','hud'])document.getElementById(i).style.visibility='hidden'};
// go0 and then a set of bot runs: go2([['mail','crew']], {foot:1})
window.go2=async(list,o={})=>{await go0();Perks.mute=1;window.st=()=>[JSON.stringify(__log),Math.round(War.t),MISSIONS[Story.mi].id,Story.si,(Story.steps[Story.si]||{}).t,Story.steps[Story.si]&&Story.steps[Story.si].d&&Story.steps[Story.si].d(),Player.p.map(Math.round),Game.mode,__err];runs(list,{max:1500,limit:300,foot:1,...o})};
