'use strict';
// 每块部件的图集坐标、枢轴和绘制比例。关节都用角色朝右时的局部坐标。
const actorAtlas={blade:'runner',gunner:'marksman',mage:'sorceress'};
const actorParts={
  blade:{
    body:[250,8,367,423,344,393,.232],
    upper:[1282,52,193,143,1422,110,.234],
    lower:[1130,107,180,166,1292,151,.229],
    sword:[670,158,540,276,1150,225,.231],
    fist:[1080,434,307,198,1131,522,.252],
    thigh:[742,716,301,266,822,784,.254],
    shin:[1207,670,147,269,1299,732,.254],
    foot:[1207,906,200,94,1261,920,.248],
    scarf:[36,435,788,328,788,523,.20],
    coat:[77,721,532,286,557,745,.201],
    pauldron:[261,117,188,145,344,393,.232]
  },
  gunner:{
    body:[97,3,290,440,271,407,.228],
    upper:[487,115,378,171,559,204,.158],
    pistol:[933,93,579,180,971,208,.145],
    scarf:[33,449,686,238,675,495,.179],
    coat:[744,295,659,490,1356,331,.176],
    thigh:[136,700,337,321,232,785,.221],
    shin:[651,665,150,357,726,735,.201],
    foot:[1038,827,299,172,1112,869,.15]
  },
  mage:{
    body:[167,4,250,436,307,394,.23],
    hair:[463,27,522,431,917,78,.258],
    cast:[1088,30,407,255,1133,106,.222],
    grip:[1108,284,337,268,1152,325,.22],
    dress:[6,445,569,572,321,483,.206],
    train:[531,457,614,409,1103,493,.212],
    staff:[598,816,820,191,952,914,.244]
  }
};
const limbCache=new Map();
// 相邻部件的矩形会覆盖彼此的角，初始化时沿两者之间的空隙裁切一次。
const silhouettes={
  bladescarf:[[36,435],[824,435],[824,712],[328,712],[328,763],[36,763]],
  bladecoat:[[77,780],[307,780],[307,721],[609,721],[609,1007],[77,1007]],
  bladepauldron:[[261,117],[414,117],[449,168],[446,207],[396,248],[319,238],[261,236]],
  gunnerscarf:[[33,449],[719,449],[719,600],[600,600],[600,687],[33,687]],
  gunnercoat:[[744,295],[1403,295],[1403,785],[829,785],[829,660],[744,660]],
  magegrip:[[1108,284],[1445,284],[1445,552],[1140,552],[1140,444],[1108,444]],
  magestaff:[[598,865],[1050,865],[1050,816],[1418,816],[1418,1007],[598,1007]],
  magedress:[[6,445],[575,445],[575,651],[511,714],[575,832],[575,1017],[6,1017]],
  magetrain:[[531,457],[1145,457],[1145,866],[611,866],[531,756]]
};
function drawPart(c,job,part,x,y,angle,far=false){
  const [sx,sy,w,h,ax,ay,s]=actorParts[job][part];
  const sheet=art[actorAtlas[job]];
  c.save();c.translate(x,y);c.rotate(angle);
  const mask=silhouettes[job+part];
  if(far || mask){
    // 远侧肢体只做一次背光处理，避免移动端逐帧使用滤镜。
    const key=job+part+(far?'-far':'');
    if(!limbCache.has(key)){
      const layer=document.createElement('canvas');
      layer.width=w;layer.height=h;
      const l=layer.getContext('2d');
      if(mask){
        l.beginPath();
        for(const [px,py] of mask) l.lineTo(px-sx,py-sy);
        l.closePath();l.clip();
      }
      l.drawImage(sheet,sx,sy,w,h,0,0,w,h);
      if(far){
        l.globalCompositeOperation='source-atop';
        l.fillStyle='#150e3542';l.fillRect(0,0,w,h);
      }
      limbCache.set(key,layer);
    }
    c.drawImage(limbCache.get(key),(sx-ax)*s,(sy-ay)*s,w*s,h*s);
  }else c.drawImage(sheet,sx,sy,w,h,(sx-ax)*s,(sy-ay)*s,w*s,h*s);
  c.restore();
}
function easeBand(x,lo,hi){
  const t=clamp((x-lo)/(hi-lo),0,1);
  return t*t*(3-2*t);
}
function mixPose(a,b,t){
  const out={};
  for(const key in b){
    let delta=b[key]-a[key];
    if((key==='sword' || key==='upper' || key==='lower') && Math.abs(delta)>Math.PI){
      delta-=Math.sign(delta)*TAU;
    }
    out[key]=a[key]+delta*t;
  }
  return out;
}
function joint(x,y,angle,dx,dy=0){
  return {x:x+dx*Math.cos(angle)-dy*Math.sin(angle),y:y+dx*Math.sin(angle)+dy*Math.cos(angle)};
}
// 关键姿势按出招时间采样，起手、命中、收招都用秒计，在不同刷新率下保持同一节奏。
function motionTrack(t,keys){
  let i=1;
  while(i<keys.length-1 && t>keys[i][0]) i++;
  const left=keys[i-1],right=keys[i],f=easeBand(t,left[0],right[0]);
  return left.slice(1).map((v,j)=>v+(right[j+1]-v)*f);
}
// 支撑脚按地速向后移动，腾空脚先抬跟再前摆，脚踝高度与鞋底转角联动。
function footTarget(t,pace,cycle){
  const support=.54-.158*pace, reach=cycle*support*.5;
  const toe=.24+.43*pace,heel=-.12-.105*pace;
  let x,angle,lift=0;
  if(t<support){
    const u=t/support;
    x=reach-cycle*t;
    angle=heel*(1-easeBand(u,0,.24))+toe*easeBand(u,.64,1);
  }else{
    const u=(t-support)/(1-support);
    const forward=easeBand(u,0,1);
    const arc=Math.sin(Math.PI*u);
    x=(2*forward-1)*reach-(1-support)*cycle*u*(1-u)*(1-2*u)
      -13*pace*arc*Math.sin(TAU*u);
    lift=(9+22*pace)*arc*arc;
    angle=toe+.53*pace*arc-(toe-heel+.28*pace)*easeBand(u,.32,.86)
      +.28*pace*easeBand(u,.86,1);
  }
  const height=17.6*Math.cos(angle)+Math.sin(angle)*(angle>0?30:-10);
  return {x,y:-height-lift,angle};
}
function actorLeg(c,job,v,far){
  const sign=far?1:-1;
  const foot=footTarget((v.stride+(far?.5:0))%1,v.pace,v.cycle);
  const footX=(far?v.front:-v.rear)*(1-v.gait)+foot.x*v.direction*v.gait;
  const footY=-17.6+(foot.y+17.6)*v.gait-(far?v.knee:0);
  const hipX=v.shift+sign*6,hipY=-107+v.drop;
  const dx=footX-hipX,dy=footY-hipY;
  const upper=53.2,lower=48.7,reach=Math.hypot(dx,dy),limit=upper+lower-2.2;
  const d=reach<=limit?Math.max(5,reach):limit+2.2*(1-Math.exp(-(reach-limit)/2.2));
  const aim=Math.atan2(dy,dx);
  const thigh=aim-Math.acos(clamp((d*d+upper*upper-lower*lower)/(2*d*upper),-1,1));
  const knee=joint(hipX,hipY,thigh,upper),ankle=joint(hipX,hipY,aim,d);
  const shin=Math.atan2(ankle.y-knee.y,ankle.x-knee.x),blade=job==='blade';
  drawPart(c,job,'thigh',hipX,hipY,thigh-(blade?.666:.79),far);
  drawPart(c,job,'foot',ankle.x,ankle.y,foot.angle*v.gait*v.direction+v.knee*.009,far);
  drawPart(c,job,'shin',knee.x,knee.y,shin-(blade?1.77:1.57),far);
}

