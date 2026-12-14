'use strict';
// Rigid pieces from the runner atlas, with pivots in local image coordinates.
// The two cloth pieces share a corner of their bounding boxes, so clip the gap.
const runnerParts={
  torso:[251,12,368,421,93,381,.211],
  sword:[670,52,803,382,751,58,.224],
  glove:[1080,435,304,195,51,87,.255],
  thigh:[742,716,301,266,80,68,.254],
  shin:[1207,670,147,269,92,62,.254],
  foot:[1207,906,200,94,54,14,.248],
  scarf:[36,435,788,328,752,88,.2],
  coat:[77,721,532,286,480,24,.21]
};
// Precompute the shaded far leg once so the two silhouettes stay readable
// during the passing pose, without a canvas filter on every draw.
const farLeg=new Map();
function runnerPart(name,x,y,angle,far=false){
  const [sx,sy,w,h,ax,ay,scale]=runnerParts[name];
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle);
  ctx.scale(scale,scale);
  ctx.translate(-ax,-ay);
  if(name==='scarf' || name==='coat'){
    ctx.beginPath();
    if(name==='scarf'){
      ctx.rect(0,0,w,277);ctx.rect(0,277,290,h-277);
    }else{
      ctx.rect(0,44,w,h-44);ctx.rect(230,0,w-230,44);
    }
    ctx.clip();
  }
  if(far){
    if(!farLeg.has(name)){
      const layer=document.createElement('canvas');
      layer.width=w;layer.height=h;
      const c=layer.getContext('2d');
      c.drawImage(art.runner,sx,sy,w,h,0,0,w,h);
      c.globalCompositeOperation='source-atop';
      c.fillStyle='#100f3053';
      c.fillRect(0,0,w,h);
      farLeg.set(name,layer);
    }
    ctx.drawImage(farLeg.get(name),0,0);
  }else ctx.drawImage(art.runner,sx,sy,w,h,0,0,w,h);
  ctx.restore();
}
function easeBand(x,lo,hi){
  const t=clamp((x-lo)/(hi-lo),0,1);
  return t*t*(3-2*t);
}
// The supporting foot travels backward exactly as fast as the ground. On
// recovery the heel folds up, the knee leads, then the foot reaches forward.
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
  // The point on the sole touching the ground moves from heel to toe.
  const height=17.6*Math.cos(angle)+Math.sin(angle)*(angle>0?30:-10);
  return {x,y:-height-lift,angle};
}
function drawLeg(t,pace,cycle,hipX,hipY,far=false){
  const foot=footTarget(t,pace,cycle);
  const dx=foot.x-hipX,dy=foot.y-hipY;
  const upper=53.2,lower=48.7;
  // Ease into full extension to keep the knee from snapping at heel strike.
  const reach=Math.hypot(dx,dy),limit=upper+lower-2.2;
  const d=reach<=limit?reach:limit+2.2*(1-Math.exp(-(reach-limit)/2.2));
  const aim=Math.atan2(dy,dx);
  const thigh=aim-Math.acos((d*d+upper*upper-lower*lower)/(2*d*upper));
  const kx=hipX+upper*Math.cos(thigh),ky=hipY+upper*Math.sin(thigh);
  const ax=hipX+d*Math.cos(aim),ay=hipY+d*Math.sin(aim);
  const shin=Math.atan2(ay-ky,ax-kx);
  runnerPart('thigh',hipX,hipY,thigh-.666,far);
  runnerPart('foot',ax,ay,foot.angle,far);
  runnerPart('shin',kx,ky,shin-1.77,far);
}
function drawRunner(p){
  const t=p.stride,phase=TAU*t,pace=p.pace;
  const swing=Math.cos(phase-.22),compression=Math.cos(2*phase-2.05);
  const hipY=-109+4*pace+(2+2.5*pace)*compression;
  const lean=-.31*(1-pace)+.026*Math.sin(2*phase);
  const belt=hipY-6;
  ctx.save();
  ctx.translate(p.x,p.y);
  ctx.scale(p.face,1);

  // Opposite leg and free hand are on the far side of the body.
  drawLeg((t+.5)%1,pace,p.cycle,3,hipY-1,true);
  ctx.save();
  ctx.translate(0,belt);
  ctx.rotate(lean);
  runnerPart('glove',22,-36,.46-(.31+.32*pace)*swing);
  runnerPart('scarf',18,-51,-.15*(1-pace)+.07*Math.sin(phase-1.1)+.038*Math.sin(phase*2-.9));
  ctx.restore();

  drawLeg(t,pace,p.cycle,-3,hipY);
  ctx.translate(0,belt);
  ctx.rotate(lean);
  runnerPart('coat',-9,-4,.12+.115*Math.sin(phase-.75)+.095*pace);
  runnerPart('sword',3,-39,-.17+(.064+.067*pace)*swing-.034*Math.sin(phase*2-.2));
  runnerPart('torso',0,0,0);
  ctx.restore();
}
