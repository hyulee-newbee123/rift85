'use strict';
// node tests/progression.cjs，直接驱动游戏的掉落逻辑和战斗循环，不需要浏览器或账号。
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const source = ['equipment.js','battle.js'].map(file=>readFileSync(join(__dirname,'..',file),'utf8')).join('\n');
const math = Object.create(Math);
const noop=()=>{};
const document={querySelector:()=>({classList:{remove:noop,add:noop}})};
const runtime={Math:math,document,window:{},localStorage:{getItem:()=>null,setItem:noop},
  sfx:{play:noop},loadScene:noop,updateHud:noop,notice:noop,clearInput:noop};
const run=new Function(...Object.keys(runtime),source+`
  return {profile,groups,heroes,suitCount,weaponGroup,canDropQuality,canTune,activateSet,
    potentialBonus,nextThreshold,buildStats,prepareRewards,bossProfiles,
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
    assert.equal(game.canTune(it),true);
    profile.book[it.id]=4;
    assert.equal(game.canTune(it),false);
  }
  game.activateSet(g);
  const s=game.buildStats();
  assert.deepEqual([s.n,s.bonus,s.finalDamage,s.throneGuard],[55,.8,55,0]);
}
for(const it of groups[weaponGroup]) assert.equal(game.canDropQuality(it,4),false);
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