// 枪手。肩、肘、手腕各自承受短促后坐，手枪的回正略晚于重心。
function gunPose(v,p,a,t,now){
  const gait=v.gait,swing=Math.cos(v.stride*TAU)*gait;
  v.lean=.01+.36*gait;
  v.upper=1.88+.55*gait+.34*swing;
  v.barrel=1.63-.48*gait+.36*swing;
  v.offUpper=1.19-.33*gait-.4*swing;
  v.offBarrel=1.08-.87*gait-.27*swing;
  v.front=32;v.rear=35;
  v.coat=-.44+.42*gait+.056*Math.sin(4*now);
  v.scarf=-.08+.24*gait+.054*Math.cos(5*now);
  if(!a || a.k===4) return;
  const aim=a.aim;
  const pitch=aim?clamp(Math.atan2(aim.y-hitHeights[aim.type]-p.y+169,Math.max(90,Math.abs(aim.x-p.x))),-.42,.43):0;
  const k=a.k;
  v.lean=.096+.11*gait;
  if(k===0){
    // 连按时保持瞄准，第三发双手一齐抬起，避免每枪都回到待机。
    v.offUpper=pitch+.08;
    v.offBarrel=pitch-.012;
    const phase=p.chain+clamp(t/skills[0][4],0,1);
    const ready=.23+.77*easeBand(phase,1.03,1.95)*(1-easeBand(phase,2.42,3));
    v.upper=1.74*(1-ready)+(.22+pitch)*ready;
    v.barrel=1.47*(1-ready)+pitch*ready;
    v.drop+=1.8+3*ready;
    v.lean+=.025*Math.sin(phase*TAU);
  }else if(k===1){
    // 贯穿弹采用压低重心的前跨姿势。
    const lunge=1-easeBand(t,.31,.47);
    v.shift=17*lunge;v.drop=23*lunge;v.front=59;v.rear=47;
    v.lean=.27*lunge;
    v.upper=1.45+.62*lunge;
    v.barrel=1.01+.4*lunge;
    v.offUpper=pitch-.12;
    v.offBarrel=pitch-.09;
  }else if(k===2){
    const sweep=Math.sin(t*9.6);
    v.front=54;v.rear=55;
    v.drop=12-3*Math.cos(t*15);
    v.shift=6*sweep;v.lean=.105+.07*sweep;
    v.upper=pitch+.22+.13*sweep;v.barrel=pitch+.045+.12*sweep;
    v.offUpper=pitch-.13-.13*sweep;v.offBarrel=pitch-.045-.12*sweep;
  }else{
    [v.lean,v.upper,v.barrel,v.offUpper,v.offBarrel,v.drop,v.shift]=motionTrack(t,[
      [0,.14,1.67,.62,.55,.06,10,0],[.19,-.16,-.56,-.99,-.73,-1.09,4,-6],
      [.53,-.22,-.74,-1.12,-.86,-1.23,7,-9],[.79,-.14,-.32,-.91,-.52,-.9,4,-5],
      [1.12,.09,1.35,.7,.41,.09,4,0]]);
    v.front=46;v.rear=49;
  }
  const fire=p.release;
  if(!fire || fire.k!==k) return;
  const age=now-fire.at;
  const kick=easeBand(age,0,.042)*(1-easeBand(age,.042,k===2?.124:.196))*(k===1?1.35:k===0 && p.chain===2?1.18:1);
  const arm=fire.near?kick:0,other=fire.near?0:kick;
  v.upper+=arm*.18;v.barrel-=arm*.28;
  v.offUpper+=other*.15;v.offBarrel-=other*.26;
  v.shift-=3*kick;v.lean-=.069*kick;v.drop+=2.3*kick;
  v.scarf+=.146*kick;v.coat+=.101*kick;
}
function gunArm(c,shoulder,arm,angle,far){
  const elbow=joint(shoulder.x,shoulder.y,arm,40);
  drawPart(c,'gunner','pistol',elbow.x,elbow.y,angle,far);
  drawPart(c,'gunner','upper',shoulder.x,shoulder.y,arm,far);
  return {...joint(elbow.x,elbow.y,angle,76,-11.25),angle};
}
function drawGunner(c,v){
  const x=v.shift,y=-107+v.drop;
  const near=joint(x,y,v.lean,-22,-45),far=joint(x,y,v.lean,13,-46);
  const neck=joint(x,y,v.lean,-6,-58);
  drawPart(c,'gunner','scarf',neck.x,neck.y,v.scarf);
  drawPart(c,'gunner','coat',x-10,y-2,v.coat);
  actorLeg(c,'gunner',v,true);
  const off=gunArm(c,far,v.offUpper,v.offBarrel,true);
  actorLeg(c,'gunner',v,false);
  drawPart(c,'gunner','body',x,y,v.lean);
  return {off,main:gunArm(c,near,v.upper,v.barrel,false)};
}

