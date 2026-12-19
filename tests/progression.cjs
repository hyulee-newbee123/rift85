'use strict';
// node tests/progression.cjs，直接驱动游戏的掉落逻辑和战斗循环，不需要浏览器或账号。
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const source = ['equipment.js','battle.js'].map(file=>readFileSync(join(__dirname,'..',file),'utf8')).join('\n');
const math = Object.create(Math);
const noop=()=>{};
let resultShown=false;
const document={querySelector:()=>({classList:{remove:noop,add:noop}})};
const runtime={Math:math,document,window:{},localStorage:{getItem:()=>null,setItem:noop},
  sfx:{play:noop},loadScene:noop,updateHud:noop,notice:noop,clearInput:noop,
  showResult:()=>{resultShown=true;},updateRepeat:noop};
const run=new Function(...Object.keys(runtime),source+`
  return {profile,groups,heroes,suitCount,weaponGroup,canDropQuality,activateSet,
    collectionEntries,collectionGroups,collectedCount,isCollected,createHero,switchHero,
    newProfile,restoreProfile,forgeWeapon,dropCount,forgeCount,acquiredCount,pointsFor,power,
    potentialBonus,nextThreshold,buildStats,prepareRewards,bossProfiles,collect,throneWeight,tick,get current(){return game;},
    fight(id,g,weapon,width){
      Object.assign(profile,newProfile(),{heroId:id,shards:200});
      for(const it of groups[g]) profile.book[it.id]=3;
      profile.book[weapon]=3;
      activateSet(g);
      W=width;
      auto=true;
      newBattle(3);
      for(let frame=0;frame<60*120 && !game.cleared;frame++) tick(1/60);
      return game;
    }};
`);
const game=run(...Object.values(runtime));
const {profile,groups,suitCount,weaponGroup,heroes}=game;
// 同款不同品质独立点亮。默认装备、折金、持有和锻造的多条记录不会重复占格。
const {collectionEntries,collectionGroups,collectedCount}=game;
assert.equal(collectionEntries.length,648);
assert.equal(new Set(collectionEntries.map(({id,q})=>id+'-'+q)).size,648);
assert.deepEqual(collectionGroups.map(group=>group.length),[...Array(14).fill(44),20,12]);
assert.equal(collectedCount(),12);
const sample=game.newProfile();
for(const {id,q} of collectionEntries){
  if(q===1) sample.book[id]=1;
}
assert.equal(collectedCount(collectionEntries,sample),171);
sample.dropCounts[0]=[0,5,0,0,1];
sample.book[0]=4;
assert.equal(collectedCount(collectionEntries,sample),172);
assert.equal(collectedCount(collectionGroups[0],sample),12);
for(const {id,q} of collectionEntries) (sample.dropCounts[id]??=[0,0,0,0,0])[q]=2;
assert.equal(collectedCount(collectionEntries,sample),648);
assert.equal(collectedCount(),12);
console.log('全图鉴 648 格、全神器 171 格、默认稀有、折金及角色独立计数通过');
// 旧档只有持有记录时，直接升品或逐级锻造都须留住原品质，不能补记来源不明的件数。
Object.assign(profile.book,{0:1,168:3});
profile.stones=1000;
assert.equal(game.forgeWeapon(168),true);
game.collect({mode:0,drops:[{id:0,q:4}],maxCombo:0,talents:profile.talents});
assert.equal(game.switchHero(game.createHero('mage','测试法师')),true);
assert.equal(collectedCount(),12);
game.restoreProfile(JSON.parse(JSON.stringify(profile)));
assert.equal(game.switchHero('s1'),true);
assert.equal(collectedCount(),16);
for(const [id,q] of [[0,1],[168,3]]){
  assert.equal(game.isCollected(id,q),true);
  assert.equal(game.acquiredCount(id,q),0);
  assert.equal(game.isCollected(id,2),false);
}
game.restoreProfile(game.newProfile());
// 锻造逐级点亮，重复掉落只增加该品质件数。旧档保留已得到的品质，去掉临时加成。
const old=game.newProfile();
delete old.forged;
Object.assign(old,{tuning:{0:2},stones:1017,activeSet:0});
Object.assign(old.book,{0:3,168:1,169:4,170:3,171:4,172:4});
Object.assign(old.dropCounts,{168:[0,1,0,0,0],169:[0,1,0,0,0],170:[0,0,1,0,0],171:[0,1,0,1,0],172:[0,0,0,0,1]});
game.restoreProfile(JSON.parse(JSON.stringify(old)));
assert.equal(Object.hasOwn(profile,'tuning'),false);
assert.deepEqual([game.pointsFor(0),game.power(0),game.buildStats().n,profile.gold],[4,510,4,old.gold]);
assert.deepEqual(profile.forged,{169:[2,3,4],170:[3],171:[4]});
assert.equal(game.forgeWeapon(0),false);
assert.equal(game.forgeWeapon(168),true);
assert.equal(profile.stones,1011);
assert.equal(game.forgeWeapon(168),true);
assert.equal(profile.stones,999);
assert.equal(game.forgeWeapon(168),false);
assert.deepEqual([profile.stones,profile.book[168],profile.forged[168],game.acquiredCount(168,4)],[999,3,[2,3],0]);
profile.stones++;
assert.equal(game.forgeWeapon(168),true);
assert.equal(profile.stones,0);
profile.stones=1000;
assert.equal(game.forgeWeapon(168),false);
assert.deepEqual([profile.stones,profile.book[168],profile.forged[168]],[1000,4,[2,3,4]]);
for(const q of [2,3,4]) assert.deepEqual([game.dropCount(168,q),game.forgeCount(168,q),game.acquiredCount(168,q)],[0,1,1]);
profile.shards=200;
const beforeDuplicate=collectedCount();
game.collect({mode:3,drops:[{id:168,q:4}],maxCombo:0,talents:profile.talents});
game.restoreProfile(JSON.parse(JSON.stringify(profile)));
assert.equal(collectedCount(),beforeDuplicate);
assert.deepEqual([game.dropCount(168,4),game.forgeCount(168,4),game.acquiredCount(168,4)],[1,1,2]);
game.restoreProfile({...old,runs:10,dropStart:5});
assert.deepEqual(profile.forged,{169:[4],171:[4]});
game.restoreProfile(game.newProfile());
console.log('旧档品质、潜能、锻造各档记录及重复掉落计数通过');
for(const [n,percent,next] of [[6,6,15],[15,16,30],[30,30,35],[34.5,30,35],[35,40,40],
  [44,50,45],[45,60,50],[50,70,55],[55,80,60],[75,120,80]]){
  assert.equal(game.potentialBonus(n),percent);
  assert.equal(game.nextThreshold(n),next);
}
for(let g=0;g<suitCount;g++){
  assert.equal(groups[g].length,11);
  for(const it of groups[g]){
    assert.equal(game.canDropQuality(it,4),true);
    profile.book[it.id]=3;
    assert.equal(game.pointsFor(it.id),4);
    assert.equal(game.forgeWeapon(it.id),false);
    profile.book[it.id]=4;
    assert.equal(game.pointsFor(it.id),5);
  }
  game.activateSet(g);
  const s=game.buildStats();
  assert.deepEqual([s.n,s.bonus,s.finalDamage,s.throneGuard],[55,.8,55,0]);
}
// 穷举所有权重区间，核对 154 件套装和 5 把武器。前三关超凡只出套装。
assert.equal(game.throneWeight,1545);
const counts=new Map();
for(let ticket=0;ticket<game.throneWeight;ticket++){
  math.random=()=>(ticket+.5)/game.throneWeight;
  const battle={mode:3,rateLevels:profile.rateLevels};
  game.prepareRewards(battle);
  const top=battle.drops.filter(d=>d.q===4);
  assert.equal(top.length,1);
  counts.set(top[0].id,(counts.get(top[0].id)||0)+1);
}
for(let g=0;g<=weaponGroup;g++) for(const it of groups[g]){
  assert.equal(counts.get(it.id),g===weaponGroup?1:10);
}
for(const mode of [0,1,2,3]) for(const side of [0,1]){
  let draw=0;
  math.random=()=>draw++<5?0:side*.999999;
  const b={mode,rateLevels:profile.rateLevels,talents:profile.talents,maxCombo:0};
  game.prepareRewards(b);
  assert.equal(b.drops.length,5);
  assert.equal(b.drops[0].q,4);
  assert.equal(groups[weaponGroup].some(it=>it.id===b.drops[0].id),mode===3 && side===1);
  const before=profile.stones;
  game.collect(b);
  assert.equal(profile.stones-before,[[0,0],[2,4],[0,0],[4,6]][mode][side]);
}
console.log('王座共池 1545 份权重、各关超凡范围与星锻石数量通过');
profile.book[168]=4;
game.activateSet(0);
assert.equal(game.buildStats().finalDamage,60);
const {strikeDelay,heavyDelay}=game.bossProfiles[3];
assert.deepEqual([strikeDelay,heavyDelay],[.62,.86]);
// 每个职业轮流使用 14 套装备和所有 5 把武器，均为传世，包含窄屏和宽屏。
for(const job of Object.keys(heroes)){
  let wins=0,total=0;
  for(let g=0;g<suitCount;g++) for(const weapon of groups[weaponGroup]){
    for(const width of [1440,1800,1930]) for(let sample=0;sample<8;sample++){
      let seed=1+total++;
      math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      const result=game.fight(job,g,weapon.id,width);
      assert.notEqual(result.cleared,0);
      if(result.cleared===1){
        wins++;
        assert.equal(result.drops.filter(drop=>drop.q===4).length,1);
        assert.equal(result.quality,4);
      }else assert.equal(profile.shards,200);
    }
  }
  console.log(heroes[job].job,wins+'/'+total,(100*wins/total).toFixed(2)+'%');
  assert.ok(wins/total>=.95);
}
// 从结算页出现开始计时，掉落演出不占用倒计时，下一轮也要重置为 2 秒。
for(const fps of [30,60,120]){
  resultShown=false;
  const result=game.fight('blade',9,170,1440);
  assert.equal(result.cleared,1);
  profile.repeat=true;
  for(let i=0;i<fps*2 && !resultShown;i++) game.tick(1/fps);
  assert.equal(resultShown,true);
  assert.equal(result.repeatTime,2);
  for(let i=0;i<fps*2-1;i++) game.tick(1/fps);
  assert.equal(game.current,result);
  for(let i=0;i<2 && game.current===result;i++) game.tick(1/fps);
  assert.notEqual(game.current,result);
  assert.equal(game.current.active,true);
  assert.equal(game.current.repeatTime,2);
}
console.log('自动连刷结算倒计时 2 秒通过（30 / 60 / 120 帧）');
