'use strict';
// 每块部件的图集坐标、枢轴和绘制比例。关节都用角色朝右时的局部坐标。
const actorAtlas={blade:'vanguard',gunner:'marksman',mage:'sorceress'};
const actorParts={
  blade:{
    body:[90,344,840,1016,585,1282,.074],
    head:[284,8,578,475,560,385,.074],
    pauldron:[98,480,425,440,585,1282,.074],
    upper:[1282,52,193,143,1422,110,.234,'runner'],
    lower:[1130,107,180,166,1292,151,.229,'runner'],
    sword:[670,158,540,276,1150,225,.271,'runner'],
    fist:[1080,434,307,198,1131,522,.244,'runner'],
    thigh:[742,716,301,266,822,784,.269,'runner'],
    shin:[1207,670,147,269,1299,732,.269,'runner'],
    foot:[1207,906,200,94,1261,920,.248,'runner'],
    scarf:[36,435,788,328,788,523,.20,'runner'],
    coat:[77,721,532,286,557,745,.201,'runner']
  },
  gunner:{
    body:[97,3,290,440,271,407,.228],
    upper:[487,115,378,171,559,204,.153],
    pistol:[933,93,579,180,971,208,.145],
    scarf:[33,449,686,238,675,495,.179],
    coat:[744,295,659,490,1356,331,.176],
    thigh:[136,700,337,321,232,785,.227],
    shin:[651,665,150,357,726,735,.213],
    foot:[1038,827,299,172,1112,869,.15]
  },
  mage:{
    body:[167,4,250,436,307,394,.23],
    head:[167,4,216,188,307,394,.23],
    hair:[463,27,522,431,917,78,.258],
    cast:[1088,30,407,255,1133,106,.222],
    grip:[1108,284,337,268,1152,325,.22],
    dress:[6,445,569,572,321,483,.216],
    train:[531,457,614,409,1103,493,.212],
    staff:[598,816,820,191,952,914,.244]
  }
};
const limbCache=new Map();
// 相邻部件的矩形会覆盖彼此的角，初始化时沿两者之间的空隙裁切一次。
const silhouettes={
  bladescarf:[[36,435],[824,435],[824,712],[328,712],[328,763],[36,763]],
  bladecoat:[[77,780],[307,780],[307,721],[609,721],[609,1007],[77,1007]],
  bladebody:[[90,448],[416,448],[483,443],[518,374],[558,353],[621,397],[667,439],[676,480],[929,480],[929,1360],[90,1360]],
  bladehead:[[284,8],[862,8],[862,482],[687,482],[621,452],[555,416],[511,431],[493,458],[417,444],[284,443]],
  bladepauldron:[[98,480],[359,493],[431,536],[507,626],[512,731],[447,798],[386,821],[281,865],[154,863],[98,852]],
  gunnerscarf:[[33,449],[719,449],[719,600],[600,600],[600,687],[33,687]],
  gunnercoat:[[744,295],[1403,295],[1403,785],[829,785],[829,660],[744,660]],
  magegrip:[[1108,284],[1445,284],[1445,552],[1140,552],[1140,444],[1108,444]],
  magestaff:[[598,865],[1050,865],[1050,816],[1418,816],[1418,1007],[598,1007]],
  magedress:[[6,445],[575,445],[575,651],[511,714],[575,832],[575,1017],[6,1017]],
  magetrain:[[531,457],[1145,457],[1145,866],[611,866],[531,756]]
};
function drawPart(c,job,part,x,y,angle,far=false){
  const [sx,sy,w,h,ax,ay,s,atlas=actorAtlas[job]]=actorParts[job][part];
  const sheet=art[atlas];
  c.save();c.translate(x,y);c.rotate(angle);
  const mask=silhouettes[job+part];
  if(far || mask){
    // 远侧肢体只做一次背光处理，避免移动端逐帧使用滤镜。
    const key=job+part+(far?'-far':'');
    if(!limbCache.has(key)){
      const layer=document.createElement('canvas');
      // 高分辨率半身图只在首次切分时缩小，减少旋转时的发丝闪烁和手机显存占用。
      const density=atlas==='vanguard'?s*4:1;
      layer.width=Math.ceil(w*density);layer.height=Math.ceil(h*density);
      const l=layer.getContext('2d');
      l.imageSmoothingQuality='high';
      l.scale(layer.width/w,layer.height/h);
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
    if((key==='sword' || key==='wand' || key==='upper' || key==='lower') && Math.abs(delta)>Math.PI){
      delta-=Math.round(delta/TAU)*TAU;
    }
    out[key]=a[key]+delta*t;
  }
  return out;
}
function joint(x,y,angle,dx,dy=0){
  return {x:x+dx*Math.cos(angle)-dy*Math.sin(angle),y:y+dx*Math.sin(angle)+dy*Math.cos(angle)};
}
// 同向动作在关键帧之间保持速度，只有蓄力、反向和收势时减速到零。
function keySpeed(keys,i,j){
  if(!i || i===keys.length-1) return 0;
  const prev=keys[i-1],at=keys[i],next=keys[i+1];
  const enter=(at[j]-prev[j])/(at[0]-prev[0]),exit=(next[j]-at[j])/(next[0]-at[0]);
  return enter*exit>0?2*enter*exit/(enter+exit):0;
}
function motionTrack(t,keys){
  let i=1;
  while(i<keys.length-1 && t>keys[i][0]) i++;
  const left=keys[i-1],right=keys[i],dt=right[0]-left[0],u=clamp((t-left[0])/dt,0,1);
  const f=u*u*(3-2*u),a=u*(1-u)*(1-u)*dt,b=u*u*(u-1)*dt;
  return left.slice(1).map((v,j)=>v+(right[j+1]-v)*f+a*keySpeed(keys,i-1,j+1)+b*keySpeed(keys,i,j+1));
}
// 支撑脚按地速向后移动，腾空脚先抬跟再前摆，脚踝高度与鞋底转角联动。
function footTarget(t,pace,cycle){
  const support=.55-.128*pace, reach=cycle*support*.5;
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
    lift=(8+17*pace)*arc*arc;
    angle=toe+.53*pace*arc-(toe-heel+.28*pace)*easeBand(u,.32,.86)
      +.28*pace*easeBand(u,.86,1);
  }
  const height=17.6*Math.cos(angle)+Math.sin(angle)*(angle>0?30:-10);
  return {x,y:-height-lift,angle};
}
// 站立时使用完整的直腿轮廓。腰线与上半身对齐，脚底不跟随呼吸上下移动。
const standFrames={
  blade:[66,61,400,783,257,.214],
  gunner:[562,55,402,793,748,.219],
  mage:[984,5,750,851,1386,.175]
};
function standingLegs(c,job,x,y){
  const [sx,sy,w,h,belt,scale]=standFrames[job];
  c.drawImage(art.stance,sx,sy,w,h,x+(sx-belt)*scale,y,w*scale,-y);
}
function actorLeg(c,job,v,far){
  if(art.stance && v.upright>.72){
    if(far) standingLegs(c,job,v.shift,-109+v.drop);
    return;
  }
  const sign=far?1:-1;
  const foot=footTarget((v.stride+(far?.5:0))%1,v.pace,v.cycle);
  const footX=(far?v.front:-v.rear)*(1-v.gait)+foot.x*v.direction*v.gait;
  const footY=-17.6+(foot.y+17.6)*v.gait-(far?v.knee:0);
  const hipX=v.shift+sign*8,hipY=-107+v.drop;
  const dx=footX-hipX,dy=footY-hipY;
  const upper=56.4,lower=51.6,reach=Math.hypot(dx,dy),limit=upper+lower-.14;
  const d=reach<=limit?Math.max(5,reach):limit+.14*(1-Math.exp(-(reach-limit)/.14));
  const aim=Math.atan2(dy,dx);
  const thigh=aim-Math.acos(clamp((d*d+upper*upper-lower*lower)/(2*d*upper),-1,1));
  const knee=joint(hipX,hipY,thigh,upper),ankle=joint(hipX,hipY,aim,d);
  const shin=Math.atan2(ankle.y-knee.y,ankle.x-knee.x),blade=job==='blade';
  c.save();c.translate(hipX,hipY);c.rotate(thigh);
  c.scale(1,blade?.95:.84);
  drawPart(c,job,'thigh',0,0,blade?-.666:-.745,far);
  c.restore();
  drawPart(c,job,'foot',ankle.x,ankle.y,foot.angle*v.gait*v.direction+v.knee*.009,far);
  drawPart(c,job,'shin',knee.x,knee.y,shin-(blade?1.77:1.57),far);
}

