'use strict';
const $ = selector => document.querySelector(selector);
const $$ = selector => Array.from(document.querySelectorAll(selector));
const clamp = (n,lo,hi) => Math.min(hi,Math.max(lo,n));
const roll = n => Math.floor(Math.random()*n);
const pick = arr => arr[roll(arr.length)];
const number = n => Math.round(n).toLocaleString('en-US');
const tiers = ['稀有','神器','史诗','传世','超凡'];
// 与 tiers 一一对应，同一轮内每档只判定一次。
const dropRates=[1,.10,.05,.01,.001];
const routeFactors=[1,3,5];
const maxRateLevel=45,rateBaseCosts=[0,2000,3000,4500,6000];
const rateMultiplier=level=>(5+level)/5;
function rateFor(q,mode,levels=profile.rateLevels){
  // 每级增加基础概率的 1/5。按万分之一取整，避免临界值因浮点误差翻转。
  const points=Math.round(dropRates[q]*10000*rateMultiplier(levels[q])*routeFactors[mode]);
  return Math.min(10000,points)/10000;
}
function rateCost(q,level=profile.rateLevels[q]){
  // 每 10 级增加一个基数，按平方计费并取整到百位。
  return Math.round(rateBaseCosts[q]*(10+level)**2/10000)*100;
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
  ['剑士武器','自动穿戴战力最高的武器，不计入套装潜能。'],
  ['通用装备','默认拥有全套，每轮通关掉落一件班图族装备。']
];
const suitCount=sets.length-2,weaponGroup=suitCount,commonGroup=suitCount+1;
// ID 用于存档。154～167 已停用，武器保持原编号。
const items={};
function defineItem(id,set,slot,name,icon=slotIcon[slot]){
  items[id]={id,set,slot,name,icon};
}
for(let group=0;group<suitCount;group++){
  for(let i=1;i<slots.length;i++) defineItem(group*11+i-1,group,i,sets[group][0]+' · '+slots[i]);
}
['赤月残歌','凛风誓约','碎夜星芒','昼焰裁决','霜蓝回响'].forEach((name,i)=>defineItem(168+i,weaponGroup,0,name,20+i));
slots.forEach((name,i)=>defineItem(173+i,commonGroup,i,'班图族的'+name,i===0?20:slotIcon[i]));
const library=Object.values(items);
const groups=sets.map((_,g)=>library.filter(it=>it.set===g));

// book 保存持有的最高品质，dropCounts 单独记录每件装备各品质的实际掉落数。
const KEY='eclipse.court.85.v1';
const commonBook=Object.fromEntries(groups[commonGroup].map(it=>[it.id,0]));
const profile={gold:12800,shards:0,runs:0,book:{...commonBook},tuning:{},
  activeSet:commonGroup,gear:groups[commonGroup].map(it=>it.id),
  dropCounts:{},dropStart:0,
  recent:[],talents:[0,0,0],rateLevels:tiers.map(()=>0),sound:true,music:false,shake:true,repeat:false,
  focus:0,part:1,mode:0,fate:0,record:0};
