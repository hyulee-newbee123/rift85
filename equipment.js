'use strict';
const $ = selector => document.querySelector(selector);
const $$ = selector => Array.from(document.querySelectorAll(selector));
const clamp = (n,lo,hi) => Math.min(hi,Math.max(lo,n));
const roll = n => Math.floor(Math.random()*n);
const pick = arr => arr[roll(arr.length)];
const number = n => Math.round(n).toLocaleString('en-US');
const tiers = ['稀有','神器','史诗','传世','超凡'];
// 与 tiers 一一对应，同一轮内每档最多掉一件。
const dropRates=[1,.10,.05,.01,.001];
const routeFactors=[1,3,5,10];
const maxRateLevel=45,rateBaseCosts=[0,2000,3000,4500,6000];
const rateMultiplier=level=>(5+level)/5;
function rateFor(q,mode,levels=profile.rateLevels){
  if(mode===3 && q===4) return 1;
  // 每级增加基础概率的 1/5。按万分之一取整，避免临界值因浮点误差翻转。
  const points=Math.round(dropRates[q]*10000*rateMultiplier(levels[q])*routeFactors[mode]);
  // 星轨迷宫传世、超凡各有两次独立机会，合并为一次判定，界面与战斗共用实际概率。
  const p=Math.min(10000,points);
  return mode===2 && q>=3?p*(20000-p)/1e8:p/10000;
}
function rateCost(q,level=profile.rateLevels[q]){
  // 每 10 级增加一个基数，按平方计费并取整到百位。
  return Math.round(rateBaseCosts[q]*(10+level)**2/10000)*100;
}
const stoneRanges=[null,[2,4],null,[4,6]];
function stoneRangeText(mode){
  return stoneRanges[mode].join('～');
}
const colors = ['#c499ff','#ff8bd5','#ffce52','#ff6b49','#76fff3'];
const slots = ['武器','上衣','下装','头肩','腰带','鞋','手镯','项链','戒指','辅助装备','魔法石','耳环'];
const slotIcon = [8,9,10,11,12,13,16,14,15,17,18,19];
const sets = [
  ['超能纪元','技能冷却缩短 18%'],['爆裂狂潮','满魔力时伤害提升 40%'],
  ['战神天袭','暴击率提升 25%'],['追猎印记','风暴与突袭增伤 35%'],
  ['极光星语','觉醒伤害提升 50%'],['燃怒龙鳞','每次连击增伤 2%，最多 40%'],
  ['魂息残影','突袭伤害提升 60%'],['致命诅咒','对半血以下目标增伤 40%'],
  ['不朽堡垒','受到伤害降低 35%'],['天御之灾','全伤害提升 16%'],
  ['逆转时序','普攻命中缩短技能冷却 0.3 秒'],['雷霆奏鸣者','普攻伤害提升 35%'],
  ['圣佑潜能','生命上限提升 40%'],['神圣颂歌','命中时恢复 1% 生命'],
  ['剑士武器','可手动切换，武器独立于套装，不占潜能。'],
  ['通用装备','默认拥有全套，每轮通关掉落一件班图族装备。']
];
const suitCount=sets.length-2,weaponGroup=suitCount,commonGroup=suitCount+1;
// ID 用于存档。154～167 已停用，武器保持原编号。
const items={};
function defineItem(id,set,slot,name,icon=slotIcon[slot]){
  items[id]={id,set,slot,name,icon};
}
for(let group=0;group<suitCount;group++){
  for(let i=1;i<slots.length;i++) defineItem(group*11+i-1,group,i,sets[group][0]+' · '+slots[i],100+group*12+i-1);
}
const heroes={
  blade:{name:'烬刃',job:'剑士',style:'近战连斩',portrait:4,weaponType:'剑士武器',
    weapons:['赤月残歌','凛风誓约','碎夜星芒','昼焰裁决','霜蓝回响'],icons:[20,21,22,23,24]},
  gunner:{name:'流星',job:'枪手',style:'远程射击',portrait:30,weaponType:'枪手武器',
    weapons:['绯红猎手','极寒银翼','幽冥脉冲','日冕之枪','黑曜双星'],icons:[35,36,37,38,33]},
  mage:{name:'月漪',job:'魔法师',style:'星月魔法',portrait:40,weaponType:'魔法师武器',
    weapons:['赤曜之心','霜华永夜','弦月秘仪','圣光咏叹','翡翠灵枝'],icons:[48,49,50,51,52]}
};
heroes.blade.weapons.forEach((name,i)=>defineItem(168+i,weaponGroup,0,name,20+i));
slots.forEach((name,i)=>defineItem(173+i,commonGroup,i,'班图族的'+name,i===0?20:slotIcon[i]));
const library=Object.values(items);
const groups=sets.map((_,g)=>library.filter(it=>it.set===g));
// 日蚀王座共用一个超凡池，按单件赋权。套装每件 10 份，职业武器每把 1 份。
const throneGear=groups.slice(0,suitCount).flat(),pieceWeight=10;
const gearWeight=throneGear.length*pieceWeight,throneWeight=gearWeight+groups[weaponGroup].length;
const throneWeaponPercent=Number((groups[weaponGroup].length*100/throneWeight).toFixed(3))+'%';
function throneDrop(ticket){
  return ticket<gearWeight?throneGear[Math.floor(ticket/pieceWeight)]:groups[weaponGroup][ticket-gearWeight];
}
const forgeCosts=[0,6,12,1000,0];
const potentialTiers=[[6,6],[15,16],[30,30]];
const throneThreshold=44,damagePerTranscendent=5;
// 30 点以后按完整的 5 点一档累加，破盾门槛与潜能加成独立。
function potentialBonus(n){
  if(n>=30) return 30+Math.floor((n-30)/5)*10;
  return potentialTiers.reduce((pct,[need,value])=>n>=need?value:pct,0);
}
function nextThreshold(n){
  return potentialTiers.find(([need])=>need>n)?.[0]??(Math.floor(n/5)+1)*5;
}