// 魔法师。法杖握点固定在手中，发丝、裙摆的运动比躯干稍慢。
function magePose(v,p,a,t,now){
  const g=v.gait,wave=Math.sin(now*3.2);
  v.lift=9+4*wave+13*g;v.lean=.025+.47*g;
  v.grip=1.95+.61*g+.046*wave;
  v.wand=-1.64+1.46*g-.047*wave;
  v.cast=1.07-.7*g-.06*wave;
  v.dress=.025+.56*g+.04*wave;
  v.hair=-.41+.68*g+.085*Math.sin(now*3.4-.7);
  v.train=-.36+.55*g+.076*Math.sin(now*3.2-1.1);
  if(!a || a.k===4) return;
  const k=a.k;
  if(k===0){
    const extension=1-easeBand(t,.18,.34);
    v.cast=.56-.65*extension;
    v.lean=.13+.12*extension+.13*g;
    v.grip=1.42+.46*g;
    v.wand=-1.91-.19*Math.sin(t*13)+.18*g;
  }else if(k===1){
    [v.lean,v.grip,v.wand,v.cast,v.shift]=motionTrack(t,[
      [0,-.05,1.65,-1.55,-.52,-4],[.09,.16,.94,-.45,-.18,6],
      [.18,.055,1.05,-.62,-.35,0],[.24,.24,.74,-.3,-.09,10],[.47,.08,1.45,-1.13,.54,0]]);
  }else{
    const rise=easeBand(t,0,k===2?.21:.32)*(1-easeBand(t,k===2?.58:.71,skills[k][4]));
    v.lift+=rise*(k===2?23:45);
    v.lean=-.15*rise;
    v.grip=1.58-rise*(k===2?2.85:3.44);
    v.wand=-1.64+rise*(k===2?1.76:.19);
    v.cast=.46-rise*(k===2?1.11:1.39);
    v.dress+=rise*.16;
    v.hair+=.29*rise;v.train+=.41*rise;
  }
  const age=now-(p.release?.at??-1);
  const pulse=easeBand(age,0,.045)*(1-easeBand(age,.045,.17));
  v.lean-=pulse*.05;v.wand-=pulse*.11;
  v.cast-=pulse*.075;v.hair+=.11*pulse;
}
function drawMage(c,v){
  const x=v.shift,y=-109+v.drop;
  const back=joint(x,y,v.lean,-10,-65);
  const shoulder=joint(x,y,v.lean,-20,-38),far=joint(x,y,v.lean,9,-38);
  const hand=joint(shoulder.x,shoulder.y,v.grip,55,3);
  drawPart(c,'mage','hair',back.x,back.y,v.hair);
  drawPart(c,'mage','train',x-6,y-2,v.train);
  drawPart(c,'mage','dress',x,y,v.dress);
  drawPart(c,'mage','cast',far.x,far.y,v.cast);
  drawPart(c,'mage','body',x,y,v.lean);
  drawPart(c,'mage','staff',hand.x,hand.y,v.wand);
  drawPart(c,'mage','grip',shoulder.x,shoulder.y,v.grip);
  return {main:joint(hand.x,hand.y,v.wand,96,-1),off:joint(far.x,far.y,v.cast,75,-7)};
}