let writable=true;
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
    delete profile.tuning[id];
    delete profile.dropCounts[id];
    changed=true;
  }
  profile.gear=profile.gear.map(id=>items[id]?id:null);
  profile.recent=profile.recent.filter(id=>tier(id)>=0);
  return changed;
}
try{
  const raw=localStorage.getItem(KEY),saved=JSON.parse(raw);
  if(saved && Array.isArray(saved.gear) && saved.gear.length===slots.length){
    Object.assign(profile,saved);
    profile.rateLevels=tiers.map((_,q)=>q?clamp(Math.floor(Number(saved.rateLevels?.[q])||0),0,maxRateLevel):0);
    // 旧存档中最高品质可能来自调试，不能据此推算历史掉落。
    if(!saved.dropCounts){
      profile.dropCounts={};
      profile.dropStart=profile.runs;
    }
    const updated=migrateItems();
    // 旧档按实际穿戴的主套装归整，副本定向目标与当前穿戴互不影响。
    const group=isWearableSet(saved.activeSet)?saved.activeSet:previousSet();
    activateSet(group);
    if(updated || group!==saved.activeSet || profile.gear.some((id,i)=>id!==saved.gear[i])){
      if(!localStorage.getItem(KEY+'.before140')) localStorage.setItem(KEY+'.before140',raw);
      save();
    }
  }
}catch{ writable=false; }
function save(){
  try{ localStorage.setItem(KEY,JSON.stringify(profile)); writable=true; }
  catch{ writable=false; }
}
function tier(id){return profile.book[id]??-1;}
function dropCount(id,q){return profile.dropCounts[id]?.[q]??0;}
function canDropQuality(it,q){
  if(it.set===commonGroup) return q===0;
  return q>=1 && q<tiers.length && (q!==4 || it.slot>=9);
}
function tuneLevel(id){return profile.tuning[id]||0;}
function canTune(it){return it.set<suitCount && tier(it.id)>0 && tier(it.id)<(it.slot>=9?4:3);}
function tunePrice(id){return [0,1500,4400,9500][tier(id)];}
function pointsFor(id){return items[id]?.set<suitCount?tier(id)+1+tuneLevel(id)*.25:0;}
function power(id,q=tier(id)){
  if(id==null || q<0) return 0;
  return [125,205,335,510,730][q]*(items[id].slot===0?3:1)+tuneLevel(id)*25;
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
  const effects=points.map((_,i)=>i===main && n>=6);
  const bonus=n>=30?.3:n>=15?.16:n>=6?.06:0;
  const extra=gear.reduce((sum,id)=>sum+power(id),0);
  const hp=Math.round((28600+extra*1.7)*(effects[12]?1.4:1));
  const atk=Math.round((3150+extra*.47)*(1+bonus));
  const blade=groups[weaponGroup].findIndex(it=>it.id===gear[0])%3;
  return {effects,main,n,blade,hp,atk,crit:(effects[2]?.46:.21)+(blade===0?.1:0),score:18500+extra+Math.round(8000*bonus)};
}
function isWearableSet(g){
  return g===commonGroup || (Number.isInteger(g) && g>=0 && g<suitCount);
}
function previousSet(){
  const points=potential().slice(0,suitCount),highest=Math.max(...points);
  return highest>0?points.indexOf(highest):commonGroup;
}
function gearForSet(g){
  // 每次从通用装备开始填充，不能沿用上一套的任何散件。
  const gear=groups[commonGroup].map(it=>it.id);
  if(g>=0 && g<suitCount){
    for(const it of groups[g]) if(tier(it.id)>0) gear[it.slot]=it.id;
  }
  // 武器独立于 11 个套装部位，同战力优先保留正在使用的武器。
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
const routes=[
  ['月蚀圣庭','常规深渊','随机掉落套装部件与剑士武器',0],
  ['幽影回廊','领主深渊','神器及以上只掉指定套装',3],
  ['星轨迷宫','命运深渊','神器及以上可指定部位或补缺',5]
];
const talents=[
  ['星辉赐福','每级提高 3% 重复装备的折金收益。'],
  ['意外之喜','每级增加 5% 宝藏降临概率，触发后基础金币翻倍。'],
  ['裂隙共鸣','每级增加 10% 额外获得 1 枚结晶的概率。']
];
function makeDrop(q,g=-1,slot=-1,preferMissing=false,chosen=[]){
  if(q===0) return {id:pick(groups[commonGroup]).id,q};
  if(g<0 || g>=suitCount){
    if(q<4 && Math.random()<.14) return {id:pick(groups[weaponGroup]).id,q};
    g=roll(suitCount);
  }
  // 先确定品质再选部位。指定部位没有超凡时，改在同套的超凡部位里选。
  const eligible=groups[g].filter(it=>canDropQuality(it,q));
  const target=eligible.find(it=>it.slot===slot);
  if(target) return {id:target.id,q};
  if(preferMissing){
    const missing=eligible.filter(it=>tier(it.id)<0 && !chosen.some(d=>d.id===it.id));
    if(missing.length) return {id:pick(missing).id,q};
  }
  return {id:pick(eligible).id,q};
}
function prepareRewards(b){
  // 各品质独立判定，使用开战时的天赋和实际进入的副本。定向规则只影响选件。
  const won=dropRates.map((_,q)=>Math.random()<rateFor(q,b.mode,b.rateLevels));
  const group=b.mode?b.focus:-1;
  const slot=b.mode===2 && !b.fate?b.part:-1;
  const preferMissing=b.mode===2 && b.fate===1;
  b.drops=[];
  for(let q=won.length-1;q>=0;q--){
    if(won[q]) b.drops.push(makeDrop(q,group,slot,preferMissing,b.drops));
  }
  b.quality=Math.max(...b.drops.map(drop=>drop.q));
}
function collect(b){
  b.gold=1400+roll(900)+b.mode*850;
  if(b.event==='宝藏降临') b.gold*=2;
  b.shards=(b.mode===0?1:0)+(Math.random()<.1*b.talents[2]?1:0)+(b.event==='结晶涌动'?2:0);
  for(const drop of b.drops){
    // 只在通关结算时计数，包括同一轮中重复掉落和折金的装备。
    const counts=profile.dropCounts[drop.id]??=tiers.map(()=>0);
    counts[drop.q]++;
    const prev=tier(drop.id);
    drop.label=prev<0?'新获得':prev<drop.q?'升品':'已折金';
    if(prev>=0) b.gold+=Math.round(power(drop.id,Math.min(drop.q,prev))*2*(1+.03*b.talents[0]));
    if(drop.q>prev) delete profile.tuning[drop.id];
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