// book 保留最高品质，dropCounts 只记录掉落。每把武器的各档品质最多锻造一次。
const KEY='eclipse.court.85.v1';
const commonBook=Object.fromEntries(groups[commonGroup].map(it=>[it.id,0]));
// 保留原有扁平存档作为出战角色，其他角色只存各自的进度，货币始终在账号上。
const slotIds=['s1','s2','s3','s4','s5'];
const validHeroName=name=>typeof name==='string' && /^[\u3400-\u9fffA-Za-z0-9_·]{1,8}$/.test(name);
const newHero=(heroId='blade',heroName=heroes[heroId].name)=>({heroId,heroName,runs:0,book:{...commonBook},forged:{},
  activeSet:commonGroup,gear:groups[commonGroup].map(it=>it.id),weaponId:null,
  dropCounts:{},dropStart:0,
  recent:[],talents:[0,0,0],rateLevels:tiers.map(()=>0),
  mode:0,record:0});
// 旧档专有的品质记录按需保存，普通角色不写多余的字段。
const heroKeys=[...Object.keys(newHero()),'legacyGrades'];
const currentHero=()=>Object.fromEntries(heroKeys.filter(k=>profile[k]!==undefined).map(k=>[k,profile[k]]));
const newProfile=()=>({gold:12800,shards:0,stones:0,sound:true,music:false,shake:true,repeat:false,
  slotId:slotIds[0],reserves:{},legacyGrades:undefined,...newHero()});