// 剑士。每组关键帧依次为时间、腰部倾角、上臂、前臂、剑刃、下蹲量、前移量。
// 三段连斩分别下劈、上挑、重斩，命中点仍然由战斗逻辑控制。
const cuts=[
  [[0,-.34,1.57,.68,.46,0,0],[.074,-.54,-.33,-1.3,-2.12,5,-5],
   [.128,.05,.12,-.12,-.05,12,12],[.192,.18,.69,.6,.73,22,19],[.34,-.16,1.31,.76,.32,6,3]],
  [[0,-.16,1.31,.76,.32,6,3],[.068,.18,1.37,1.04,.98,22,2],
   [.128,.015,.28,.05,.02,9,13],[.2,-.37,-.28,-.98,-1.1,-3,8],[.34,-.42,.06,-.61,-.87,0,0]],
  [[0,-.42,.06,-.61,-.87,0,0],[.08,-.54,-.89,-1.51,-2.44,4,-6],
   [.128,.07,-.08,-.2,-.1,14,13],[.201,.26,.83,.64,.55,28,22],[.34,-.14,1.23,.59,.34,9,5]]
];
const thrust=[
  [0,.03,2.1,1.34,.86,12,0],[.095,.34,2.34,1.71,.24,20,-6],
  [.16,.21,.14,-.02,-.12,15,20],[.233,.1,.71,.54,.03,18,5],
  [.29,.24,.31,.17,.015,18,24],[.47,-.18,1.31,.48,.37,7,4]];