// 枪手。肩、肘、手腕各自承受短促后坐，手枪的回正略晚于重心。
function gunPose(v,p,a,t,now){
  const gait=v.gait,swing=Math.cos(v.stride*TAU)*gait;
  v.lean=-.095+.29*gait;
  v.upper=1.91+.66*gait+.24*swing;
  v.barrel=1.79+.47*gait+.19*swing;
  v.offUpper=1.15-.43*gait-.32*swing;
  v.offBarrel=1.28-1.59*gait-.16*swing;
  v.front=37;v.rear=43;v.shift=-3;
  v.coat=-.44+.42*gait+.056*Math.sin(4*now);
  v.scarf=-.08+.24*gait+.054*Math.cos(5*now);
  if(!a || a.k===4) return;
  const k=a.k,aim=a.aim;
  const pitch=aim?clamp(Math.atan2(aim.y-hitHeights[aim.type]-p.y+176,Math.max(115,Math.abs(aim.x-p.x))),-.37,.37):0;
  if(k===0){
    // 第一枪单手平举，第二枪把副枪提到腰侧，第三枪双枪错肩。连射期间不反复收臂。
    const phase=p.chain+clamp(t/skills[0][4],0,1);
    const raise=easeBand(phase,1.27,2.03),release=easeBand(phase,2.62,3);
    const ready=raise*(1-release);
    v.lean=-.067+.116*gait+.055*ready;
    v.upper=1.99*(1-ready)+(.24+pitch)*ready;
    v.barrel=1.7*(1-ready)+(.056+pitch)*ready;
    v.offUpper=pitch-.036-.165*ready;
    v.offBarrel=pitch-.028-.072*ready;
    v.front=37+16*ready;
    v.rear=43+4*ready;
    v.shift=-3+7*ready;
    v.drop+=8*ready*(1-gait);
  }else if(k===1){
    // 前跨压枪，两次击发之间保持枪口朝向目标，后手向后展开。
    const advance=easeBand(t,0,.086)*(1-easeBand(t,.302,.47));
    v.shift=23*advance;v.drop=-9+10*advance;
    v.front=49+34*advance;v.rear=44;
    v.lean=-.044+.164*advance;
    v.upper=1.86+.64*advance;v.barrel=1.68+.43*advance;
    v.offUpper=pitch-.1;v.offBarrel=pitch-.059;
    v.scarf+=.28*advance;v.coat+=.32*advance;
  }else if(k===2){
    // 两把枪一高一低，换重心时靠转肩拉开剪影。
    const sweep=Math.sin(Math.PI*(t-.005)/.13);
    const lock=easeBand(t,0,.08)*(1-easeBand(t,.64,.82));
    v.front=47+16*lock;v.rear=43+12*lock;
    v.drop=-8+10*lock;v.shift=3+6*sweep*lock;
    v.lean=-.05+.067*sweep;
    v.upper=pitch+.32+.115*sweep;v.barrel=pitch+.054+.05*sweep;
    v.offUpper=pitch-.212+.12*sweep;v.offBarrel=pitch-.086-.06*sweep;
    v.coat+=.35*lock;v.scarf+=.17*lock;
  }else{
    [v.lean,v.upper,v.barrel,v.offUpper,v.offBarrel,v.drop,v.shift]=motionTrack(t,[
      [0,.02,1.97,1.5,.94,.46,-5,0],[.13,-.12,.28,-.61,-.47,-.79,-6,-4],
      [.23,-.19,-.49,-.99,-.79,-1.12,-2,-10],[.56,-.24,-.53,-1.06,-.9,-1.24,-3,-11],
      [.75,-.19,-.38,-.83,-.73,-1.08,0,-7],[.97,-.043,.46,.11,.01,-.38,-5,1],
      [1.12,-.095,1.91,1.79,1.15,1.28,-11,-3]]);
    v.front=48;v.rear=51;
  }
  const fire=p.release;
  if(!fire || fire.k!==k) return;
  const age=now-fire.at;
  const kick=easeBand(age,0,.032)*(1-easeBand(age,.032,k===2?.124:.19))*(k===1?1.32:k===0 && p.chain===2?1.16:1);
  const arm=fire.near||k===3?kick:0,other=!fire.near||k===3?kick:0;
  v.upper+=arm*.146;v.barrel-=arm*.238;
  v.offUpper+=other*.086;v.offBarrel-=other*.251;
  v.shift-=2.8*kick;v.lean-=.064*kick;v.drop+=1.2*kick;
  v.scarf+=.143*kick;v.coat+=.071*kick;
}
function gunArm(c,shoulder,arm,angle,far){
  const elbow=joint(shoulder.x,shoulder.y,arm,40);
  drawPart(c,'gunner','pistol',elbow.x,elbow.y,angle,far);
  drawPart(c,'gunner','upper',shoulder.x,shoulder.y,arm,far);
  return {...joint(elbow.x,elbow.y,angle,76,-11.25),angle};
}
function drawGunner(c,v){
  const x=v.shift,y=-107+v.drop+v.breath;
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
  v.lift=12+3.5*wave+12*g;v.lean=-.02+.23*g;
  v.grip=1.95+.61*g+.046*wave;
  v.wand=-1.61-.79*g-.047*wave;
  v.cast=1.07-.7*g-.06*wave;
  v.dress=.025+.49*g+.035*wave;
  v.hair=-.41+.68*g+.085*Math.sin(now*3.4-.7);
  v.train=-.36+.55*g+.076*Math.sin(now*3.2-1.1);
  v.slide=0;
  if(!a || a.k===4) return;
  const k=a.k;
  v.slide=1;
  if(k===0){
    // 掌心起手、翻腕引星，第三段由法杖托起并发射。
    const phase=p.chain+clamp(t/skills[0][4],0,1);
    const [lean,grip,wand,cast,lift,shift]=motionTrack(phase,[
      [0,-.02,1.93,-1.64,.65,0,0],[.22,.075,2.21,-1.95,-.18,6,4],
      [.68,-.06,2.02,-2.28,.19,4,-3],[1.18,-.08,2.42,-2.57,-.58,11,-1],
      [1.59,-.085,2.65,-3.02,-.38,16,-4],[1.91,.018,1.23,-4.91,-.59,16,-2],
      [2.24,.083,.39,-6.42,-.76,12,6],[2.55,.034,.67,-6.72,-.42,8,2],
      [3,-.015,1.93,-7.92,.43,0,0]]);
    v.cast=cast;v.lean=lean+.025*g;v.grip=grip;v.wand=wand;
    v.shift=shift;v.lift+=lift;v.hair+=lift*.011;v.train+=lift*.009;
  }else if(k===1){
    [v.lean,v.grip,v.wand,v.cast,v.shift]=motionTrack(t,[
      [0,-.09,1.86,-1.85,-.84,-5],[.09,.078,.22,-.11,-.58,9],
      [.17,-.046,.48,-.55,-.93,2],[.227,.087,.37,-.02,-.65,11],
      [.319,.06,.56,-.18,-.47,8],[.47,-.03,1.55,-1.37,.19,0]]);
    v.lift+=Math.sin(t/skills[k][4]*Math.PI)*13;
  }else{
    const rise=easeBand(t,0,k===2?.186:.28)*(1-easeBand(t,k===2?.58:.71,skills[k][4]));
    v.lift+=rise*(k===2?29:53);
    v.lean=-(k===2?.065:.13)*rise;
    v.grip=1.83-rise*(k===2?1.97:4.27);
    v.wand=-1.64+rise*(k===2?1.06:.35);
    v.cast=.46-rise*(k===2?.77:1.36);
    v.dress+=rise*.093;
    v.hair+=.31*rise;v.train+=.47*rise;
  }
  const age=now-(p.release?.at??-1);
  const pulse=easeBand(age,0,.045)*(1-easeBand(age,.045,.17));
  v.lean-=pulse*.05;v.wand-=pulse*.11;
  v.cast-=pulse*.075;v.hair+=.11*pulse;
}
function drawMage(c,v){
  const x=v.shift,y=-114+v.drop;
  const back=joint(x,y,v.lean,-10,-65);
  const shoulder=joint(x,y,v.lean,-20,-38),far=joint(x,y,v.lean,9,-38);
  const hand=joint(shoulder.x,shoulder.y,v.grip,55,3);
  const head=joint(x,y,v.lean,-6,-66);
  // 转杖经过头顶时从杖身下端借力，宝石沿大弧绕过面部。
  const gem=joint(hand.x,hand.y,v.wand,96,-1);
  const offset=v.slide*39*(1-easeBand(Math.hypot(gem.x-head.x,gem.y-head.y),22,48));
  const staff=joint(hand.x,hand.y,v.wand,offset);
  drawPart(c,'mage','hair',back.x,back.y,v.hair);
  drawPart(c,'mage','train',x-6,y-2,v.train);
  if(art.stance && v.upright>.72) standingLegs(c,'mage',x,y-4);
  else drawPart(c,'mage','dress',x,y,v.dress);
  drawPart(c,'mage','cast',far.x,far.y,v.cast);
  drawPart(c,'mage','body',x,y,v.lean);
  drawPart(c,'mage','staff',staff.x,staff.y,v.wand);
  drawPart(c,'mage','grip',shoulder.x,shoulder.y,v.grip);
  if(v.grip<-.4) drawPart(c,'mage','head',x,y,v.lean);
  return {main:joint(staff.x,staff.y,v.wand,96,-1),off:joint(far.x,far.y,v.cast,75,-7)};
}