const profile=newProfile();
function updateHeroItems(){
  const hero=heroes[profile.heroId],gunner=profile.heroId==='gunner';
  sets[weaponGroup][0]=hero.weaponType;
  groups[weaponGroup].forEach((it,i)=>{it.name=hero.weapons[i];it.icon=hero.icons[i];});
  const mage=profile.heroId==='mage';
  groups[commonGroup][0].icon=mage?53:hero.icons[0];
  sets[3][1]=mage?'冰晶枪与星环阵增伤 35%':gunner?'贯穿弹与双枪乱射增伤 35%':'风暴与突袭增伤 35%';
  sets[6][1]=mage?'冰晶枪伤害提升 60%':gunner?'贯穿弹伤害提升 60%':'突袭伤害提升 60%';
}
function roleAt(slot){
  return slot===profile.slotId?profile:profile.reserves[slot];
}
function createHero(id,name,slot=slotIds.find(key=>!roleAt(key))){
  if(!slotIds.includes(slot) || roleAt(slot) || !Object.hasOwn(heroes,id) || !validHeroName(name)) return null;
  if(slotIds.some(key=>roleAt(key)?.heroName===name)) return null;
  profile.reserves[slot]=newHero(id,name);
  return slot;
}
function switchHero(slot){
  if(!slotIds.includes(slot) || slot===profile.slotId || !profile.reserves[slot]) return false;
  const next=profile.reserves[slot];
  profile.reserves[profile.slotId]=currentHero();
  delete profile.reserves[slot];
  profile.slotId=slot;
  for(const k of heroKeys) profile[k]=next[k];
  updateHeroItems();
  activateSet(profile.activeSet);
  return true;
}
let writable=true;
// 旧档没有独立锻造记录。完整掉落记录中，高于最高掉落品质的每一档只能来自逐级锻造。
// 中途才开始计数的旧档只补记能确认的超凡武器，不猜测之前走过哪些档位。
function migrateHero(h){
  if(h.forged && !Object.hasOwn(h,'tuning')) return h;
  const {tuning,...hero}=h;
  if(!hero.forged){
    hero.forged={};
    for(const {id} of groups[weaponGroup]){
      const held=hero.book?.[id],counts=hero.dropCounts?.[id];
      if(!Number.isInteger(held) || held<2 || held>=tiers.length) continue;
      const highest=counts?.reduce((last,n,q)=>n>0?q:last,-1)??-1;
      const base=hero.dropStart===0 && highest>=1?highest:Math.max(highest,3);
      if(held>base) hero.forged[id]=Array.from({length:held-base},(_,i)=>base+i+1);
    }
  }
  return hero;
}
function migrateProfile(data){
  const active=migrateHero(data);
  let result=active;
  for(const [slot,hero] of Object.entries(data.reserves||{})){
    const next=migrateHero(hero);
    if(next===hero) continue;
    if(result===active) result={...active,reserves:{...data.reserves}};
    result.reserves[slot]=next;
  }
  return result;
}
function migrateItems(){
  let changed=groups[commonGroup].some(it=>profile.book[it.id]!==0);
  Object.assign(profile.book,commonBook);
  // 旧版同款升品后仍有稀有掉落记录，按部位合并，不影响更高品质。
  for(const [id,counts] of Object.entries(profile.dropCounts)){
    const it=items[id];
    if(!it || it.set===commonGroup || !counts[0]) continue;
    const common=groups[commonGroup][it.slot];
    const history=profile.dropCounts[common.id]??=tiers.map(()=>0);
    history[0]+=counts[0];
    counts[0]=0;
    changed=true;
  }
  for(const [id,q] of Object.entries(profile.book)){
    const it=items[id];
    if(it && (q>0 || it.set===commonGroup)) continue;
    if(it && profile.gear[it.slot]===it.id) profile.gear[it.slot]=groups[commonGroup][it.slot].id;
    delete profile.book[id];
    delete profile.dropCounts[id];
    changed=true;
  }
  profile.gear=profile.gear.map(id=>items[id]?id:null);
  profile.recent=profile.recent.filter(id=>tier(id)>=0);
  if(!Number.isSafeInteger(profile.stones) || profile.stones<0){
    profile.stones=0;
    changed=true;
  }
  if(profile.weaponId!==null && !ownsWeapon(profile.weaponId)){
    profile.weaponId=null;
    changed=true;
  }
  return changed;
}
// 游客档仍使用原键。只读取角色字段，避免把账号信息或战斗现场混进存档。
function restoreProfile(data){
  const saved=migrateProfile(data);
  const defaults=newProfile();
  for(const key of Object.keys(defaults)) profile[key]=saved[key]??defaults[key];
  if(!Object.hasOwn(heroes,profile.heroId)) profile.heroId='blade';
  if(!validHeroName(profile.heroName)) profile.heroName=heroes[profile.heroId].name;
  updateHeroItems();
  profile.rateLevels=tiers.map((_,q)=>q?clamp(Math.floor(Number(saved.rateLevels?.[q])||0),0,maxRateLevel):0);
  if(!saved.dropCounts) profile.dropStart=profile.runs;
  const updated=migrateItems();
  const group=isWearableSet(saved.activeSet)?saved.activeSet:previousSet();
  activateSet(group);
  return saved!==data || updated || group!==saved.activeSet || profile.gear.some((id,i)=>id!==saved.gear[i]);
}
try{
  const raw=localStorage.getItem(KEY),saved=JSON.parse(raw);
  if(saved && Array.isArray(saved.gear) && saved.gear.length===slots.length){
    if(restoreProfile(saved)){
      // 备份失败时仍可用原进度游玩，不能把有效旧档当成新角色。
      try{
        if(!localStorage.getItem(KEY+'.before140')) localStorage.setItem(KEY+'.before140',raw);
        save();
      }catch{ writable=false; }
    }
  }
}catch{ Object.assign(profile,newProfile());updateHeroItems();writable=false; }
function save(){
  if(window.cloud?.savingAccount()) return window.cloud.save();
  try{ localStorage.setItem(KEY,JSON.stringify(profile)); writable=true; }
  catch{ writable=false; }
}
function tier(id){return profile.book[id]??-1;}
function dropCount(id,q,hero=profile){return hero.dropCounts?.[id]?.[q]??0;}
function forgeCount(id,q,hero=profile){return hero.forged?.[id]?.includes(q)?1:0;}
function acquiredCount(id,q,hero=profile){return dropCount(id,q,hero)+forgeCount(id,q,hero);}
function canDropQuality(it,q){
  if(it.set===commonGroup) return q===0;
  return q>=1 && q<tiers.length;
}
// 一格对应一个装备编号和一个实际存在的品质。默认装备和旧档持有物点亮图鉴，不增加掉落件数。
const collectionGroups=groups.map(list=>list.flatMap(it=>tiers.flatMap((_,q)=>
  canDropQuality(it,q)?[{id:it.id,q}]:[])));