const judgement=[
  [0,.17,1.47,.67,.52,14,5],[.21,-.6,-.67,-1.26,-2.57,1,-3],
  [.42,-.52,-.84,-1.48,-2.37,6,0],[.5,.16,.08,.04,.17,19,16],
  [.63,.25,.72,.58,.72,28,22],[.81,.2,.96,.63,.54,21,18],[1.12,-.35,1.7,.74,.46,1,0]];
function bladePose(v,p,a,t,now){
  const g=v.gait,breath=Math.sin(now*3.9),swing=Math.cos(v.stride*TAU-.21);
  v.lean=-.38+.39*g+.014*breath;
  v.upper=1.65+1.02*g-.075*swing*g;
  v.lower=.66+1.99*g-.14*swing*g;
  v.sword=.52+2.19*g-.14*swing*g+.035*breath;
  v.guard=1.19-1.01*g+.49*swing*g;
  v.scarf=-.12+.13*g+.069*Math.cos(now*5.1);
  v.coat=-.53+.69*g+.075*Math.sin(now*4.5-.81);
  if(!a || a.k===4) return;
  const k=a.k;
  if(k===2){
    const phase=t*Math.PI/.13,arc=Math.sin(phase-Math.PI*.5);
    v.lean=.04-.18*arc;
    v.upper=.64+.64*arc;v.lower=.2+.91*arc;v.sword=.07+1.24*arc;
    v.drop=12+6*arc;v.shift=8*Math.sin(phase);
    v.lift=Math.sin(t/skills[k][4]*Math.PI)*18;
  }else{
    [v.lean,v.upper,v.lower,v.sword,v.drop,v.shift]=motionTrack(t,k===0?cuts[p.chain]:k===1?thrust:judgement);
    if(k===3){
      v.lift=125*Math.sin(clamp(t/.505,0,1)*Math.PI);
      v.knee=.44*v.lift;
    }
  }
  const lunge=clamp(v.drop/20,0,1);
  v.guard=.38-.23*lunge;
  v.front=38+20*lunge;
  v.rear=35+23*lunge;
  v.scarf+=.14*lunge;v.coat+=.37*lunge;
}
function drawBlade(c,v){
  const x=v.shift,y=-109+v.drop;
  const shoulder=joint(x,y,v.lean,2,-46),far=joint(x,y,v.lean,23,-42);
  const neck=joint(x,y,v.lean,19,-58);
  const elbow=joint(shoulder.x,shoulder.y,v.upper,32);
  const grip=joint(elbow.x,elbow.y,v.lower,36);
  drawPart(c,'blade','scarf',neck.x,neck.y,v.scarf);
  actorLeg(c,'blade',v,true);
  drawPart(c,'blade','fist',far.x,far.y,v.guard,true);
  actorLeg(c,'blade',v,false);
  drawPart(c,'blade','coat',x-8,y+2,v.coat);
  drawPart(c,'blade','body',x,y,v.lean);
  drawPart(c,'blade','upper',shoulder.x,shoulder.y,v.upper-2.83);
  drawPart(c,'blade','pauldron',x,y,v.lean);
  drawPart(c,'blade','lower',elbow.x,elbow.y,v.lower-2.69);
  drawPart(c,'blade','sword',grip.x,grip.y,v.sword-2.745);
  return {main:joint(grip.x,grip.y,v.sword,119)};
}