// 剑士依次斜劈、反撩、腾身重斩。腰带动肩，手先走、剑尖随后加速穿过目标。
// 秒、躯干角、上臂角、前臂角、刃角、沉腰、重心前移、前脚位置、转肩量。
const cuts=[
  [[0,-.51,1.33,.95,.54,-13,-1,39,0],
   [.068,-.64,-1.07,-1.71,-2.68,-9,-9,53,-5],
   [.098,-.54,-.69,-.95,-1.46,-5,2,73,2],
   [.128,-.25,-.02,.10,.09,5,18,75,13],
   [.182,-.17,.72,.54,.74,12,27,75,14],
   [.245,-.21,.91,.57,.71,9,23,75,12],
   [.34,-.36,1.14,.59,.60,-1,9,65,5]],
  [[0,-.36,1.14,.59,.60,-1,9,65,5],
   [.063,-.24,1.92,.51,.71,6,-4,65,-6],
   [.10,-.18,1.05,.36,.80,8,11,67,6],
   [.128,-.32,.36,.02,.02,0,13,67,13],
   [.182,-.64,-.41,-1.13,-1.49,-9,-4,60,10],
   [.235,-.71,-.74,-1.43,-2.11,-10,-7,55,6],
   [.34,-.59,-.34,-1.26,-1.76,-8,-4,53,3]],
  [[0,-.59,-.34,-1.26,-1.76,-8,-4,53,3],
   [.073,-.72,-1.17,-2.06,-3.28,-3,-12,61,-5],
   [.099,-.48,-1.02,-1.1,-2.22,1,1,76,4],
   [.128,-.19,-.04,.16,.16,9,24,87,18],
   [.177,-.13,.64,.49,.70,16,34,87,15],
   [.255,-.19,.82,.39,.62,14,31,87,13],
   [.34,-.36,1.13,.6,.47,0,12,70,5]]
];
const thrust=[
  [0,-.41,1.33,.68,.46,-10,0,38,0],
  [.074,-.48,2.58,.66,-.12,-1,-13,56,-8],
  [.117,-.34,2.41,.34,-.19,4,-6,77,-4],
  [.16,-.18,.21,-.01,-.08,9,28,89,15],
  [.199,-.18,.24,.02,-.06,9,28,89,16],
  [.235,-.38,1.89,-.39,.32,2,3,82,3],
  [.292,-.14,-.09,-.18,-.20,11,32,90,18],
  [.354,-.17,.13,-.02,-.12,9,29,90,16],
  [.47,-.45,1.22,.58,.32,-6,5,57,5]];