const collectionEntries=collectionGroups.flat();
function isCollected(id,q,hero=profile){
  // 逐级锻造可以证明曾经持有上一档，但无法证明是掉落还是锻造得到的。
  return hero.book[id]===q || commonBook[id]===q || hero.legacyGrades?.[id]===q ||
    acquiredCount(id,q,hero)>0 || forgeCount(id,q+1,hero)>0;
}
function collectedCount(entries=collectionEntries,hero=profile){
  return entries.reduce((n,{id,q})=>n+Number(isCollected(id,q,hero)),0);
}
function pointsFor(id){
  if(!(items[id]?.set<suitCount) || tier(id)<1) return 0;
  return tier(id)+1;
}
function power(id,q=tier(id)){
  if(id==null || q<0) return 0;
  return [125,205,335,510,730][q]*(items[id].slot===0?3:1);
}
function potential(gear=profile.gear){
  const points=sets.map(()=>0);
  gear.forEach(id=>{
    if(id!=null && items[id].set<suitCount) points[items[id].set]+=pointsFor(id);
  });
  return points;
}
function buildStats(gear=profile.gear){
  const points=potential(gear);
  const n=Math.max(...points.slice(0,suitCount)), main=points.indexOf(n);
  const effects=points.map((_,i)=>i===main && n>=potentialTiers[0][0]);
  const bonus=potentialBonus(n)/100;
  const finalDamage=gear.filter(id=>tier(id)===4).length*damagePerTranscendent;
  const throneGuard=clamp((throneThreshold-n)*6,0,40);
  const extra=gear.reduce((sum,id)=>sum+power(id),0);
  const hp=Math.round((28600+extra*1.7)*(effects[12]?1.4:1));
  const atk=Math.round((3150+extra*.47)*(1+bonus));
  const blade=groups[weaponGroup].findIndex(it=>it.id===gear[0])%3;
  const score=Math.round((18500+extra+8000*bonus)*(1+finalDamage/100));
  return {effects,main,n,bonus,finalDamage,throneGuard,blade,hp,atk,crit:(effects[2]?.46:.21)+(blade===0?.1:0),score};
}
function isWearableSet(g){
  return g===commonGroup || (Number.isInteger(g) && g>=0 && g<suitCount);
}
function previousSet(){
  const points=potential().slice(0,suitCount),highest=Math.max(...points);
  return highest>0?points.indexOf(highest):commonGroup;
}
function ownsWeapon(id){
  return Number.isInteger(id) && items[id]?.slot===0 && tier(id)>=0;
}
function setWeapon(id){
  if(id!==null && !ownsWeapon(id)) return false;
  profile.weaponId=id;
  activateSet(profile.activeSet);
  return true;
}
function forgeWeapon(id){
  if(!ownsWeapon(id) || items[id].set!==weaponGroup) return false;
  const cost=forgeCosts[tier(id)];
  if(!cost || profile.stones<cost) return false;
  profile.stones-=cost;
  profile.book[id]++;
  (profile.forged[id]??=[]).push(tier(id));
  activateSet(profile.activeSet);
  return true;
}
function gearForSet(g){
  // 每次从通用装备开始填充，不能沿用上一套的任何散件。
  const gear=groups[commonGroup].map(it=>it.id);
  if(g>=0 && g<suitCount){
    for(const it of groups[g]) if(tier(it.id)>0) gear[it.slot]=it.id;
  }
  // 手选武器跟随角色，自动模式同战力时优先保留当前武器。
  if(ownsWeapon(profile.weaponId)){
    gear[0]=profile.weaponId;
    return gear;
  }
  for(const it of groups[weaponGroup]){
    const diff=power(it.id)-power(gear[0]);
    if(diff>0 || (diff===0 && it.id===profile.gear[0])) gear[0]=it.id;
  }
  return gear;
}
function activateSet(g){
  if(!isWearableSet(g)) return;
  profile.activeSet=g;
  profile.gear=gearForSet(g);
}
function improvesSet(g,score){
  return g<suitCount && g!==profile.activeSet && buildStats(gearForSet(g)).score>score;
}
const shardPrice=2000;
function buyShards(quantity){
  const price=quantity*shardPrice;
  if(!Number.isSafeInteger(quantity) || quantity<=0 || !Number.isSafeInteger(price) ||
    price>profile.gold || !Number.isSafeInteger(profile.shards+quantity)) return false;
  profile.gold-=price;
  profile.shards+=quantity;
  return true;
}
const routes=[
  ['月蚀圣庭','常规深渊','无领主',0],
  ['幽影回廊','武器锻造','苍夜暴君',20],
  ['星轨迷宫','高阶寻宝','星蚀剑圣',50],
  ['日蚀王座','超凡挑战','永夜邪龙',200]
];
const talents=[
  ['星辉赐福','每级提高 3% 重复装备的折金收益。'],
  ['意外之喜','每级增加 5% 宝藏降临概率，触发后基础金币翻倍。'],
  ['裂隙共鸣','每级增加 10% 额外获得 1 枚魔晶的概率。']
];
function makeDrop(q,mode){
  if(q===0) return {id:pick(groups[commonGroup]).id,q};
  if(q===4 && mode===3) return {id:throneDrop(roll(throneWeight)).id,q};
  if(q<4 && Math.random()<.14) return {id:pick(groups[weaponGroup]).id,q};
  const eligible=groups[roll(suitCount)].filter(it=>canDropQuality(it,q));
  return {id:pick(eligible).id,q};
}
function prepareRewards(b){
  // 先独立判定各档品质，命中后再从当前关卡的对应池中抽取一件。
  const won=dropRates.map((_,q)=>Math.random()<rateFor(q,b.mode,b.rateLevels));
  b.drops=[];
  for(let q=won.length-1;q>=0;q--){
    if(won[q]) b.drops.push(makeDrop(q,b.mode));
  }
  b.quality=Math.max(...b.drops.map(drop=>drop.q));
}
function collect(b){
  b.gold=1400+roll(900)+b.mode*850;
  if(b.event==='宝藏降临') b.gold*=2;
  b.shards=(b.mode===0?1:0)+(Math.random()<.1*b.talents[2]?1:0)+(b.event==='魔晶涌动'?2:0);
  const range=stoneRanges[b.mode];
  b.stones=range?range[0]+roll(range[1]-range[0]+1):0;
  profile.stones+=b.stones;
  for(const drop of b.drops){
    // 只在通关结算时计数，包括同一轮中重复掉落和折金的装备。
    const counts=profile.dropCounts[drop.id]??=tiers.map(()=>0);
    counts[drop.q]++;
    const prev=tier(drop.id);
    // 有些旧档只保存了最高品质，直接掉落更高品质时保留原格，不虚增获取次数。
    if(prev>0 && drop.q>prev && !acquiredCount(drop.id,prev)){
      (profile.legacyGrades??={})[drop.id]=prev;
    }
    drop.label=prev<0?'新获得':prev<drop.q?'升品':'已折金';
    if(prev>=0) b.gold+=Math.round(power(drop.id,Math.min(drop.q,prev))*2*(1+.03*b.talents[0]));
    profile.book[drop.id]=Math.max(prev,drop.q);
  }
  profile.gold+=b.gold;
  profile.shards+=b.shards-routes[b.mode][3];
  profile.runs++;
  profile.record=Math.max(profile.record,b.maxCombo);
  profile.recent=[...new Set([...b.drops.map(d=>d.id),...profile.recent])].slice(0,library.length);
  // 仅补齐正在使用的套装。其他套装的新掉落仍需手动切套。
  activateSet(profile.activeSet);
  save();
}
