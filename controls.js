'use strict';
const pad=$('#pad'), root=$('#game'), buttons=$$('.skill');
const hud={hp:$('.hp div'),hpValue:$('.hp span'),mp:$('.mp div'),mpValue:$('.mp span'),
  objective:$('#objective'),money:$('#money'),lord:$('#bossBar'),bossLife:$('#bossBar i'),
  auto:$('#auto'),autoText:$('#auto span'),codex:$('.shortcut[data-act=codex]')};
const knob=pad.querySelector('b'), bearing=pad.querySelector('.bearing');
const stick={x:0,y:0,targetX:0,targetY:0,originX:0,originY:0,radius:0,
  homeX:0,homeY:0,floating:false,tapTarget:null};
let padPointer=null,attackPointer=null,toastTimeout=0;
function notice(message){
  const el=$('#notice');
  el.textContent=message;el.style.opacity=1;
  clearTimeout(toastTimeout);
  toastTimeout=setTimeout(()=>el.style.opacity=0,1900);
}
function tileStyle(n){
  if(n>=30){
    const {sheet,x,y,w,h}=atlasFrame(n);
    return `background-image:var(--${sheet});background-size:${100/w}% ${100/h}%;background-position:${100*x/(1-w)}% ${100*y/(1-h)}%`;
  }
  if(n<16) return `background-position:${n%4*100/3}% ${Math.floor(n/4)*100/3}%`;
  const row=Math.floor((n-16)/3),h=[400,398,456][row],y=[0,400,798][row];
  return `background-size:300% ${125400/h}%;background-position:${(n-16)%3*50}% ${y*100/(1254-h)}%`;
}
function skillIcon(i){return profile.heroId==='mage'?41+i:i===4?5:profile.heroId==='gunner'?31+i:i;}
function updateHud(){
  const b=game,p=b.player;
  if(b.shownHero!==profile.heroId){
    b.shownHero=profile.heroId;
    const hero=heroes[profile.heroId];
    $('.identity strong').textContent=profile.heroName;
    $('.identity i').textContent=hero.job;
    const portrait=$('#portrait i');
    portrait.classList.toggle('vanguard',profile.heroId==='blade');
    portrait.style.cssText=profile.heroId==='blade'?'':tileStyle(hero.portrait);
    buttons.forEach((btn,i)=>{
      btn.querySelector('i').style.cssText=tileStyle(skillIcon(i));
      btn.title=skillName(i);
    });
  }
  if(b.shownHp!==p.hp || b.shownMax!==b.stat.hp){
    hud.hp.style.transform='scaleX('+p.hp/b.stat.hp+')';
    hud.hpValue.textContent=number(p.hp)+' / '+number(b.stat.hp);
    b.shownHp=p.hp;b.shownMax=b.stat.hp;
  }
  if(b.shownMP!==Math.floor(p.mp)){
    b.shownMP=Math.floor(p.mp);
    hud.mp.style.transform='scaleX('+p.mp/100+')';
    hud.mpValue.textContent=b.shownMP+' / 100';
  }
  if(b.shownGold!==profile.gold){
    b.shownGold=profile.gold;hud.money.textContent=number(profile.gold);
  }
  const kills=b.enemies.filter(e=>e.type!==3 && e.hp===0).length;
  const objective=b.cleared?(b.cleared===1?'挑战成功':'挑战失败'):
    b.stage==='guard'?`清剿魔物 <b>${kills} / 3</b>`:b.stage==='core'?'击碎深渊魔晶':'击败深渊领主';
  const title=`第 ${profile.runs+(b.cleared===1?0:1)} 轮　·　${objective}`;
  if(hud.objective.innerHTML!==title) hud.objective.innerHTML=title;
  hud.lord.style.display=b.stage==='boss' && !b.cleared?'block':'none';
  if(b.mode===3 && b.stage==='boss' && b.shownGuard!==b.stat.throneGuard){
    b.shownGuard=b.stat.throneGuard;
    $('#bossBar span').textContent=bossProfiles[3].name+' · '+(b.stat.throneGuard?'护盾减伤 '+b.stat.throneGuard+'%':'护盾已破');
  }
  if(b.stage==='boss'){const lord=b.enemies[b.enemies.length-1];hud.bossLife.style.width=lord.hp/lord.max*100+'%';}
  if(b.shownAuto!==auto){
    hud.auto.classList.toggle('on',auto);
    hud.autoText.textContent=auto?'停止自动':'自动战斗';
    b.shownAuto=auto;
  }
  if(b.shownStats!==b.stat){
    hud.codex.classList.toggle('dot',sets.some((_,g)=>improvesSet(g,b.stat.score)));
    b.shownStats=b.stat;
  }
  buttons.forEach((el,i)=>{
    const cd=p.cd[i],span=el.querySelector('span');
    const cooling=cd>0;
    const display=cooling?(cd>=1?String(Math.ceil(cd)):cd.toFixed(1)):'';
    if(span.textContent!==display) span.textContent=display;
    span.style.background=cooling?`conic-gradient(#0b0925cd ${cd/skills[i][2]*360}deg,transparent 0deg)`:
       p.mp<skills[i][1]?'#100c2399':'none';
    el.classList.toggle('acting',p.attack?.k===i);
  });
}
function resize(){
  const iw=window.innerWidth,ih=window.innerHeight,ow=W,oh=H;
  portrait=ih>iw;
  const w=portrait?ih:iw,h=portrait?iw:ih;
  W=Math.round(clamp(810*w/h,1440,1930));
  H=Math.round(clamp(1440*h/w,810,1100));
  scale=Math.min(w/W,h/H);
  root.style.cssText=`width:${W}px;height:${H}px;transform:translate(-50%,-50%) rotate(${portrait?90:0}deg) scale(${scale});visibility:visible`;
  const density=clamp(scale*devicePixelRatio,1,1.65);
  canvas.width=Math.round(W*density);canvas.height=Math.round(H*density);
  ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
  ctx.imageSmoothingQuality='high';
  if(game){
    for(const p of [game.player,game.core,...game.enemies,...game.fx]){
      p.x*=W/ow;p.y*=H/oh;
      if(p.tx!=null && p.ty!=null){p.tx*=W/ow;p.ty*=H/oh;}
      if(p.attack){
        for(const key of ['x','sx','tx']) if(key in p.attack) p.attack[key]*=W/ow;
        for(const key of ['y','sy','ty']) if(key in p.attack) p.attack[key]*=H/oh;
      }
    }
    clearInput();
    draw();
  }
}
function pos(e){
  const dx=e.clientX-innerWidth/2,dy=e.clientY-innerHeight/2;
  return {x:W/2+(portrait?dy:dx)/scale,y:H/2+(portrait?-dx:dy)/scale};
}
function resetPad(immediate=false){
  const id=padPointer;
  padPointer=null;
  if(id!==null && pad.hasPointerCapture(id)) pad.releasePointerCapture(id);
  input.stick[0]=input.stick[1]=stick.targetX=stick.targetY=0;
  pad.classList.remove('held','engaged');
  pad.style.transform='';
  stick.tapTarget=null;
  if(immediate || stick.floating){
    stick.x=stick.y=0;
    knob.style.transform='';
  }
  stick.floating=false;
}
function clearInput(){
  input.keys.clear();
  input.hold=false;input.queue=null;input.focus=null;
  attackPointer=null;resetPad(true);
  if(game) stopRun(game.player);
}
// Sample the finger directly. The short easing on the knob never delays game input.
function animatePad(dt){
  if(stick.x===stick.targetX && stick.y===stick.targetY) return;
  const weight=1-Math.exp(-dt/(padPointer===null ? .026 : .011));
  stick.x+=(stick.targetX-stick.x)*weight;
  stick.y+=(stick.targetY-stick.y)*weight;
  if(Math.hypot(stick.x-stick.targetX,stick.y-stick.targetY)<.2){
    stick.x=stick.targetX;stick.y=stick.targetY;
  }
  knob.style.transform=`translate3d(${stick.x}px,${stick.y}px,0)`;
  if(stick.x || stick.y) bearing.style.transform=`rotate(${Math.atan2(stick.y,stick.x)}rad)`;
}
// 在游戏坐标系里移动底盘，横屏和竖屏旋转后使用同一套触控逻辑。
function movePad(x,y){
  stick.originX=x;stick.originY=y;
  pad.style.transform=`translate3d(${x-stick.homeX}px,${y-stick.homeY}px,0)`;
}
function steer(pt){
  let x=pt.x-stick.originX,y=pt.y-stick.originY;
  const d=Math.hypot(x,y),radius=stick.radius;
  // 小幅转向固定圆心。满推后只跟随超出的距离，手指回拉即可转向。
  const reach=radius*.7;
  if(stick.floating && d>reach) movePad(pt.x-x*reach/d,pt.y-y*reach/d);
  const thumb=Math.min(.83,radius*.58/(d||1));
  stick.targetX=x*thumb;stick.targetY=y*thumb;
  // Radial dead zone, then a gentle ramp. A full push always reaches full speed.
  const t=clamp((d/radius-.083)/.61,0,1);
  const strength=t*(.65+.35*t);
  if(strength && !input.stick[0] && !input.stick[1]){
    stick.tapTarget=null;
    manualMove();
  }
  pad.classList.toggle('engaged',strength>0);
  // Let small thumb errors near a cardinal direction fade out continuously.
  x*=clamp((Math.abs(x)/(d||1)-.065)/.17,0,1);
  y*=clamp((Math.abs(y)/(d||1)-.065)/.17,0,1);
  const norm=strength/(Math.hypot(x,y)||1);
  input.stick[0]=x*norm;input.stick[1]=y*norm;
}
function manualMove(){
  auto=false;
  input.focus=input.queue=null;
  begin();
}
function useSkill(i){
  if(!ready || modal || game.cleared) return;
  stick.tapTarget=null;
  begin();
  input.queue=i;
}
function toggleAuto(){
  auto=!auto;clearInput();
  if(auto){
    if(game.cleared) newBattle();
    else begin();
  }
  updateHud();
}
function gesture(){if(modal!=='cloud') sfx.unlock();}
document.addEventListener('pointerdown',gesture,{capture:true});
document.addEventListener('keydown',gesture,{capture:true});
buttons.forEach((btn,i)=>{
  btn.addEventListener('pointerdown',e=>{
    if(!ready || e.button!==0 || modal || game.cleared) return;
    e.preventDefault();
    if(i===0){attackPointer=e.pointerId;input.hold=true;}
    useSkill(i);
  });
  btn.addEventListener('click',e=>{if(e.detail===0) useSkill(i);});
});
function startPad(e,pt,target=null){
  if(!ready || modal || game.cleared || padPointer!==null || e.button!==0) return;
  e.preventDefault();
  padPointer=e.pointerId;
  pad.setPointerCapture(padPointer);
  pad.classList.add('held');
  stick.radius=pad.offsetWidth/2;
  stick.homeX=pad.offsetLeft+stick.radius;
  stick.homeY=pad.offsetTop+pad.offsetHeight/2;
  stick.floating=e.pointerType==='touch' || e.pointerType==='pen';
  stick.tapTarget=target;
  if(stick.floating) movePad(pt.x,pt.y);
  else movePad(stick.homeX,stick.homeY);
  steer(pt);
}
pad.addEventListener('pointerdown',e=>startPad(e,pos(e)));
document.addEventListener('pointermove',e=>{if(e.pointerId===padPointer) steer(pos(e));});
for(const type of ['pointerup','pointercancel','lostpointercapture']) document.addEventListener(type,e=>{
  if(e.pointerId===padPointer){
    const target=stick.tapTarget;
    resetPad();
    if(type==='pointerup' && target && !modal && !game.cleared && liveTargets().includes(target)){
      manualMove();input.focus=target;useSkill(0);
    }
  }
  if(e.pointerId===attackPointer){input.hold=false;attackPointer=null;}
});
canvas.addEventListener('pointerdown',e=>{
  if(!ready || game.cleared || modal || e.button!==0) return;
  const pt=pos(e),{x,y}=pt;
  const target=liveTargets().find(s=>targetContains(s,x,y));
  // 左半屏轻触怪物仍可追击，真正拖动后只操纵摇杆。
  if((e.pointerType==='touch' || e.pointerType==='pen') && x<=W/2) return startPad(e,pt,target);
  if(!target) return;
  manualMove();
  input.focus=target;useSkill(0);
});
const moves=['KeyA','KeyS','KeyD','KeyW','ArrowLeft','ArrowRight','ArrowDown','ArrowUp'];
window.addEventListener('keydown',e=>{
  if(!ready || e.ctrlKey || e.metaKey || e.altKey) return;
  const key=e.code;
  if(key==='Escape'){ if(!e.repeat) modal?closePanel():openPanel('pause');return; }
  if(modal==='cloud' || modal==='create' || inLobby) return;
  if(key==='KeyB' || key==='KeyC'){
    if(e.repeat) return;
    return modal==='codex'?closePanel():openPanel('codex');
  }
  if(modal) return;
  if(['Space','Tab','Enter',...moves].includes(key)) e.preventDefault();
  if(e.repeat) return;
  if(key==='KeyT' || key==='Tab'){toggleAuto();return;}
  if(game.cleared){
    if(['Enter','KeyR','Space'].includes(key)) newBattle();
    return;
  }
  if(moves.includes(key)) manualMove();
  input.keys.add(key);
  const k=['KeyJ','KeyK','KeyL','KeyI','Space'].indexOf(key);
  if(k>=0) useSkill(k);
});
window.addEventListener('keyup',e=>input.keys.delete(e.code));
window.addEventListener('blur',clearInput);
document.addEventListener('visibilitychange',()=>{ clearInput();sfx.pause(document.hidden); });
window.addEventListener('resize',resize);
root.addEventListener('contextmenu',e=>{if(!e.target.matches('input')) e.preventDefault();});
root.addEventListener('click',e=>{
  const btn=e.target.closest('[data-act]');
  if(btn && ready){btn.blur();sfx.play('click');dispatchAction(btn.dataset.act,btn);}
  else if(e.target===$('#modal')) closePanel();
});
let last=0,lastLobbyFrame=0;
function loop(now){
  const dt=Math.min(.05,(now-last)/1000);
  last=now;
  animatePad(dt);
  if(!modal && !document.hidden){
    tick(dt);
    draw();
  }else if(!document.hidden && (modal==='heroes' || modal==='create') && now-lastLobbyFrame>=1000/24){
    paintHeroCards(now/1000);
    lastLobbyFrame=now;
  }
  requestAnimationFrame(loop);
}
resize();
sfx.set(profile.sound,profile.music);
$$('[data-tile]').forEach(el=>{
  const n=+el.dataset.tile;
  el.classList.toggle('gear',n>=16);el.style.cssText=tileStyle(n);
});
let starting=false;
async function startGame(){
  if(starting || ready) return;
  starting=true;
  try{
    if(!await prepareArt()) return;
  }finally{ starting=false; }
  newBattle();
  draw();
  ready=true;$('#loading').hidden=true;
  openPanel('start');
  requestAnimationFrame(loop);
  if(!writable) notice('浏览器未开启本地存储，当前进度仅本次有效');
  cloud.start();
  preloadExtras();
  cacheGameFiles();
}
$('#retry').addEventListener('click',startGame);
startGame();