const judgement=[
  [0,-.33,1.47,.67,.51,6,5,53,0],[.11,-.48,.82,-.85,-1.15,12,0,56,1],
  [.26,-.72,-.96,-1.91,-3.18,-6,-6,49,-6],[.395,-.68,-1.26,-1.85,-3.42,-5,-9,53,-5],
  [.445,-.47,-1.17,-1.08,-2.34,1,3,71,4],[.482,-.14,.18,.12,.12,11,25,91,18],
  [.564,-.08,.71,.51,.65,22,39,91,19],[.75,-.15,.8,.54,.61,17,34,91,15],
  [.89,-.32,.96,.41,.5,3,14,80,9],[1.12,-.51,1.33,.95,.54,-13,-1,39,0]];
function bladePose(v,p,a,t,now){
  const g=v.gait,breath=Math.sin(now*3.9),swing=Math.cos(v.stride*TAU-.21);
  v.lean=-.51+.255*g+.008*breath;
  v.upper=1.33+1.27*g-.14*swing*g;
  v.lower=.95+1.8*g-.12*swing*g;
  v.sword=.545+2.14*g-.095*swing*g+.018*breath;
  v.guard=1.06-.38*g+.36*swing*g;
  v.front=39;v.rear=41;v.shift=-1;v.turn=0;
  v.scarf=-.12+.13*g+.069*Math.cos(now*5.1);
  v.coat=-.53+.69*g+.075*Math.sin(now*4.5-.81);
  if(!a || a.k===4) return;
  const k=a.k;
  if(k===2 && art.whirl && art.hero){
    // 回旋斩最后一帧为低位横扫。由同一姿势起身，避免收招时剑瞬间举回头顶。
    v.lean=.025;v.upper=1.15;v.lower=.56;v.sword=.51;v.turn=9;
    v.front=93;v.rear=69;v.drop=28;v.shift=25;v.guard=1.37;
    v.coat=.12;v.scarf=.15;
    return;
  }else if(k===2){
    const phase=t*Math.PI/.13,arc=-Math.sin(phase),sweep=Math.cos(phase);
    v.lean=-.39+.17*arc;
    v.upper=.28+.93*arc;v.lower=-.29+.93*arc;v.sword=-.36+1.26*arc+.36*sweep;
    v.drop=1+6*arc;v.shift=9+8*arc;v.front=64;v.turn=8+8*sweep*sweep;
    v.lift=Math.sin(t/skills[k][4]*Math.PI)*22;
  }else{
    [v.lean,v.upper,v.lower,v.sword,v.drop,v.shift,v.front,v.turn]=motionTrack(t,k===0?cuts[p.chain]:k===1?thrust:judgement);
    if(k===3){
      v.lift=118*Math.sin(clamp((t-.095)/.401,0,1)*Math.PI);
      v.knee=.44*v.lift;
    }else if(k===0 && p.chain===2){
      v.lift=22*Math.sin(clamp(t/.15,0,1)*Math.PI);
      v.knee=.83*v.lift;
    }
  }
  const weight=clamp((v.front-39)/37,0,1);
  // 空手向后打开平衡身体，出剑时不再向前伸拳。
  v.guard=1.06+1.55*weight+.38*clamp(v.turn/15,0,1);
  v.scarf+=.22*weight;v.coat+=.45*weight;
}
function bladeJoints(v){
  const x=v.shift,y=-109+v.drop+v.breath;
  const shoulder=joint(x,y,v.lean,2+v.turn,-46);
  const elbow=joint(shoulder.x,shoulder.y,v.upper,32);
  const grip=joint(elbow.x,elbow.y,v.lower,36);
  // 在持剑和背剑间换向时，剑尖从身侧绕过，用向镜头摆动的投影避免穿地。
  const angle=v.sword,reach=Math.min(140,(v.lift-grip.y-4)/Math.max(.01,Math.sin(angle)));
  return {x,y,shoulder,elbow,grip,angle,reach,main:joint(grip.x,grip.y,angle,reach)};
}
function drawBlade(c,v){
  const {x,y,shoulder,elbow,grip,angle,reach,main}=bladeJoints(v);
  // 上身图以直立为零角。用同一副头颈和肩甲完成待机、跑动和挥剑，不随收招换脸。
  const lean=v.lean+.51,far=joint(x,y,lean,13-v.turn,-41),neck=joint(x,y,lean,-12,-60);
  const head=joint(x,y,lean,-25*.074,-897*.074);
  const pitch=clamp(lean*.32,-.11,.18);
  drawPart(c,'blade','scarf',neck.x,neck.y,v.scarf);
  actorLeg(c,'blade',v,true);
  drawPart(c,'blade','fist',far.x,far.y,v.guard+.27*v.upright,true);
  actorLeg(c,'blade',v,false);
  drawPart(c,'blade','coat',x-8,y+2,v.coat);
  drawPart(c,'blade','body',x,y,lean);
  drawPart(c,'blade','head',head.x,head.y,pitch);
  drawPart(c,'blade','upper',shoulder.x,shoulder.y,v.upper-2.83);
  const armor=joint(x,y,v.lean,v.turn*.31);
  drawPart(c,'blade','pauldron',armor.x,armor.y,lean);
  drawPart(c,'blade','lower',elbow.x,elbow.y,v.lower-2.69);
  c.save();c.translate(grip.x,grip.y);c.rotate(angle);c.scale(reach/140,1);
  drawPart(c,'blade','sword',0,0,-2.745);
  c.restore();
  return {main,grip};
}

