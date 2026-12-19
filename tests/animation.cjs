'use strict';
// node tests/animation.cjs。用正式动作代码走一遍三职业的站立、跑动、连击、技能和收势。
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const code=['equipment.js','battle.js','runner.js'].map(f=>readFileSync(join(__dirname,'..',f),'utf8')).join('\n');
const noop=()=>{};
let depth=0;
const used=new Set();
const check=(...values)=>assert.ok(values.every(Number.isFinite),'关节或绘制参数无效');
const ctx={save(){depth++;},restore(){depth--;},translate:check,rotate:check,scale:check,
  drawImage(image,...values){check(...values);used.add(image);},
  beginPath:noop,lineTo:check,rect:check,closePath:noop,clip:noop,fillRect:check,fill:noop};
const runtime={document:{createElement:()=>({getContext:()=>ctx})},localStorage:{getItem:()=>null},
  window:{},ctx,art:{whirl:'whirl',hero:'hero',vanguard:'vanguard',stance:'stance'},
  sfx:{play:noop},glow:noop,lightStar:noop,polygon:noop,sigil:noop,arcBlade:noop};
const api=new Function(...Object.keys(runtime),code+`
  return {profile,heroes,skills,bladeJoints,rangedActions,cutPaths,whirlFrame,limbCache,
    stepPlayer(p,dt){
      game={mode:0,player:p,enemies:[]};
      tickPlayer(dt);
    },
    fire(p,now){
      time=now;
      game={player:p,enemies:[p.attack.aim],shots:[],fx:[],stage:'guard'};
      performRanged(p.attack,0,0,0);
      return game.shots[0].release;
    },
    paint(p,now){time=now;paintActor(p);return p.motion.current;}};
`)(...Object.values(runtime));
assert.deepEqual(api.skills[2][5].map(api.whirlFrame),[10,3,10,3,10]);
assert.deepEqual([.193,.321,.453,.581,.807].map(api.whirlFrame),[1,5,1,5,11]);
for(const id of Object.keys(api.heroes)){
  api.profile.heroId=id;
  for(const fps of [30,60,120]){
    used.clear();
    const p={x:400,y:560,hp:100,chain:0,stride:0,vx:0,vy:0,face:1,pace:0,run:false,
      stun:0,inv:0,mp:100,cd:[0,0,0,0,0]};
    let now=0;
    const frame=()=>{
      used.delete(api.limbCache.get('bladehead'));
      const v=api.paint(p,now);
      check(...Object.values(v));
      assert.equal(depth,0);
      if(id==='blade'){
        if(p.attack?.k!==2) assert.ok(used.has(api.limbCache.get('bladehead')),'待机与骨骼动作应共用剑士头部');
        const {main}=api.bladeJoints(v);
        assert.ok(main.y-v.lift<=.001,'剑尖穿过地面');
      }
      now+=1/fps;
      return v;
    };
    const rest=frame();
    assert.ok(used.has('stance'));
    assert.equal(used.has(api.limbCache.get('bladehead')),id==='blade');
    // 开战后用真实的受击计时验证待机，覆盖从未受击和受击恢复两种情况。
    const step=()=>{api.stepPlayer(p,1/fps);used.clear();return frame();};
    assert.equal(step().upright,1,'开战后应保持直立');
    p.stun=.15;
    for(let i=0;i<Math.floor(.12*fps);i++) step();
    assert.equal(p.motion.current.upright,0,'受击时应切换动作');
    for(let i=0;i<Math.ceil(.32*fps);i++) step();
    assert.equal(p.motion.current.upright,1,'受击恢复后应重新站直');
    assert.ok(used.has('stance'));
    assert.equal(used.has(api.limbCache.get('bladehead')),id==='blade');
    if(id!=='mage'){
      for(const dx of [rest.front-rest.shift-8,rest.rear+rest.shift-8]){
        const reach=Math.hypot(dx,89.4-rest.drop);
        assert.ok(reach>=107 && reach<=108.1,'站立时腿部应接近伸直');
      }
    }
    for(let i=0;i<fps;i++){
      p.run=true;p.vx=427;p.pace=1;p.cycle=238;p.stride=(p.stride+427/238/fps)%1;
      frame();
    }
    p.run=false;p.vx=p.pace=0;
    for(const k of [0,0,0,1,2,3,4]){
      const releaseTimes=api.rangedActions()?.[k]?.[1]||[];
      const a=p.attack={k,t:0,next:0,aim:{x:780,y:p.y,type:1,hp:100}};
      let next=0;
      for(let n=1;n/fps<=api.skills[k][4];n++){
        a.t=n/fps;
        if(a.t>=releaseTimes[next]){
          const shot=api.fire(p,now);
          assert.equal(shot,p.release);
          if(id==='mage' && k===0) assert.equal(shot.near,p.chain===2);
          next++;
        }
        frame();
        if(p.release) check(p.release.origin.x,p.release.origin.y);
      }
      assert.equal(next,releaseTimes.length);
      p.attack=null;
      if(k===0) p.chain=(p.chain+1)%3;
      frame();
    }
    for(let i=0;i<fps/3;i++) frame();
    assert.equal(p.motion.current.gait,0);
    assert.equal(p.motion.current.shift,rest.shift);
    assert.equal(p.motion.current.upright,1,'收招后应重新站直');
    if(id==='blade') assert.ok(used.has('whirl') && used.has('hero'));
  }
}
assert.equal(api.cutPaths.size,4);
console.log('三职业在 30 / 60 / 120 帧下的站姿、移动、连击、五段回旋、技能衔接及发射位置通过');