function poseAt(job,p,now){
  const a=p.attack,t=a?.t||0,phase=p.stride*TAU,pace=p.pace||0;
  const gait=p.run && (!a || !a.k)?1:0;
  const v={shift:0,lift:0,lean:0,gait,pace,cycle:p.cycle||90,stride:p.stride,knee:0,
    direction:p.vx*p.face<-8?-1:1,front:34,rear:35,
    drop:gait?5*pace+(1+3.5*pace)*Math.cos(phase*2-2.05):1.35*Math.cos(now*3.9)};
  if(job==='gunner') gunPose(v,p,a,t,now);
  else if(job==='mage') magePose(v,p,a,t,now);
  else bladePose(v,p,a,t,now);
  if(job!=='mage' && !gait && (!a || (job==='gunner' && a.k===0))) v.drop-=6;
  if(p.stun>0 || p.hp===0){
    v.lean-=.29;v.drop+=13;v.shift-=7;
  }else if(a?.k===4){
    v.lean+=.37;v.drop+=24;v.front=56;v.rear=55;
    if(job==='mage'){v.lean+=.16;v.lift+=25;v.train+=.63;v.dress+=.63;v.hair+=.52;}
    else{v.coat+=.64;v.scarf+=.33;}
  }
  return v;
}
function animateActor(job,p,now){
  const a=p.attack;
  const key=p.hp===0?'dead':p.stun>0?'hurt':a??(p.run?'run':'idle');
  const state=p.motion??={};
  const target=poseAt(job,p,now);
  // 边走边打时，脚步与出枪分别过渡，换向不打断射击。
  const step=Math.min(.05,Math.max(0,now-(state.last??now)));
  state.last=now;
  const goal=target.gait;
  state.gait=clamp((state.gait??goal)+step*(goal?10:-12),0,1);
  target.gait=easeBand(state.gait,0,1);
  if(state.key!==key){
    state.from=state.current;
    state.key=key;state.start=now;
    state.duration=a?Math.min(.106,rangedActions()?.[a.k]?.[1]?.[0]??.063):key==='hurt'?.066:.137;
  }
  const f=easeBand(a?a.t:now-state.start,0,state.duration);
  const v=state.from && f<1?mixPose(state.from,target,f):target;
  // 步相在 0 和 1 处相接，切换动作时不能跨周期反向插值。
  v.stride=p.stride;
  v.gait=target.gait;
  state.current=v;
  return v;
}
function actorModel(c,job,v){
  c.save();
  c.translate(0,-v.lift);
  const result=job==='mage'?drawMage(c,v):job==='gunner'?drawGunner(c,v):drawBlade(c,v);
  c.restore();
  return result;
}
function muzzleFlash(tip,age,scale,color){
  if(age<0 || age>=.11) return;
  const u=age/.11,s=scale*(1-u*.72);
  ctx.save();ctx.translate(tip.x,tip.y);ctx.rotate(tip.angle);
  ctx.scale(s,s);ctx.globalAlpha=1-u*u;ctx.globalCompositeOperation='lighter';
  glow(2,0,47,28,color,.9);
  polygon([-4,-3,10,-10,7,-21,22,-6,53,0,20,5,9,15,10,6,-4,3],color);
  polygon([-3,0,5,-6,13,-3,35,0,8,5],'#fffee0');
  ctx.restore();
}
function paintActor(p){
  const job=profile.heroId,v=animateActor(job,p,time),a=p.attack,fire=p.release;
  ctx.save();
  ctx.translate(p.x,p.y);ctx.scale(p.face,1);
  if(p.inv>0 && !a) glow(0,-103,83,123,'#95f7ff',.38);
  if(a?.k===4){
    if(job==='mage') sigil(0,0,'#9d63ff',112);
    ctx.globalAlpha=.68;
  }
  const {main,off}=actorModel(ctx,job,v);
  ctx.translate(0,-v.lift);
  if(job==='blade'){
    const shine=5+3*Math.sin(time*4.5);
    glow(main.x,main.y,shine*3,shine*2,'#fc5928',.31);
    lightStar(main.x,main.y,shine,'#ffe3ae',time*.45);
  }else{
    const end=fire?.near?main:off;
    if(fire && !fire.origin){
      // 出膛时记录一次世界坐标，手腕的后坐与后续移动不会拖动已离手的弹道。
      fire.origin={x:p.x+p.face*end.x,y:p.y-v.lift+end.y};
    }
    if(job==='gunner' && fire){
      const age=time-fire.at;
      muzzleFlash(end,age,fire.k===1?1.42:1,gunActions[fire.k][2]);
      if(fire.k===3) muzzleFlash(end===off?main:off,age,1,'#ffb443');
    }
    if(job==='mage'){
      const power=(a?1.45:1)+.14*Math.sin(time*5.2);
      glow(main.x,main.y,29*power,33*power,'#c461ff',.7);
      lightStar(main.x,main.y,8*power,'#fff6ff',time*1.6);
      if(a && a.k<2) glow(off.x,off.y,27,27,magicActions[a.k][2],.8);
    }
  }
  ctx.restore();
}