// 绯红风暴使用完整转身帧。原来的蓄力、呐喊和落剑帧与侧身、背身帧按腰部对齐。
// 每帧记录图集、裁切范围、腰部横坐标、鞋底纵坐标和比例。
const whirlFrames=[
  ['whirl',0,0,418,418,186,389,.602],
  ['whirl',418,0,418,418,623,391,.606],
  ['whirl',836,0,418,418,1102,388,.603],
  ['whirl',0,418,418,418,273,790,.616],
  ['whirl',418,418,418,418,638,800,.584],
  ['whirl',836,418,418,418,1053,812,.565],
  ['whirl',0,836,418,418,211,1212,.575],
  ['whirl',418,836,418,418,578,1192,.608],
  ['whirl',836,836,418,418,1009,1191,.61],
  ['hero',26,341,384,325,270,660,.64],
  ['hero',515,377,518,270,704,640,.66],
  ['hero',1060,399,443,246,1196,639,.66],
  ['hero',10,675,450,349,245,1018,.62],
  ['hero',557,655,344,332,797,980,.61]
];
function whirlFrame(t){
  // 第 1、3、5 击正向横斩，第 2、4 击转身斩向背后。
  if(t<.035) return 12;
  if(t<.078) return 9;
  if(t<.102) return 13;
  if(t<.122) return 7;
  if(t>=.754) return 11;
  if(t>=.693) return 8;
  if(t>=.642) return 10;
  const phase=(t-.122)%.26;
  if(phase<.036) return 10;
  if(phase<.059) return 0;
  if(phase<.091) return 1;
  if(phase<.118) return 2;
  if(phase<.165) return 3;
  if(phase<.19) return 4;
  if(phase<.214) return 5;
  return phase<.239?6:7;
}
function whirlRibbon(t,back){
  const strength=easeBand(t,.064,.129)*(1-easeBand(t,.665,.81));
  if(!strength) return;
  // 剑光分为前后两层，从角色背后绕过再回到镜头前。
  const a=Math.PI*(.13-Math.min(t,.658))/.13;
  ctx.save();ctx.translate(0,-95+51*easeBand(t,.663,.776));
  ctx.beginPath();ctx.rect(-325,back?-160:0,650,160);ctx.clip();
  ctx.scale(1,.254+.042*Math.cos(2*a));
  ctx.globalCompositeOperation='lighter';
  ctx.globalAlpha=strength*(back?.9:.78);
  const r=222+14*Math.sin(a*2);
  arcBlade(r+9,71,a-.1,a+4.32,'#cd133cb8');
  arcBlade(r,34,a,a+3.85,'#fa2f35');
  arcBlade(r-3,12,a,a+3.45,'#fff9cb');
  arcBlade(r+15,5,a+.18,a+3.61,'#ffbe83');
  arcBlade(r-56,6,a+.43,a+3.25,'#ff814e');
  ctx.restore();
}
function drawWhirl(t){
  const [sheet,sx,sy,w,h,ax,ay,s]=whirlFrames[whirlFrame(t)];
  const turn=Math.PI*(t-.13)/.13;
  const push=easeBand(t,.073,.131)*(1-easeBand(t,.694,.82));
  const x=push*(9+7*Math.cos(turn))-10*Math.sin(clamp(t/.128,0,1)*Math.PI);
  const lift=push*(5+13*Math.sin(turn)**2)+18*Math.sin(clamp((t-.052)/.083,0,1)*Math.PI);
  ctx.save();ctx.translate(x,-lift);
  whirlRibbon(t,true);
  ctx.drawImage(art[sheet],sx,sy,w,h,(sx-ax)*s,(sy-ay)*s,w*s,h*s);
  whirlRibbon(t,false);
  ctx.restore();
}

