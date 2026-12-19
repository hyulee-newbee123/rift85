'use strict';
const canvas=$('#world'),ctx=canvas.getContext('2d',{alpha:false});
const art={};
const scenes=['court','hall','stars','throne'];
const heroFrames=[[8,0,450,333,226,327],[516,15,453,294,784,303],[1084,14,343,309,1281,317],
  [26,341,384,325,270,660],[515,377,518,270,686,640],[1060,399,443,246,1236,639],
  [10,675,450,349,245,1018],[557,655,344,332,797,980],[1037,710,411,314,1286,1018]];
const enemyFrames=[[4,0,618,626,311,620],[628,132,626,404,284,389],
  [0,767,625,356,275,346],[627,638,627,594,258,580]];
const strikeFrames=[[16,108,605,332,298,320],[666,99,540,477,257,308],
  [28,612,566,609,210,594],[566,729,680,493,442,460]];
const dust=Array.from({length:132},()=>({x:Math.random(),y:Math.random(),r:1+Math.random()*2,s:6+Math.random()*29}));
const glows=new Map();
function glow(x,y,w,h,color,opacity=1){
  if(!glows.has(color)){
    const off=document.createElement('canvas');
    off.width=off.height=128;
    const c=off.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,color); g.addColorStop(.4,color+'77');g.addColorStop(1,color+'00');
    c.fillStyle=g; c.fillRect(0,0,128,128);
    glows.set(color,off);
  }
  ctx.save();
  ctx.globalAlpha*=clamp(opacity,0,1);
  ctx.drawImage(glows.get(color),x-w,y-h,w*2,h*2);
  ctx.restore();
}
function ellipse(x,y,w,h,color,fill=false,width=2){
  ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,TAU);
  if(fill){ctx.fillStyle=color;ctx.fill();}
  else{ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();}
}
function polygon(coords,color){
  ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(coords[0],coords[1]);
  for(let i=2;i<coords.length;i+=2) ctx.lineTo(coords[i],coords[i+1]);
  ctx.closePath();ctx.fill();
}
function label(str,x,y,size,color='#fff',font='bold',outline=4){
  ctx.save();
  ctx.font=font+' '+size+'px "Microsoft YaHei",sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  ctx.strokeStyle='#120c20';ctx.lineWidth=outline;
  ctx.strokeText(str,x,y);ctx.fillStyle=color;ctx.fillText(str,x,y);
  ctx.restore();
}
function lightStar(x,y,size,col,angle=0){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  const r=size,a=r*.1;
  polygon([-r,0,-a,-a,0,-r,a,-a,r,0,a,a,0,r,-a,a],col);
  ctx.restore();
}
function shadow(x,y,w){
  glow(x,y,w*1.35,w*.29,'#0a0622',.96);
  ellipse(x,y,w*.82,w*.116,'#08051980',true);
}
function sigil(x,y,color,r){
  ctx.save();ctx.translate(x,y);ctx.scale(r/170,r/730);
  ctx.globalCompositeOperation='lighter';
  glow(0,0,223,206,color,.65);
  ctx.rotate(time*.29);
  for(const rad of [122,132,162,169]) ellipse(0,0,rad,rad,color,false,rad===162?5:2);
  ctx.strokeStyle='#fee3ff';ctx.lineWidth=2;
  for(let j=0;j<2;j++){
    ctx.beginPath();ctx.moveTo(0,-130);ctx.lineTo(113,65);ctx.lineTo(-113,65);ctx.closePath();ctx.stroke();
    ctx.rotate(Math.PI);
  }
  for(let i=0;i<32;i++){
    ctx.rotate(TAU/32);
    const s=i%4===0?10:4;
    polygon([-s,147,0,139-s,s,147,0,155+s],'#ffdeff');
  }
  ctx.restore();
}
// 角色动作按脚底对齐，施法时保持法杖和弹道起点一致。
const mageFrames=[
  [0,0,414,398,219,384],[418,0,417,397,590,385],[836,0,418,385,1024,385],
  [0,400,418,445,201,823],[420,401,399,444,636,833],[836,386,418,459,1055,835],
  [0,848,383,406,201,1230],[383,848,418,406,620,1208],[801,848,453,406,1050,1192]
];
function spriteHero(x,y,face,frame,opacity=1){
  if(profile.heroId==='mage' && art.mage){
    const [sx,sy,w,h,ax,ay]=mageFrames[frame];
    ctx.save();ctx.globalAlpha*=opacity;ctx.translate(x,y);ctx.scale(face*.537,.537);
    ctx.drawImage(art.mage,sx,sy,w,h,sx-ax,sy-ay,w,h);
    ctx.restore();return;
  }
  if(profile.heroId==='gunner' && art.gunner){
    const row=Math.floor(frame/3),col=frame%3;
    const foot=[382,382,382,378,387,384,367,373,367][frame];
    const anchor=[198,190,193,177,205,209,205,195,205][frame];
    ctx.save();ctx.globalAlpha*=opacity;ctx.translate(x,y);ctx.scale(face*.54,.54);
    ctx.drawImage(art.gunner,col*400,row*400,400,400,-anchor,-foot,400,400);
    ctx.restore();return;
  }
  const [sx,sy,w,h,ax,ay]=heroFrames[frame];
  ctx.save();ctx.globalAlpha*=opacity;
  ctx.translate(x,y);ctx.scale(face,1);
  const size=.641;
  ctx.drawImage(art.hero,sx,sy,w,h,(sx-ax)*size,(sy-ay)*size,w*size,h*size);
  ctx.restore();
}
function paintHero(p){
  if(profile.heroId==='mage' && art.mage){
    const frame=p.run && !p.attack?(p.pace>.84?8:p.pace>.47?7:6):p.frame;
    const y=p.y-p.lift-4-(p.run?14:0)-Math.sin(time*3.2)*4;
    glow(p.x,p.y-5,90,13,'#af78ff',.36);
    if(p.attack?.k===4){
      sigil(p.x,p.y,'#9d63ff',117);
      glow(p.x,y-99,79,188,'#bcaaff',.82);
    }
    spriteHero(p.x,y,p.face,frame,p.attack?.k===4?.55:1);
    if(frame===0) lightStar(p.x-p.face*24,y-186,7+3*Math.sin(time*7),'#ffe8ff',time);
    return;
  }
  if(profile.heroId==='gunner' && art.gunner){
    const run=p.run && !p.attack,phase=(p.stride||0)*4;
    const frame=run?[6,7,8,7][Math.floor(phase)%4]:p.frame;
    const lift=run?Math.abs(Math.sin(phase*Math.PI*.5))*9:p.lift+(frame===0?2*Math.sin(time*3.9):0);
    spriteHero(p.x,p.y-lift,p.face,frame,p.inv>0 && Math.sin(time*38)>.1?.7:1);
    return;
  }
  if(p.run) return drawRunner(p);
  const y=p.y-p.lift-(p.frame===0?1.8+1.8*Math.sin(time*3.9):0);
  if(p.inv>0 && !p.attack) glow(p.x,p.y-94,100,171,'#77caff',.42);
  spriteHero(p.x,y,p.face,p.frame,p.inv>0 && !p.attack?.k && Math.sin(time*42)>.2?.65:1);
  if(!p.frame){
    ctx.save();ctx.globalCompositeOperation='lighter';
    glow(p.x+p.face*102,y-44,37,18,'#ff391a',.29);
    lightStar(p.x+p.face*105,y-44,3+Math.pow(Math.max(0,Math.sin(time*2)),6)*12,'#fff3cc',.12);
    ctx.restore();
  }
}
function hpBar(e,x,y,width){
  ctx.save();ctx.translate(x,y);
  ctx.transform(1,0,-.26,1,0,0);
  ctx.fillStyle='#120b1c';ctx.fillRect(-width/2-2,-2,width+4,11);
  ctx.fillStyle='#42213b';ctx.fillRect(-width/2,0,width,7);
  ctx.fillStyle=e.type===0?colors[game.quality]:'#ea3647';
  ctx.fillRect(-width/2,0,width*e.hp/e.max,7);
  ctx.fillStyle='#fff6';ctx.fillRect(-width/2,0,width*e.hp/e.max,1.7);
  ctx.restore();
}
// Use the drawn enemy position, including flight and lunges. The floor
// between a flying creature and its shadow is not a target.
function targetContains(e,x,y){
  const box=e.touch;
  if(!box) return false;
  return Math.hypot((x-box.x)/box.rx,(y-box.y)/box.ry)<=1;
}
function paintCore(){
  const b=game,e=b.core;
  if(!e.hp) return;
  const [sx,sy,w,h,ax,ay]=enemyFrames[0],s=foeHeights[0]/h;
  const x=e.x,y=e.y-32+Math.sin(time*2.5)*9;
  e.touch={x,y:y-146,rx:137,ry:151};
  const color=colors[b.quality]||'#a432ff';
  glow(x,y-154,210,238,'#441170',.7);
  glow(x,y-173,218,216,color,.34);
  ctx.drawImage(art.foes,sx,sy,w,h,x-ax*s,y-ay*s,w*s,h*s);
  ctx.save();ctx.globalCompositeOperation='lighter';
  glow(x,y-183,51,106,color,.19+Math.sin(time*4)*.09+e.flash*6);
  glow(x,e.y-20,53,85,color,.72);
  lightStar(x,y-190,11+Math.sin(time*3)*7,'#ffe5fc',.04);
  dust.slice(0,35).forEach((p,i)=>{
    const t=(p.y+time*p.s*.005)%1,dx=(p.x-.5)*310;
    ctx.globalAlpha=Math.sin(t*Math.PI);
    const px=x+dx+Math.sin(t*7+i)*17,py=e.y-t*333;
    ctx.fillStyle=i%2?color:'#ffdbff';
    ctx.fillRect(px,py,p.r,p.r*3);glow(px,py,7,10,color,.68);
  });
  ctx.restore();
  if(b.stage==='core'){
    label(tiers[b.quality]+' · 深渊魔晶',x,y-312,21,colors[b.quality]);
    hpBar(e,x,y-292,167);
  }
}
// 日蚀王座的领主背后悬着金色日轮，护盾生效时多一圈青色刻度。
function throneHalo(x,y,guard){
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(time*.28);
  ctx.globalCompositeOperation='lighter';
  glow(0,0,189,166,'#ff9f39',.45);
  ellipse(0,0,103,103,'#ffd886cc',false,3);
  ellipse(0,0,111,111,'#efa34ba0',false,1.5);
  if(guard) ellipse(0,0,123,123,'#5fffd6a0',false,2);
  for(let i=0;i<24;i++){
    ctx.rotate(TAU/24);
    if(i%3===0) polygon([-7,112,0,148,7,112,0,106],'#ffce74');
    else if(guard) polygon([-3,121,0,131,3,121,0,116],'#79ffdb');
  }
  ctx.restore();
}
function dragonBreath(x,y,attack,t){
  const dx=attack.x-x,dy=attack.y-y-24;
  ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(dy,dx));
  ctx.globalCompositeOperation='lighter';
  const r=Math.hypot(dx,dy)*clamp(t*10,0,1);
  const fade=clamp((.34-t)*7,0,1);
  const wide=attack.big?86:50;
  for(let i=0;i<16;i++){
    const v=((time*4+i/16)%1),w=(.2+.8*v)*wide;
    ctx.globalAlpha=fade*(1-.25*v);
    glow(r*v,w*Math.sin(v*14+time*43)*.23,w*1.6,w,'#ff5312');
    glow(r*v,0,w,w*.46,'#ffca3a',.85);
  }
  ctx.restore();
}
function paintLord(e,dragon){
  const a=e.attack,phase=a?a.t/a.delay:0,after=a?a.t-a.delay:-1;
  const sheet=dragon?art.dragon:art.duelist,w=sheet.width/2,h=sheet.height/2;
  const flap=Math.sin(e.age*7.4);
  const windup=clamp(phase*1.6,0,1);
  const plunge=a?Math.sin(Math.PI*clamp((after+.14)/.48,0,1)):0;
  let frame,x=e.x-e.face*e.flash*45,y=e.y;
  if(dragon){
    frame=!a?(flap>0?0:1):after<-.1?2:3;
    x+=e.face*(-64-23*windup+67*plunge);
    y+=-193-14*Math.sin(e.age*7.4-1.1)-windup*41+plunge*85;
    if(e.hp>0 && game.stat.throneGuard) throneHalo(x,y,game.stat.throneGuard);
    e.touch={x,y,rx:194,ry:126};
  }else{
    frame=!a?0:after<-.08?1:after<.16?2:3;
    x+=e.face*(plunge*(a?.big?117:69)-windup*10);
    y-=3+3*Math.sin(e.age*3);
    e.touch={x,y:y-139,rx:96,ry:139};
  }
  const s=dragon?.738:.565;
  ctx.save();ctx.translate(x,y);ctx.scale(-e.face*s,s);
  if(e.hp<=0){ctx.globalAlpha=Math.max(0,1-e.death/.34);ctx.translate(e.death*141,e.death*175);}
  if(dragon) ctx.rotate(.035*flap+.13*plunge);
  const ax=dragon?w*[.44,.44,.43,.39][frame]:w*[.495,.46,.59,.53][frame];
  const ay=dragon?h*[.58,.41,.52,.56][frame]:h*.957;
  const sprite=()=>ctx.drawImage(sheet,frame%2*w,Math.floor(frame/2)*h,w,h,-ax,-ay,w,h);
  sprite();
  if(e.flash>0){ctx.globalCompositeOperation='lighter';ctx.globalAlpha*=e.flash*5;sprite();}
  ctx.restore();
  if(!a || e.hp<=0) return;
  if(dragon){
    const mx=x+e.face*(frame===2?35:155),my=y+(frame===2?-35:-11);
    glow(mx,my,30+phase*30,30+phase*30,'#ff5d15',windup);
    if(after>-.055) dragonBreath(mx,my,a,after+.055);
  }else if(after<-.09){
    glow(x-e.face*87,y-263,54,43,'#36bcff',windup);
    lightStar(x-e.face*87,y-263,30*windup,'#c8fdff',time*7);
  }else{
    const u=clamp((after+.09)/.42,0,1);
    ctx.save();ctx.translate(x,y-113);ctx.scale(e.face,.72);ctx.rotate(-.7+1.16*u);
    ctx.globalCompositeOperation='lighter';ctx.globalAlpha=1-u*u;
    for(const r of (a.big?[219,279,328]:[215])){
      arcBlade(r,46,-1.85,1.22,'#208fff');
      arcBlade(r,16,-1.9,1.23,'#e6feff');
    }
    ctx.restore();
  }
}
function paintEnemy(e){
  if(!e.hp && (e.death>.34 || game.cleared>0)) return;
  if(e.type===3 && game.mode===2 && art.duelist) return paintLord(e,false);
  if(e.type===3 && game.mode===3 && art.dragon) return paintLord(e,true);
  const a=e.attack,bat=e.type===2,boss=e.type===3;
  const strike=boss && a?(a.hit?3:2):bat?(Math.sin(time*7+e.phase)<-.36?1:-1):
    a && a.t>a.delay-.125 && a.t<a.delay+.235?0:-1;
  const [sx,sy,w,h,ax,ay]=strike<0?enemyFrames[e.type]:strikeFrames[strike];
  const s=strike<0?foeHeights[e.type]/h:[.324,.282,.58,.535][strike];
  const alt=bat?113+Math.sin(time*3.8+e.phase)*14:Math.abs(Math.sin(time*(game.active?9:2.9)+e.phase))*(game.active?6:3);
  const leap=strike===0?Math.sin((a.t-a.delay+.125)/.36*Math.PI):0;
  const lunge=a?(a.hit?Math.sin((a.t-a.delay)*9)*(boss?9:54):-Math.sin(a.t/a.delay*Math.PI)*12):0;
  const x=e.x+e.face*lunge+e.flash*60*(-e.face),y=e.y-alt-leap*34;
  if(boss && game.mode===3 && e.hp>0) throneHalo(x,y-218,game.stat.throneGuard);
  e.touch={x:x+e.face*(ax-w/2)*s,y:y+(h/2-ay)*s,rx:w*s*.5,ry:h*s*.5};
  ctx.save();
  ctx.translate(x,y);
  if(e.hp<=0){ctx.globalAlpha=Math.max(0,1-e.death/.34);ctx.translate(-e.face*e.death*154,-Math.sin(e.death*9)*38);}
  ctx.scale(-e.face,1);
  if(a && !a.hit) ctx.rotate(.085*Math.sin(a.t*6));
  // The two boss silhouettes share a narrow gutter near the axe head.
  if(strike===2 || strike===3){
    ctx.beginPath();
    ctx.rect((-ax+(strike===3?28:0))*s,-ay*s,(w-(strike===3?28:0))*s,(1136-sy)*s);
    ctx.rect(-ax*s,(1136-sy-ay)*s,(w-(strike===2?29:0))*s,(sy+h-1136)*s);
    ctx.clip();
  }
  const sheet=strike<0?art.foes:art.strike;
  ctx.drawImage(sheet,sx,sy,w,h,-ax*s,-ay*s,w*s,h*s);
  if(e.flash>0){
    ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha*=e.flash*6;
    ctx.drawImage(sheet,sx,sy,w,h,-ax*s,-ay*s,w*s,h*s);
  }
  ctx.restore();
  if(bat && a && !a.hit){
    const v=clamp((a.t/a.delay-.43)/.57,0,1);
    const qx=x+(a.x-x)*v,qy=y-45+(a.y-y+45)*v;
    glow(qx,qy,47,47,'#ff17cf');
    lightStar(qx,qy,22,'#ffe6fd',time*6);
  }
  if(strike===2) glow(x-e.face*73,y-288,88,92,'#ff2477',a.t/a.delay*.72);
  if(e.hp>0 && !boss){
    const top=y-foeHeights[e.type]-13;
    hpBar(e,x,top,bat?73:85);
  }
}
function paintTelegraph(e){
  const a=e.attack;
  if(!a || a.hit) return;
  const t=a.t/a.delay;
  ellipse(a.x,a.y,a.r,a.r*.54,'#ff133d42',true);
  ellipse(a.x,a.y,a.r,a.r*.54,'#ff375f',false,3);
  ellipse(a.x,a.y,a.r*t,a.r*.54*t,'#ffb15566',true);
  ellipse(a.x,a.y,a.r*t,a.r*.54*t,'#ffe896',false,1.5);
  if(e.type===3 && game.mode>=2){
    const dragon=game.mode===3;
    ellipse(a.x,a.y,a.r+5,a.r*.54+3,dragon?'#ff8c38':'#57dbfe',false,2);
    if(a.big) label(dragon?'龙焰吐息':'星蚀斩',a.x,a.y+a.r*.54+19,22,dragon?'#ffc063':'#80eaff');
  }
}
function paintArena(){
  const b=game;
  const bg=sceneImage(b.mode);
  if(bg) ctx.drawImage(bg,-8,-8,W+16,H+16);
  else{ctx.fillStyle='#1d1636';ctx.fillRect(0,0,W,H);}
  if(b.mode){
    ctx.fillStyle=b.mode===1?'#1a071d36':b.mode===3?'#061c2133':'#04103635';
    ctx.fillRect(0,0,W,H);
  }
  ctx.save();ctx.globalCompositeOperation='lighter';
  if(!b.mode) for(const x of [.088,.93]) glow(W*x,H*.51,79,76,'#fe9325',.24+.08*Math.sin(time*12+x*30));
  for(const p of dust){
    const y=(H+p.y*H-(time*p.s) % H)%H;
    const x=p.x*W+Math.sin(p.y*171+time*.94)*17;
    ctx.globalAlpha=.32+Math.sin(time*2+p.s)*.24;
    ctx.fillStyle=b.mode===2?'#a2d6ff':p.x>.31 && p.x<.72?'#f3d4ff':'#ffbd68';
    ctx.fillRect(x,y,p.r,p.r*1.4);
    if(p.r>2.1) glow(x,y,6,7,b.mode===2?'#81ccff':'#ff9c5b');
  }
  ctx.restore();
  if(b.player.attack?.k===3){
    ctx.fillStyle='#16051787';ctx.fillRect(0,0,W,H);
    const a=b.player.attack;
    if(a.t<.5){
      sigil(a.tx,a.ty,'#ffc83f',a.t*560);
      glow(a.tx,a.ty-350,70+a.t*80,530,'#f89331',.58);
    }
  }
  if(b.core.hp>0) sigil(b.core.x,b.core.y,colors[b.quality]||'#b932ff',159+Math.sin(time*3)*5);
  for(const e of b.enemies){
    if(e.hp>0){shadow(e.x,e.y,e.type===3 && b.mode===3?214:[0,102,57,135][e.type]);paintTelegraph(e);}
  }
  shadow(b.player.x,b.player.y,108);
}
function arcBlade(radius,width,from,to,color){
  ctx.beginPath();
  for(let j=0;j<=28;j++){
    const a=from+(to-from)*j/28;
    ctx.lineTo(Math.cos(a)*radius,Math.sin(a)*radius);
  }
  for(let j=28;j>=0;j--){
    const a=from+(to-from)*j/28,r=radius-width*Math.sin(j*Math.PI/28);
    ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);
  }
  ctx.closePath();ctx.fillStyle=color;ctx.fill();
}
function drawSlash(f,u){
  const k=f.k,r=k===2?240:k===1?291:188;
  const c=['#ff5e1a','#09bfff','#ff1831'][k];
  ctx.scale(f.face*(.75+u*.45),.82+u*.25);
  ctx.rotate(k===2?(f.index%2?-.14:.14):k===1?-.19:[.17,-.34,.78][f.index]);
  ctx.scale(1,k===2?.31:k===1?.43:.77);
  const a=k===2?-4+u*4:-2.4+u*1.4;
  ctx.globalAlpha=1-u*u;
  arcBlade(r+15,78,a,a+3.7,c+'66');
  arcBlade(r,38,a,a+3.45,c);
  arcBlade(r,14,a+.05,a+3.2,'#fff7d3');
  arcBlade(r+24,4,a-.15,a+2.85,c);
  if(k===2) arcBlade(r*.8,11,a+2,a+5,'#ffb78c');
}
function paintEffect(f){
  const u=f.t/f.dur,t=f.t;
  ctx.save();ctx.translate(f.x,f.y);
  if(f.type==='text'){
    const size=(f.crit?46:32)*(1+.3*Math.sin(Math.min(1,u*5)*Math.PI));
    ctx.globalAlpha=Math.min(1,(1-u)*3);
    label(f.text,f.dx*u,-u*111,size,f.hurt?'#ff5e65':f.crit?'#ffdc50':'#fff7ce','italic 900',5);
  }else{
    ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha=1-u;
    if(f.type==='echo') spriteHero(0,0,f.face,f.frame,.48);
    if(['orb','ice','star','moon'].includes(f.type)){
      const dx=f.tx-f.x,dy=f.ty-f.y,moon=f.type==='moon',ice=f.type==='ice';
      const r=moon?56:ice?19:15;
      ctx.globalAlpha=1;
      for(let j=5;j>=0;j--){
        const v=Math.max(0,u-.048*j);
        glow(dx*v,dy*v,r*1.9,r*1.9,f.color,(6-j)*.13);
      }
      ctx.translate(dx*u,dy*u);
      if(ice){
        ctx.rotate(Math.atan2(dy,dx));
        polygon([-98,-11,-85,0,-104,13,-29,18,44,0,-29,-20],'#4bafff');
        polygon([-86,-7,-35,-12,44,0,-39,6],'#edffff');
      }else if(moon){
        ellipse(0,0,r,r,'#b77eff88',true);
        arcBlade(r,26,-.9,3.76,'#fffad1');
        lightStar(0,0,r*.8,'#ffe5fc',time*3);
      }else{
        if(f.type==='orb') ellipse(0,0,r,r,'#eac3ff',true);
        else ellipse(0,0,r*1.65,r*1.65,'#da8bff',false,2);
        lightStar(0,0,r*2,'#fff0ff',time*4);
        lightStar(0,0,r*1.2,'#ecd4ff',time*4+.8);
      }
    }
    if(f.type==='bullet' || f.type==='shell'){
      const dx=f.tx-f.x,dy=f.ty-f.y,shell=f.type==='shell',len=Math.hypot(dx,dy);
      ctx.rotate(Math.atan2(dy,dx));
      if(!shell && u<.7){
        glow(0,0,56,29,f.color,1-u);
        lightStar(0,0,38*(1-u),'#ffe7ac');
      }
      ctx.translate(len*u,0);ctx.globalAlpha=1;
      const tail=Math.min(len*u,shell?245:f.k===1?309:109),r=shell?17:f.k===1?8:5;
      polygon([-tail,0,-6,-r,9,0,-6,r],f.color);
      polygon([-tail*.85,0,-4,-r*.48,8,0,-4,r*.48],'#fffbea');
      glow(0,0,r*4,r*3,f.color);
      if(shell) glow(-tail*.37,0,tail*.72,r*2,'#ff3d11',.9);
    }
    if(f.type==='slash') drawSlash(f,u);
    if(f.type==='spark'){
      ctx.translate(f.vx*t,f.vy*t+530*t*t);ctx.rotate(Math.atan2(f.vy+t*1060,f.vx));
      ctx.fillStyle=f.color;ctx.fillRect(-f.r*4,-f.r*.5,f.r*5,f.r);
      ctx.fillStyle='#ffffce';ctx.fillRect(0,0,3,2);
    }
    if(f.type==='burst'){
      const size=f.r*(.55+u);
      glow(0,0,size,size,f.color);
      lightStar(0,0,size*1.3,'#ffeac8',f.angle);lightStar(0,0,size,f.color,f.angle+.58);
    }
    if(f.type==='ring'){
      const r=f.r*(.3+.7*Math.sqrt(u));
      ellipse(0,0,r,r*.35,f.color,false,8*(1-u));
      ellipse(0,0,r*.87,r*.3,'#fffaff');
    }
    if(f.type==='meteor'){
      glow(0,-370,305,918,'#ffb230');
      for(let i=-3;i<=3;i++){
        ctx.save();
        ctx.translate(i*88,i%2*16);
        ctx.rotate(-.067*i);
        const h=900*(1-u*.63);
        polygon([0,0,-23,-132,-32,-h,32,-h,23,-132],'#ff9b17');
        polygon([0,0,-12,-123,-12,-h,12,-h,12,-123],'#fff5a9');
        ctx.restore();
      }
      ctx.globalAlpha*=.7;
      lightStar(0,-47,315,'#ffffc6',0);
    }
  }
  ctx.restore();
}
function drawLoot(){
  const b=game;
  if(b.cleared!==1) return;
  if(b.transition<1.4){
    ctx.fillStyle='rgba(13,5,24,'+.32*Math.min(1,b.transition*5)+')';
    ctx.fillRect(0,0,W,H);
  }
  b.drops.forEach((drop,i)=>{
    const color=colors[drop.q],t=Math.max(0,b.transition-.11*i);
    const u=clamp(t*1.8,0,1),flame=Math.max(0,1-t*.8);
    const x=b.core.x+(lootX(i)-b.core.x)*u,y=courtY()-Math.sin(u*Math.PI)*204;
    if(t===0) return;
    ctx.save();
    ctx.globalCompositeOperation='lighter';
    glow(x,y-7,137,34,color,.94);
    const h=(drop.q>=2?516:251)*(1+flame*.55),w=51+28*flame;
    const g=ctx.createLinearGradient(x,y,x,y-h);
    g.addColorStop(0,color);g.addColorStop(.32,color+'85');g.addColorStop(1,color+'00');
    polygon([x-w*.6,y,x-w,y-h,x+w,y-h,x+w*.6,y],g);
    for(let j=0;j<5;j++){
      const dx=(j-2)*w*.52;
      ctx.fillStyle=g;ctx.fillRect(x+dx,y-h,3+j%2*3,h);
    }
    ctx.globalAlpha=.65+flame*.35;
    for(let j=0;j<24;j++){
      const d=(dust[j].x+t*.55)%1;
      lightStar(x+(dust[j].y-.5)*165,y-d*236,dust[j].r*2.5*Math.sin(d*Math.PI),j%2?'#ffffc7':color,j);
    }
    lightStar(x,y-29,67+flame*134,color);
    ctx.restore();
    const it=items[drop.id];
    const yy=y-65+Math.sin(time*4)*4;
    ctx.fillStyle=color;ctx.fillRect(x-35,yy-35,70,70);
    drawTile(it.icon,x-32,yy-32,64);
    label(it.name,x,yy-64,20,color,'bold',5);
    label(tiers[drop.q]+' · '+drop.label,x,y+23,18,color);
  });
}
const setAtlasEdges=[
  [[0,218,411,628,837,1040,1254],[0,207,415,624,830,1034,1254]],
  [[0,211,414,625,838,1041,1254],[0,206,414,624,832,1040,1254]],
  [[0,225,404,621,840,1040,1254],[0,207,415,623,831,1030,1254]],
  [[0,211,414,624,838,1043,1254],[0,208,417,625,834,1041,1254]],
  [[0,256,512,768,1024,1280,1536],[0,252,510,763,1024]]
];
function atlasFrame(n){
  if(n>=40 && n<100){
    const i=n-40;
    return {sheet:'grimoire',x:(i%4+.012)/4,y:(Math.floor(i/4)+.012)/4,w:.244,h:.244};
  }
  if(n<100){
    const i=n-30,row=Math.floor(i/3),ys=[0,417,813,1254];
    return {sheet:'arsenal',x:((i%3)*418+4)/1254,y:(ys[row]+4)/1254,w:410/1254,h:(ys[row+1]-ys[row]-8)/1254};
  }
  const page=Math.floor((n-100)/36),i=(n-100)%36,r=Math.floor(i/6),col=i%6;
  const [xs,ys]=setAtlasEdges[page],width=xs[6],height=ys[ys.length-1];
  return {sheet:'suits'+page,x:(xs[col]+1)/width,y:(ys[r]+1)/height,
    w:(xs[col+1]-xs[col]-2)/width,h:(ys[r+1]-ys[r]-2)/height};
}
function drawTile(n,x,y,s){
  if(n>=30){
    const f=atlasFrame(n),img=art[f.sheet];
    if(img) return ctx.drawImage(img,img.width*f.x,img.height*f.y,img.width*f.w,img.height*f.h,x,y,s,s);
    n=n>=100?slotIcon[(n-100)%12+1]:20;
  }
  if(n<16) ctx.drawImage(art.icons,(n%4)*313.5+2,Math.floor(n/4)*313.5+2,309,309,x,y,s,s);
  else{
    const row=Math.floor((n-16)/3);
    ctx.drawImage(art.gear,((n-16)%3)*418+2,[2,402,801][row],414,[396,394,449][row],x,y,s,s);
  }
}
function draw(){
  const b=game,p=b.player;
  ctx.save();
  if(profile.shake && b.shake>0){
    const s=b.shake;
    ctx.translate((Math.random()-.5)*s,(Math.random()-.5)*s);
  }
  paintArena();
  paintCore();
  const depth=e=>e.y+(e===p?32:0);
  const list=[...b.enemies,p].sort((a,b)=>depth(a)-depth(b));
  list.forEach(e=>e===p?paintHero(p):paintEnemy(e));
  for(const fx of b.fx) paintEffect(fx);
  drawLoot();
  if(b.combo>1){
    const x=W-149;
    label(b.combo,x,H*.32,67+Math.max(0,b.streak-2.15)*121,'#ffd36e','italic 900',7);
    label('COMBO',x,H*.32+44,25,'#fff0c3','italic 900',4);
  }
  if(b.white>0 || b.red>0){
    ctx.globalAlpha=b.white||b.red;
    ctx.fillStyle=b.white>0?'#fff2cc':'#ff1f35';ctx.fillRect(0,0,W,H);
  }
  ctx.restore();
}
