'use strict';
const TAU=Math.PI*2;
const skills=[
  // name, MP, cooldown, reach, duration, strike times, damage
  ['烈刃连斩',0,0,179,.34,[.128],1],
  ['霜影突袭',15,3.4,476,.47,[.16,.29],1.55],
  ['绯红风暴',24,5.8,270,.82,[.13,.26,.39,.52,.65],.99],
  ['天陨裁决',42,12,1400,1.12,[.48,.59,.69],3.1],
  ['瞬步',0,1.85,0,.29,[],0]
];
// 远程职业共用技能消耗、冷却和施放时长，伤害在弹道到达时结算。
const gunActions=[
  ['速射',[.055],'#ffd474'],
  ['贯穿弹',[.08,.23],'#71efff'],
  ['双枪乱射',[.07,.2,.33,.46,.59],'#ff8954'],
  ['天火轰炸',[.22,.39,.56],'#ffb443']
];
const magicActions=[
  ['魔力弹',[.08],'#dcb1ff','orb'],
  ['冰晶枪',[.09,.225],'#85f3ff','ice'],
  ['星环阵',[.06,.19,.32,.45,.58],'#ffaceb','star'],
  ['月陨',[.2,.37,.54],'#c6aaff','moon'],
  ['瞬移']
];
function rangedActions(){
  return profile.heroId==='gunner'?gunActions:profile.heroId==='mage'?magicActions:null;
}
function skillName(i){
  return rangedActions()?.[i]?.[0]??skills[i][0];
}
const hitHeights=[154,70,165,141];
const foeHeights=[295,122,100,278];
// 月蚀圣庭击破魔晶即可通关，其余深渊各有一位领主。
const bossProfiles=[
  null,
  {name:routes[1][2],hp:135000,damage:4800,speed:206,recovery:1.27,strikeDelay:.77,heavyDelay:1.07,heavyEvery:3},
  {name:routes[2][2],hp:345000,damage:6600,speed:236,recovery:.94,strikeDelay:.67,heavyDelay:.94,heavyEvery:2},
  {name:routes[3][2],hp:525000,damage:9400,speed:255,recovery:.87,strikeDelay:.62,heavyDelay:.86,heavyEvery:2}
];
const input={keys:new Set(),stick:[0,0],hold:false,queue:null,focus:null};
let W=1440,H=810,scale=1,portrait=false,time=0,game,modal='',auto=false,ready=false;
const courtY = () => H*.735;
function enemy(type,x,y,hp){
  return {type,x,y,hp,max:hp,face:-1,phase:Math.random()*TAU,attack:null,flash:0,
    cd:.5+Math.random()*.75,stun:0,push:0,death:0,age:0,turn:0};
}
function playableMode(mode){
  return profile.shards<routes[mode][3]?0:mode;
}
function newBattle(mode=profile.mode){
  const cost=routes[mode][3];
  const actual=playableMode(mode),resupply=mode!==actual;
  mode=actual;
  loadScene(mode);
  const y=courtY(),stat=buildStats(),hard=[1,1.38,1.7,2.2][mode];
  // 固定远程职业初始射距，避免宽屏玩家白赚领主赶路的输出时间。
  const coreX=W*.635,startX=rangedActions()?coreX-550:W*.265;
  const player={x:startX,y,face:1,hp:stat.hp,mp:100,cd:[0,0,0,0,0],attack:null,stride:0,vx:0,vy:0,pace:0,
    chain:0,run:false,stun:0,inv:0,last:-2,frame:0,lift:0};
  const core=enemy(0,coreX,y-6,Math.round(18700*hard));
  const enemies=[enemy(1,W*.461,y+15,Math.round(14400*hard)),
    enemy(2,W*.479,y-46,Math.round(11700*hard)),enemy(1,W*.779,y-39,Math.round(14800*hard))];
  game={mode,player,stat,core,enemies,
    stage:'guard',active:false,event:'',elapsed:0,combo:0,streak:0,maxCombo:0,fx:[],shots:[],
    shake:0,freeze:0,white:0,red:0,transition:0,cleared:0,quality:-1,drops:[],repeatTime:4,grace:0};
  $('#result').hidden=true;
  $('#game').classList.remove('finished');
  $('#stageName').textContent=routes[mode][0];
  if(resupply) notice('魔晶不足，先刷圣庭补充至 '+cost+' 枚');
  clearInput();
  updateHud();
  if(auto) begin();
}
function begin(){
  const b=game;
  if(b.active || b.cleared) return;
  b.active=true;
  b.talents=profile.talents.slice();
  b.rateLevels=profile.rateLevels.slice();
  const r=Math.random();
  b.event=r<.13+.05*profile.talents[1]?'宝藏降临':r<.23+.05*profile.talents[1]?'魔晶涌动':'';
  if(b.event) notice(b.event+(b.event==='宝藏降临'?'  ·  基础金币翻倍':'  ·  结算额外获得 2 枚魔晶'));
}
function emit(type,x,y,dur,data={}){
  game.fx.push({type,x,y,t:0,dur,...data});
}
function sparks(x,y,color,count=16,speed=460){
  for(let i=0;i<count;i++){
    const a=Math.random()*TAU,v=(.24+Math.random())*speed;
    emit('spark',x,y,.24+Math.random()*.37,{vx:Math.cos(a)*v,vy:Math.sin(a)*v-95,color,r:1+Math.random()*3});
  }
}
function impact(strength=5,pause=.032){
  game.shake=Math.max(game.shake,strength);
  game.freeze=Math.max(game.freeze,pause);
}
function setStage(s){
  const b=game;
  b.stage=s;
  b.grace=.45;
  if(b.player.attack) b.player.attack.interrupted=true;
  input.focus=null;
  if(s==='core'){
    prepareRewards(b);
    sfx.play('upgrade');
    emit('ring',b.core.x,b.core.y,.6,{color:colors[b.quality],r:270});
    sparks(b.core.x,b.core.y-120,colors[b.quality],45);
  }else if(s==='boss'){
    const boss=bossProfiles[b.mode];
    const lord=enemy(3,b.core.x,b.core.y+5,boss.hp);
    $('#bossBar span').textContent='深渊领主 · '+boss.name;
    lord.stun=.51;
    b.enemies.push(lord);
    sfx.play('boss');
    b.white=.23;
    impact(12);
    emit('ring',lord.x,lord.y,.8,{color:'#ff4268',r:420});
  }
  updateHud();
}
function endFight(win){
  const b=game;
  if(b.cleared) return;
  b.cleared=win?1:-1;
  b.active=false;
  b.transition=0;
  b.player.attack=null;
  b.player.lift=0;
  b.player.frame=win?0:rangedActions()?3:8;
  b.shots.length=0;
  b.player.run=false;
  b.combo=0;
  clearInput();
  if(win){
    collect(b);
    const health=b.player.hp/b.stat.hp;
    b.stat=buildStats();
    b.player.hp=health*b.stat.hp;
    b.white=.55;
    const epic=b.drops.some(d=>d.q>=2);
    sfx.play(epic?'epic':'drop');
    impact(13,.068);
    for(let i=0;i<b.drops.length;i++){
      const x=lootX(i);
      sparks(x,courtY()-30,colors[b.drops[i].q],50,710);
    }
  }else{
    auto=false;
    sfx.play('fail');
  }
  updateHud();
}
function lootX(i){ return W*.57+ (i-(game.drops.length-1)*.5)*245; }
function liveTargets(){
  const b=game;
  if(b.stage==='core') return b.core.hp>0?[b.core]:[];
  return b.enemies.filter(e=>e.hp>0);
}
function closest(){
  const p=game.player;
  const list=liveTargets();
  if(list.includes(input.focus)) return input.focus;
  const d=e=>Math.abs(e.x-p.x)+Math.abs(e.y-p.y)*1.3;
  return list.sort((a,b)=>d(a)-d(b))[0];
}
function hit(e,k,multi){
  const b=game,p=b.player,stats=b.stat,f=stats.effects;
  if(e.hp<=0) return;
  const crit=Math.random()<stats.crit;
  let damage=stats.atk*multi*(.91+Math.random()*.18)*(crit?1.85:1);
  if(stats.blade===2 && e.type===3) damage*=1.25;
  if(f[1] && p.mp>=100-skills[k][1]) damage*=1.4;
  if(f[3] && (k===1 || k===2)) damage*=1.35;
  if(f[4] && k===3) damage*=1.5;
  if(f[5]) damage*=1+Math.min(b.combo,20)*.02;
  if(f[6] && k===1) damage*=1.6;
  if(f[7] && e.hp<e.max/2) damage*=1.4;
  if(f[9]) damage*=1.16;
  if(f[10] && !k) p.cd=p.cd.map(c=>Math.max(0,c-.3));
  if(f[11] && !k) damage*=1.35;
  if(b.mode===3 && e.type===3) damage*=1-stats.throneGuard/100;
  damage*=1+stats.finalDamage/100;
  if(f[13]) p.hp=Math.min(stats.hp,p.hp+stats.hp*.01);
  e.hp=Math.max(0,e.hp-Math.round(damage));
  b.maxCombo=Math.max(b.maxCombo,++b.combo);
  b.streak=2.3;
  const color=['#ff9d46','#6bdfff','#ff3e50','#ffdc70'][k];
  const y=e.y-hitHeights[e.type];
  sparks(e.x,y,color,crit?18:10);
  emit('burst',e.x,y,.21,{color,r:crit?141:93,angle:Math.random()*Math.PI});
  emit('text',e.x+roll(86)-43,y-46-(b.combo%3)*23,.78,{text:number(damage),crit,dx:roll(81)-40});
  e.flash=.115;
  if(e.type===1 || e.type===2){
    if(!e.attack) e.stun=.19;
    e.push=Math.sign(e.x-p.x)*(k===1?260:100);
  }
  if(!k) p.mp=Math.min(100,p.mp+6);
  impact(k===3?12:crit?7:4,k===3?.052:.024);
  sfx.play('hit');
  if(e.hp===0){
    e.attack=null;
    sparks(e.x,y,'#db7aff',27);
    if(e.type===0){
      sfx.play('break');
      b.white=.4;
      if(!b.mode) endFight(true);
      else setStage('boss');
    }else if(e.type===3) endFight(true);
    else if(!liveTargets().length) setStage('core');
  }
}
function hurt(e){
  const b=game,p=b.player,a=e.attack;
  if(p.inv>0 || b.cleared || Math.hypot((p.x-a.x)/a.r,(p.y-a.y)/(a.r*.54))>1) return;
  const damage=e.type===3?bossProfiles[b.mode].damage:[0,1980,1660][e.type];
  const dmg=Math.round(damage*(a.big?1.38:1)*(b.stat.effects[8]?.65:1)*(b.stat.blade===1?.8:1));
  p.hp=Math.max(0,p.hp-dmg);
  p.inv=.48;
  b.red=.35;
  if(!p.attack){ stopRun(p);p.stun=.15; p.frame=rangedActions()?3:8; }
  sfx.play('hurt');
  impact(8);
  sparks(p.x,p.y-94,'#ff535e');
  emit('text',p.x,p.y-177,.74,{text:'−'+number(dmg),hurt:true,dx:-22});
  if(p.hp===0) endFight(false);
}
function stopRun(p){
  p.vx=p.vy=p.pace=0;
  p.run=false;
}
// Integrate a damped velocity analytically so the same gesture covers the
// same distance on 30, 60 and 120 Hz displays. Braking is faster than takeoff.
function drive(p,vx,vy,dt){
  const brake=!vx && !vy, reversing=p.vx*vx+p.vy*vy<0;
  const tau=brake ? .013 : reversing ? .018 : .033;
  const gain=1-Math.exp(-dt/tau);
  const dx=vx*dt+(p.vx-vx)*tau*gain;
  const dy=vy*dt+(p.vy-vy)*tau*gain;
  const nextX=p.x+dx,nextY=p.y+dy;
  const x=clamp(nextX,69,W-69),y=clamp(nextY,H*.661,H*.866);
  p.vx=x===nextX?p.vx+(vx-p.vx)*gain:0;
  p.vy=y===nextY?p.vy+(vy-p.vy)*gain:0;
  const distance=Math.hypot(x-p.x,(y-p.y)*1.79);
  p.x=x;p.y=y;
  if(Math.abs(vx)>Math.max(6,.36*Math.abs(vy)) && p.vx*vx>=0) p.face=Math.sign(vx);
  p.frame=0;
  if((brake && Math.abs(p.vx)+Math.abs(p.vy)<5) || distance<.001 || dt<=0){
    stopRun(p);
    return;
  }
  const speed=distance/dt;
  if(!p.run) p.stride=0;
  p.run=true;
  p.pace+=(clamp(speed/427,0,1)-p.pace)*(1-Math.exp(-dt/(brake ? .1 : .045)));
  p.cycle=90+148*Math.sqrt(p.pace);
  p.stride=(p.stride+distance/p.cycle)%1;
}
function pursue(p,x,y,speed,dt){
  const dx=x-p.x,dy=y-p.y,dist=Math.hypot(dx,dy*1.79);
  const rate=Math.min(speed/Math.max(dist,1),1/.055);
  drive(p,dx*rate,dy*rate,dt);
}
function moveToward(obj,x,y,speed,dt){
  const dx=x-obj.x,dy=y-obj.y,dist=Math.hypot(dx,dy*1.7);
  if(dist<2) return false;
  const t=Math.min(1,speed*dt/dist);
  obj.x+=dx*t;
  obj.y+=dy*t;
  if(Math.abs(dx)>6) obj.face=Math.sign(dx);
  return true;
}
function tickEnemy(e,dt){
  const p=game.player,boss=e.type===3?bossProfiles[game.mode]:null;
  if(e.hp<=0){e.death+=dt;return;}
  e.cd-=dt;
  e.stun-=dt;
  e.age+=dt;
  e.x=clamp(e.x+e.push*dt,80,W-80);
  e.push*=Math.exp(-11*dt);
  const a=e.attack;
  if(a){
    a.t+=dt;
    if(!a.hit && a.t>=a.delay){
      a.hit=true;
      hurt(e);
      emit('ring',a.x,a.y,.33,{color:boss?'#ff2458':'#d557ff',r:a.r});
      emit('burst',a.x,a.y-12,.28,{color:'#e347ff',r:a.r*.7,angle:.7});
      if(boss){ impact(7);sfx.play('break');sparks(a.x,a.y-12,'#ff5ed1',30); }
    }
    if(a.t>a.delay+.34){ e.attack=null; e.cd=boss?boss.recovery:1.3+Math.random()*.8; }
    return;
  }
  if(e.stun>0) return;
  const reach=[0,114,224,168][e.type],dx=p.x-e.x;
  if(Math.abs(dx)>6) e.face=Math.sign(dx);
  const big=!!boss && (e.turn+1)%boss.heavyEvery===0;
  const near=Math.abs(dx)<=reach+15 && Math.abs(p.y-e.y)<43;
  if(!near && !big){
    moveToward(e,p.x-e.face*(reach-13),p.y+(e.type===2?-13:0),boss?boss.speed:e.type===2?168:195,dt);
  }else if(e.cd<=0){
    e.turn++;
    const delay=big?boss.heavyDelay:boss?boss.strikeDelay:.62;
    e.attack={x:p.x,y:p.y,t:0,big,delay,r:big?271:boss?162:95,hit:false};
  }
}
function cast(k,target,dx,dy){
  const b=game,p=b.player,sk=skills[k];
  const ranged=k!==4 && rangedActions();
  if(!ranged || k!==0) stopRun(p);
  if(k!==4 && target) p.face=Math.sign(target.x-p.x)||p.face;
  if(k===0) p.chain=b.elapsed-p.last<.85?(p.chain+1)%3:0;
  p.last=b.elapsed;
  p.attack={k,t:0,next:0,sx:p.x,sy:p.y,dx:dx||(!dy?p.face:0),dy,tx:target?.x??p.x+p.face*160,ty:target?.y??p.y};
  if(ranged) p.attack.aim=target;
  p.mp-=sk[1];
  p.cd[k]=sk[2]*(b.stat.effects[0]?.82:1);
  if(k===3 || k===4 || k===1) p.inv=Math.max(p.inv,sk[4]+.085);
  if(k===3) b.white=.18;
  if(!ranged || k===3) sfx.play(['slash','dash','spin','ultimate','dash'][k]);
}
function fireRound(target,k,index,action){
  const b=game,p=b.player,face=Math.sign(target.x-p.x)||p.face;
  const tx=target.x,ty=target.y-hitHeights[target.type];
  const type=action[3]??(k===3?'shell':'bullet'),color=action[2];
  let x,y,dur;
  if(type==='star'){
    // 五芒星按隔点顺序收束到怪物身上。
    const angle=TAU*index*2/5-Math.PI/2;
    x=tx+Math.cos(angle)*195;y=ty+Math.sin(angle)*140;dur=.18;
    if(index===0) emit('ring',target.x,target.y,.76,{color,r:195});
  }else if(k===3){
    x=type==='moon'?tx+(index-1)*85:tx+(index-1)*155-face*70;
    y=ty-610;dur=type==='moon'?.3:.25;
  }else if(type==='bullet'){
    x=p.x+face*(k===1?117:k===2?100:110);
    y=p.y-(k===1?117:k===2?170:181);
    dur=clamp(Math.hypot(tx-x,ty-y)/(k===1?6100:4700),.058,.19);
  }else{
    x=p.x+face*90;y=p.y-145;
    dur=clamp(Math.hypot(tx-x,ty-y)/(k===1?6500:3700),.075,.22);
  }
  const shot={type,x,y,tx,ty,t:0,dur,k,index,face,color,
    target,stage:b.stage,power:skills[k][6]*(k===0 && p.chain===2?1.55:1)};
  b.shots.push(shot);
  b.fx.push(shot);
}
function tickShots(){
  const b=game;
  // 发射后独立飞行，闪避不吞子弹，切换阶段后旧弹不会伤害新目标。
  for(let i=0;i<b.shots.length;){
    const shot=b.shots[i],target=shot.target;
    if(target.hp>0){
      shot.tx=target.x;
      shot.ty=target.y-hitHeights[target.type];
    }
    if(shot.t<shot.dur){ i++;continue; }
    b.shots.splice(i,1);
    if(target.hp<=0 || b.stage!==shot.stage) continue;
    if(shot.k===3){
      emit('ring',target.x,target.y,.42,{color:shot.color,r:200});
      if(!shot.index) b.white=.42;
    }
    hit(target,shot.k,shot.power);
    if(shot.type==='ice' && (target.type===1 || target.type===2) && target.hp>0){
      target.stun=.7;
      target.push=0;
      emit('ring',target.x,target.y,.5,{color:shot.color,r:111});
    }
  }
}
function performRanged(a,dt,dx,dy){
  const p=game.player,k=a.k,action=rangedActions()[k],times=action[1];
  const magic=profile.heroId==='mage';
  // 远程普攻可以边走边打，始终朝向锁定目标。
  if(k===0){
    if(auto && a.aim.attack && Math.abs(a.aim.x-p.x)<325) dx=-p.face;
    drive(p,dx*315,dy*176,dt);
  }
  if(a.aim.hp<=0 && !a.interrupted) a.aim=closest();
  if(a.aim) p.face=Math.sign(a.aim.x-p.x)||p.face;
  if(!a.interrupted && a.aim && a.next<times.length && a.t>=times[a.next]){
    const index=a.next++;
    if(magic){ if(!index) sfx.play('cast'); }
    else if(k!==3) sfx.play('gunshot');
    if(!k) fireRound(a.aim,k,index,action);
    else for(const e of liveTargets()){
      // 冰晶枪在目标附近分裂，贯穿弹只覆盖射击方向上同排的怪物。
      if(k===1 && e!==a.aim){
        if(magic?Math.hypot(e.x-a.aim.x,e.y-a.aim.y)>640:
          (e.x-p.x)*p.face<0 || Math.abs(e.y-a.aim.y)>105) continue;
      }
      fireRound(e,k,index,action);
    }
  }
  if(magic){
    p.frame=[1,2,4,5][k];
    if(k===2 || k===3) p.lift=Math.sin(a.t/skills[k][4]*Math.PI)*(k===2?16:42);
    return;
  }
  const since=a.next?a.t-times[a.next-1]:-1,recoil=since>=.035 && since<.105;
  p.frame=k===3?5:recoil?4:k===2?2:k===1?3:1;
}
function perform(a,dt,dx=0,dy=0){
  const b=game,p=b.player,k=a.k,sk=skills[k],f=p.face;
  a.t+=dt;
  const t=clamp(a.t/sk[4],0,1),v=1-(1-t)**3;
  p.lift=0;
  if(a.aim){
    performRanged(a,dt,dx,dy);
    if(t>=1){p.attack=null;p.frame=0;p.lift=0;}
    return;
  }
  if(k===0){
    p.frame=t<.28?3:t<.7?[4,5,6][p.chain]:[5,6,4][p.chain];
    p.x=a.sx+f*Math.min(30,Math.max(0,Math.abs(a.tx-a.sx)-90))*v;
  }else if(k===4 && profile.heroId==='mage'){
    p.frame=3;
    if(!a.blinked && t>=.25){
      a.blinked=true;
      emit('echo',p.x,p.y,.22,{face:f,frame:3});
      emit('ring',p.x,p.y,.24,{color:'#b699ff',r:115});
      p.x=clamp(a.sx+a.dx*237,69,W-69);
      p.y=clamp(a.sy+a.dy*133,H*.661,H*.866);
      emit('ring',p.x,p.y,.28,{color:'#85eaff',r:125});
    }
  }else if(k===1 || k===4){
    p.frame=k===1?(t<.26?1:t<.68?4:5):profile.heroId==='gunner'?3:t<.63?2:1;
    if(k===4){ p.x=a.sx+a.dx*v*237; p.y=a.sy+a.dy*v*133; }
    else{ p.x=a.sx+f*v*Math.max(0,Math.abs(a.tx-a.sx)-82); p.y=a.sy+(a.ty-a.sy)*v; }
    if(t<.8 && (!a.trail || a.t-a.trail>.035)){
      emit('echo',p.x,p.y,.2,{face:f,frame:p.frame});
      a.trail=a.t;
    }
  }else if(k===2){
    p.frame=[3,4,5,6][Math.floor(t*15)%4];
    p.lift=Math.sin(t*Math.PI)*18;
  }else if(k===3){
    p.lift=t<.45?Math.sin(t/.45*Math.PI)*124:0;
    p.frame=t<.14?3:t<.4?7:t<.47?4:5;
  }
  if(a.next<sk[5].length && a.t>=sk[5][a.next]){
    const n=a.next++;
    if(k===3){
      if(n===0){ b.white=.53;emit('meteor',a.tx,a.ty,.64,{}); }
      impact(13);
    }else{
      emit('slash',p.x,p.y-91-p.lift,k===2?.25:.23,{k,face:f,index:k===0?p.chain:n});
    }
    for(const e of a.interrupted?[]:liveTargets()){
      const dist=Math.abs(e.x-p.x),depth=Math.abs(e.y-p.y);
      const close=k===0?dist<203 && (e.x-p.x)*f>-55 && depth<76:
        k===1?e.x>=Math.min(a.sx,a.tx)-122 && e.x<=Math.max(a.sx,a.tx)+122 && depth<119:
        k===2?dist<293 && depth<124:true;
      if(close) hit(e,k,sk[6]*(k===0 && p.chain===2?1.55:1));
    }
  }
  if(t>=1){p.attack=null;p.frame=0;p.lift=0;}
}
function tickPlayer(dt){
  const b=game,p=b.player;
  p.cd=p.cd.map(n=>Math.max(0,n-dt));
  p.mp=Math.min(100,p.mp+dt*4.5);
  p.inv-=dt;
  p.stun-=dt;
  if(p.stun>0) return;
  let [dx,dy]=input.stick;
  const down=(...codes)=>codes.some(key=>input.keys.has(key))?1:0;
  dx+=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft');
  dy+=down('KeyS','ArrowDown')-down('KeyW','ArrowUp');
  const len=Math.max(1,Math.hypot(dx,dy));
  dx/=len;dy/=len;
  const target=closest();
  const manual=b.mode===3 && b.stage==='boss' && !auto;
  const moving=manual && !!(dx || dy);
  const warning=manual && target?.attack && !target.attack.hit?target.attack:null;
  const evade=input.queue===4 && !p.cd[4] && (manual || p.attack?.k!==3);
  // 邪龙锁圈后，松开摇杆也不要让长按普攻把人拖回红圈。标记只跟随本次攻击。
  if(warning && (moving || evade)) warning.evading=true;
  const disengage=warning?.evading || (moving && !rangedActions());
  if(disengage && p.attack?.k===0 && (warning || p.attack.next)) p.attack=null;
  if(evade){
    // 打断觉醒时保留已经消耗的魔力和冷却，只使用瞬步自身的无敌时间。
    if(manual && p.attack?.k===3) p.inv=0;
    cast(4,target,dx,dy);input.queue=null;
  }
  if(p.attack) perform(p.attack,dt,dx,dy);
  else{
    let k=input.queue;
    if(k===null && (input.hold || down('KeyJ'))) k=0;
    if(k===0 && disengage){input.queue=null;k=null;}
    if(auto && target && k===null){
      const order=b.stage==='boss'?[3,2,1]:b.stage==='core' || b.mode?[1,2]:[1,2,3];
      k=order.find(i=>!p.cd[i] && p.mp>=skills[i][1])??0;
    }
    if(k!==null && (p.cd[k]>0 || p.mp<skills[k][1])){
      if(input.queue!==null) notice(p.cd[k]>0?'技能冷却中':'魔力不足 · 普攻可恢复魔力');
      input.queue=null;k=null;
    }
    if(k!==null && target && b.grace>0){ drive(p,dx*427,dy*238,dt); return; }
    if(k!==null && target){
      const dist=Math.abs(target.x-p.x),depth=Math.abs(target.y-p.y);
      if(!rangedActions() && (dist>skills[k][3] || (depth>(k===0?58:98) && k!==3))){
        if(moving){
          input.queue=null;
          drive(p,dx*427,dy*238,dt);
          return;
        }
        const approach=target.x-(Math.sign(target.x-p.x)||p.face)*Math.min(105,dist);
        pursue(p,approach,target.y,515,dt);
      }else{
        input.queue=null;cast(k,target,dx,dy);perform(p.attack,dt,dx,dy);
      }
    }else drive(p,dx*427,dy*238,dt);
  }
  p.x=clamp(p.x,69,W-69);
  p.y=clamp(p.y,H*.661,H*.866);
}
function tick(dt){
  const b=game;
  time+=dt;
  b.shake=Math.max(0,b.shake-49*dt);
  b.white=Math.max(0,b.white-2.7*dt);
  b.red=Math.max(0,b.red-1.4*dt);
  for(const e of [b.core,...b.enemies]) e.flash=Math.max(0,e.flash-dt);
  if(b.freeze>0){ b.freeze-=dt;return; }
  b.fx=b.fx.filter(fx=>(fx.t+=dt)<fx.dur);
  if(b.cleared){
    const prev=b.transition;
    b.transition+=dt;
    if(b.cleared>0 && prev<1.36){
      const p=b.player;
      if(b.transition<1.36 && Math.hypot(p.x-W*.285,p.y-courtY())>3){
        pursue(p,W*.285,courtY(),Math.max(520,W*.55),dt);
      }else{
        stopRun(p);p.face=1;p.frame=0;
      }
    }
    if(prev<1.4 && b.transition>=1.4) showResult();
    if(b.transition>=1.4 && b.cleared>0 && auto && profile.repeat){
      b.repeatTime-=dt;
      if(b.repeatTime<=0) newBattle();
      else updateRepeat();
    }
    return;
  }
  if(!b.active) return;
  b.elapsed+=dt;
  b.grace-=dt;
  if((b.streak-=dt)<=0) b.combo=0;
  if(b.shots.length) tickShots();
  if(b.cleared) return;
  tickPlayer(dt);
  for(const e of b.enemies) if(!b.cleared) tickEnemy(e,dt);
  updateHud();
}