function poseAt(job,p,now){
  const a=p.attack,t=a?.t||0,phase=p.stride*TAU,pace=p.pace||0;
  const gait=p.run && (!a || !a.k)?1:0;
  // 开战后计时会减到负数，只有剩余时间大于 0 才处于受击状态。
  const hurt=p.stun>0;
  const v={shift:0,lift:0,lean:0,gait,pace,cycle:p.cycle||90,stride:p.stride,knee:0,
    upright:!gait && !hurt && p.hp>0 && (!a || (job==='mage' && a.k!==4))?1:0,
    breath:!a && !gait ? .85*Math.sin(now*3.9) : 0,
    direction:p.vx*p.face<-8?-1:1,front:34,rear:35,
    drop:gait?-12+5*pace+(1+2.95*pace)*Math.cos(phase*2-2.23):0};
  if(job==='gunner') gunPose(v,p,a,t,now);
  else if(job==='mage') magePose(v,p,a,t,now);
  else bladePose(v,p,a,t,now);
  if(job!=='mage' && !gait && (!a || (job==='gunner' && a.k===0))) v.drop-=13.78;
  if(hurt || p.hp===0){
    v.lean-=.29;v.drop+=13;v.shift-=7;
  }else if(a?.k===4){
    v.lean+=.31;v.drop=9;v.front=72;v.rear=61;v.shift=15;
    if(job==='mage'){v.lift+=25;v.train+=.63;v.dress+=.55;v.hair+=.52;v.wand=-2.44;v.grip=2.76;}
    else{
      v.coat+=.72;v.scarf+=.33;v.upper=2.67;
      if(job==='blade'){v.lower=2.87;v.sword=2.95;v.guard=.4;}
      else{v.barrel=2.45;v.offUpper=.65;v.offBarrel=-.27;}
    }
  }
  if(job!=='mage' && !gait && !v.lift){
    // 跨步时由两脚间距反推骨盆高度，避免后撤收剑时支撑脚悬空。
    const span=Math.max(v.front-v.shift-8,v.rear+v.shift-8);
    v.drop=Math.max(v.drop,89.4-Math.sqrt(Math.max(0,108*108-span*span)));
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
// 用出招的关节轨迹生成剑光。固定时间采样保证低帧率下仍是连续弧线，不依赖上一帧。
const cutPaths=new Map();
function bladeTrail(p,a){
  const k=a.k;
  if(k!==0 && k!==3) return;
  const index=k===3?3:p.chain,start=k===3?.411:.073,end=[.173,.201,.171,.529][index];
  const span=index>=2?.117:.092,t=a.t;
  if(t<=start || t>=end+span) return;
  const steps=36,dt=(end-start)/steps;
  if(!cutPaths.has(index)){
    const sample={stride:0,chain:index,hp:1,attack:{k,t:0}};
    const path=[];
    for(let n=0;n<=steps;n++){
      const at=start+n*dt;
      sample.attack.t=at;
      const pose=poseAt('blade',sample,at),{main,grip}=bladeJoints(pose);
      path.push({x:main.x,y:main.y-pose.lift,dx:main.x-grip.x,dy:main.y-grip.y});
    }
    cutPaths.set(index,path);
  }
  const path=cutPaths.get(index);
  const from=Math.max(0,Math.floor((t-span-start)/dt)),to=Math.min(steps,Math.floor((t-start)/dt));
  if(to<=from) return;
  const fade=(1-easeBand(t,end-.012,end+span*.79))*easeBand(t,start,start+.027);
  if(fade<=0) return;
  ctx.save();ctx.globalCompositeOperation='lighter';
  const streak=(offset,width,color,opacity)=>{
    ctx.beginPath();
    for(let i=from;i<=to;i++){
      const v=path[i];
      ctx.lineTo(v.x+offset*v.dx,v.y+offset*v.dy);
    }
    for(let i=to;i>=from;i--){
      const v=path[i],d=offset-width*easeBand(i,from,to);
      ctx.lineTo(v.x+d*v.dx,v.y+d*v.dy);
    }
    ctx.closePath();ctx.fillStyle=color;ctx.globalAlpha=fade*opacity;ctx.fill();
  };
  const red=index===1?'#f5395a':'#ff4a1c';
  streak(.025,.69,red,.32);
  streak(.008,.31,red,.72);
  streak(0,.115,'#ffb540',.93);
  streak(.008,.046,'#fff5d2',1);
  streak(.062,.018,'#ffb856',.86);
  if(index>=2) streak(-.4,.047,'#ffbd61',.74);
  ctx.restore();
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
  if(job==='blade' && a?.k===2 && art.whirl && art.hero){
    drawWhirl(a.t);
    ctx.restore();
    return;
  }
  if(p.inv>0 && !a) glow(0,-103,83,123,'#95f7ff',.38);
  if(a?.k===4){
    if(job==='mage') sigil(0,0,'#9d63ff',112);
    ctx.globalAlpha=.68;
  }
  if(job==='blade' && a) bladeTrail(p,a);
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
