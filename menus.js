'use strict';
const dialog=$('#modal article');
const phoneApp=location.hostname==='appassets.androidplatform.net';
const button=(act,txt,gold=false,extra='')=>`<button class="btn${gold?' gold':''}" data-act="${act}" ${extra}>${txt}</button>`;
const tile=n=>`<i class="tile${n>=16?' gear':''}" style="${tileStyle(n)}"></i>`;
const inactive=v=>v?'disabled':'';
const bladeTraits=['暴击率 +10%','承伤降低 20%','对领主增伤 25%'];
const feature=it=>it.set===weaponGroup?bladeTraits[groups[weaponGroup].indexOf(it)%3]:sets[it.set][1];
let selectedSet=profile.activeSet,selectedId=groups[selectedSet][0].id,plan={};
let talentTab=0;
function closePanel(){
  if(closeHistory()) return;
  modal='';$('#modal').hidden=true;dialog.innerHTML='';
  document.activeElement?.blur();
  clearInput();updateHud();
}
function openPanel(name){
  closeHistory();
  $('#notice').style.opacity=0;
  clearInput();
  if(name==='codex' && game.cleared===1){
    const best=game.drops.find(drop=>drop.q===game.quality);
    if(best) selectItem(best.id);
  }
  if(name==='routes') plan={mode:profile.mode,part:profile.part,fate:profile.fate,focus:profile.focus};
  if(name==='talent') talentTab=0;
  modal=name;
  $('#modal').hidden=false;
  panel();
}
function panel(){
  const titles={pause:'暂停与设置',routes:'选择深渊',codex:'装备图鉴',talent:'深渊天赋'};
  const pages={pause:pausePage,codex:codexPage,routes:routesPage,talent:talentPage};
  const scrollTop=$('.setlist')?.scrollTop||0;
  dialog.className=modal;
  dialog.innerHTML=`<header><strong>${titles[modal]}</strong><span>Lv.85　烬刃</span>
    ${modal==='codex'?`<div class="combatStats">战力 <b>${number(game.stat.score)}</b>　攻击 ${number(game.stat.atk)}　生命 ${number(game.stat.hp)}</div>`:''}
    <div class="wallet"><i class="crystal"></i>${profile.shards} <i class="coin"></i>${number(profile.gold)}</div>
    <button class="close" data-act="close" aria-label="关闭">×</button></header>${pages[modal]()}`;
  if(phoneApp && modal==='pause'){
    dialog.querySelector('[data-act="full"]').remove();
    dialog.querySelectorAll('.moves small').forEach(el=>el.textContent=el.textContent.split(' · ').pop());
    const lines=dialog.querySelectorAll('p');
    lines[0].textContent='拖动左侧摇杆移动，点按魔物追击。长按右下角普攻可以连续攻击。';
    lines[1].textContent='红圈亮起时用瞬步闪避。按手机返回键关闭面板，再按一次可将游戏切到后台。';
  }
  if(modal==='codex'){
    $('.setlist').scrollTop=scrollTop;
    $('.setlist .selected').scrollIntoView({block:'nearest'});
  }
  $$('.routePic').forEach((el,i)=>{
    const image=art[scenes[i]],c=el.getContext('2d');
    c.drawImage(image,0,image.height*.06,image.width,image.height*.62,0,0,el.width,el.height);
  });
}
function pausePage(){
  const toggles=[['sound','音效'],['music','音乐'],['shake','震屏'],['repeat','自动连刷']];
  const settings=toggles.map(([key,name])=>`<button data-act="setting" data-key="${key}" class="toggle ${profile[key]?'active':''}">${name}<i></i></button>`).join('');
  return `<div class="body">
    <div class="toggles">${settings}</div>
    <h3>战斗操作</h3>
    <div class="moves">${skills.map((s,i)=>`<div>${tile(i===4?5:i)}<b>${s[0]}</b><small>${['J · 长按连击','K · 追击','L · 范围','I · 觉醒','空格 · 闪避'][i]}</small></div>`).join('')}</div>
    <p>拖动摇杆或按 WASD 移动，点击敌人追击。红圈亮起时，向圈外闪避。</p>
    <p>按 T 切换自动战斗，按 B 或 C 打开图鉴换装。结算后按 R 再战。</p>
    <p class="muted">开启自动连刷后，自动战斗胜利 4 秒后再战。结晶不足时先刷圣庭补充。</p>
    <footer>${button('full',document.fullscreenElement?'退出全屏':'全屏显示')}${button('routes','选择深渊')}${button('close','返回游戏',true)}</footer></div>`;
}
// 同一件装备在图鉴、穿戴栏和掉落详情中共用同一个选择。
function selectItem(id){
  selectedId=id;
  selectedSet=items[id].set;
}
function selectGroup(g){
  const recent=profile.recent.find(id=>items[id].set===g);
  selectItem(recent??groups[g][0].id);
}
function wearPanel(){
  const g=profile.activeSet,stats=game.stat,common=g===commonGroup;
  const equipment=profile.gear.map((id,i)=>{
    const it=items[id];
    return `<button class="equipSlot ${items[selectedId].slot===i?'current':''}" data-act="select"
      data-id="${id}" style="--q:${colors[tier(id)]}" aria-label="${slots[i]}，${it.name}">
      ${tile(it.icon)}<small>${slots[i]}</small></button>`;
  }).join('');
  return `<aside class="wear">
    <div class="spread"><h3>当前穿戴</h3><small>${common?'班图族':countGroup(g)+' / '+groups[g].length+' 件'}</small></div>
    <div class="equipped">${equipment}</div>
    <div class="bonus"><b>${sets[g][0]}${common?'':' · '+stats.n+' 潜能'}</b>
      <small>${stats.n>=6?sets[g][1]:common?'选择套装后点「一键穿戴」':'同套潜能达到 6 点后激活效果'}</small>
      <small>潜能 6 / 15 / 30<br>攻击 +6% / +16% / +30%</small></div>
    </aside>`;
}
function setButton(g){
  const active=profile.activeSet===g;
  return button('equipSet',active?'已穿戴':'一键穿戴',!active,`data-i="${g}" ${inactive(active)}`);
}
function setSummary(g){
  if(g===commonGroup) return '班图族通用装备　·　武器自动选择';
  const count=countGroup(g),missing=groups[g].length-count;
  return missing?`本套 ${count} 件　班图族补位 ${missing} 件`:'本套 11 件已集齐';
}
function setPreview(g){
  if(g===weaponGroup){
    const weapon=items[profile.gear[0]];
    return `<div class="setBar"><div><b>当前武器　${weapon.name}</b>
      <small>武器独立于套装，获得更高战力的武器后自动替换。</small></div>${challengeButton(g)}</div>`;
  }
  const preview=buildStats(gearForSet(g)),diff=preview.score-game.stat.score;
  const delta=diff?`<span class="${diff>0?'gain':'loss'}">${diff>0?'+':''}${number(diff)}</span>`:'';
  return `<div class="setBar"><div><b>${setSummary(g)}</b>
    <small>整套战力 ${number(preview.score)} ${delta}　·　潜能 ${preview.n}</small></div>
    ${setButton(g)}</div>`;
}
function itemDetail(it){
  const {id,slot,set}=it,q=tier(id);
  const product=q>=0?`${tiers[q]}　${it.name}`:it.name;
  let action='',sub;
  if(q<0){
    if(set===weaponGroup) sub='深渊通关后随机掉落';
    else{
      sub='尚未收集，使用'+groups[commonGroup][slot].name+'补位';
      action=button('inspect','定向挑战',false,`data-id="${id}"`);
    }
  }else{
    sub='装备战力 +'+number(power(id))+'　·　'+(set<suitCount?'潜能 +'+pointsFor(id):
      set===weaponGroup?feature(it):'通用装备，无套装潜能');
    if(set===commonGroup) sub+='　·　累计掉落 '+number(dropCount(id,0))+' 件';
    if(canTune(it)) action=button('tune',`调试 ${tuneLevel(id)}/3　${number(tunePrice(id))} 金`,false,
      `data-id="${id}" title="每次增加 0.25 潜能，调试三次升品"`);
  }
  return `<section class="gearDetail spread"><div><b style="color:${colors[q]||'#e0d4c7'}">${product}</b>
    <p>${sub}</p></div>${action}</section>`;
}
function countGroup(g){return groups[g].filter(it=>tier(it.id)>=0).length;}
const qualityOrder=tiers.map((_,q)=>q).reverse();
const rateLabel=(q,mode,levels)=>Number((rateFor(q,mode,levels)*100).toFixed(2))+'%';
const dropTotal=(list,q)=>list.reduce((sum,it)=>sum+dropCount(it.id,q),0);
const countFrom=()=>profile.dropStart?'从第 '+number(profile.dropStart+1)+' 轮起':'';
function dropSummary(){
  const counts=qualityOrder.map(q=>dropTotal(library,q));
  const levels=game.active?game.rateLevels:profile.rateLevels;
  return `<div class="dropSummary"><div>深渊掉落 <b>${number(counts.reduce((a,b)=>a+b))}</b> 件
    <small>${routes[game.mode][0]} ×${routeFactors[game.mode]}${profile.dropStart?' · '+countFrom():''}</small></div>
    ${qualityOrder.map((q,i)=>`<span style="--q:${colors[q]}">${tiers[q]} <b>${number(counts[i])}</b><small>每轮 ${rateLabel(q,game.mode,levels)}</small></span>`).join('')}</div>`;
}
function codexPage(){
  const g=selectedSet;
  const list=[commonGroup,weaponGroup,...sets.slice(0,suitCount).map((_,i)=>i)].map(i=>
    `<button class="${i===g?'selected':''}" data-act="set" data-i="${i}">
      ${sets[i][0]}${i===profile.activeSet?'<em>穿戴中</em>':improvesSet(i,game.stat.score)?'<b>↑</b>':''}
      <small>${countGroup(i)} / ${groups[i].length}</small></button>`).join('');
  const cards=groups[g].map(it=>{
    const {id,slot}=it,q=tier(id),equipped=profile.gear[slot];
    const badge=equipped===id?'<em>穿戴中</em>':'';
    return `<button data-act="select" data-id="${id}" aria-pressed="${id===selectedId}" title="${it.name}" class="codexItem ${q<0?'missing':''}" style="--q:${colors[q]||'#aaa4ba'}">
      ${tile(it.icon)}<div>${g===weaponGroup?it.name:slots[slot]}<small>${q<0?(g===weaponGroup?'未收集':'通用补位'):tiers[q]}</small></div>${badge}</button>`;
  }).join('');
  const count=library.filter(it=>tier(it.id)>=0).length;
  const about=sets[g][1]+(g<suitCount?'　·　缺件刷到后自动穿戴':'');
  return `${dropSummary()}<div class="body columns">
    <div class="groups"><h3>已收集 ${count} / ${library.length}</h3><div class="setlist">${list}</div></div>
    <div class="catalog">
      <div class="spread catalogTitle"><div><h3>${sets[g][0]}　<small>Lv.80</small></h3>
        <p>${about}</p></div>
        ${button('history','<i class="gridIcon"></i>掉落详情')}</div>
      <div class="cards">${cards}</div>
      ${itemDetail(items[selectedId])}
      ${setPreview(g)}
    </div>${wearPanel()}</div>`;
}
function challengeButton(g){
  return g<suitCount?button('wish','定向挑战'):button('routes','选择深渊',true);
}
// 详情层不改变战斗暂停状态，手机返回键和 Esc 均先回到原图鉴。
const historyLayer=document.createElement('div');
historyLayer.className='historyLayer';
historyLayer.addEventListener('click',e=>{if(e.target===historyLayer) closeHistory();});
function closeHistory(){
  if(!historyLayer.isConnected) return false;
  historyLayer.remove();
  dialog.inert=false;
  dialog.removeAttribute('aria-hidden');
  return true;
}
function dropCell(it,q){
  const {id,slot}=it;
  if(!canDropQuality(it,q)) return '<i class="unavailable" aria-label="无此品质"></i>';
  const n=dropCount(id,q),held=tier(id)===q,worn=held && profile.gear[slot]===id;
  const label=`${it.name} · ${tiers[q]}，掉落 ${number(n)} 件${worn?'，穿戴中':''}`;
  return `<button class="dropCell ${n||held?'lit':''}" data-act="pickDrop" data-id="${id}" data-q="${q}"
    aria-label="${label}" aria-pressed="false">${tile(it.icon)}
    ${worn?'<span>穿戴中</span>':''}
    ${n||held?`<b class="${n>=10000?'long':''}">${number(n)}</b>`:''}</button>`;
}
function showHistory(id,quality){
  const g=selectedSet,list=groups[g];
  const heads=list.map(it=>`<span>${g===weaponGroup?it.name:slots[it.slot]}</span>`).join('');
  const available=qualityOrder.filter(q=>list.some(it=>canDropQuality(it,q)));
  const rows=available.map(q=>`<div class="dropRow" style="--q:${colors[q]}" data-q="${q}">
    <div class="qualityName">${tiers[q]}<small>${number(dropTotal(list,q))} 件</small></div>
    ${list.map(it=>dropCell(it,q)).join('')}</div>`).join('');
  const title=sets[g][0]+(g<suitCount?' 套装':'');
  const sum=qualityOrder.reduce((n,q)=>n+dropTotal(list,q),0);
  const layout=g===weaponGroup?'compact':g===commonGroup?'commonDrops':'';
  historyLayer.innerHTML=`<article class="dropSheet ${layout}" role="dialog" aria-modal="true" aria-label="${title}掉落详情" style="--cols:${list.length}">
    <header><strong>掉落详情</strong><button data-act="backToCodex" class="close" aria-label="返回图鉴">×</button></header>
    <div class="dropNav">
      <button data-act="stepSet" data-i="-1" aria-label="上一组"></button>
      <b>${title}</b><span>共 ${number(sum)} 件</span>
      <button data-act="stepSet" data-i="1" aria-label="下一组"></button>
    </div>
    <div class="dropHead"><span>品质</span>${heads}</div>
    ${rows}
    <footer><div><div class="dropInfo"></div><small>${profile.dropStart?countFrom()+'　·　':''}重复掉落计入件数，调试升品不计。</small></div>
      <div class="dropAction"></div></footer>
    </article>`;
  if(!historyLayer.isConnected){
    $('#modal').append(historyLayer);
    dialog.inert=true;
    dialog.setAttribute('aria-hidden','true');
  }
  $('.dropInfo').textContent=g===commonGroup?'每轮必掉一件班图族装备，默认拥有的装备不计入掉落。':
    g===weaponGroup?'武器按战力自动穿戴':setSummary(g);
  $('.dropAction').innerHTML=g===commonGroup?setButton(g):challengeButton(g)+(g<suitCount?setButton(g):'');
  if(items[id]) pickDrop(id,quality);
}
function pickDrop(id,q){
  const it=items[id],owned=tier(id);
  $('.dropCell[aria-pressed=true]')?.setAttribute('aria-pressed','false');
  $(`.dropCell[data-id="${id}"][data-q="${q}"]`).setAttribute('aria-pressed','true');
  const state=owned<0?'未收集':(profile.gear[it.slot]===id?'穿戴中':'已持有')+' · '+tiers[owned];
  $('.dropInfo').innerHTML=`<b style="color:${colors[q]}">${tiers[q]}　${it.name}</b>　掉落 ${number(dropCount(id,q))} 件　<small>${state}</small>`;
  if(it.set<suitCount){
    const target=owned<0?button('inspect','定向挑战',false,`data-id="${id}"`):'';
    $('.dropAction').innerHTML=target+setButton(it.set);
  }
}
function rateRow(q){
  const level=profile.rateLevels[q],maxed=level>=maxRateLevel,cost=rateCost(q);
  const nextLevels=profile.rateLevels.slice();
  if(!maxed) nextLevels[q]++;
  const odds=routes.map((_,m)=>{
    const current=rateLabel(q,m),next=rateLabel(q,m,nextLevels);
    return `<div class="rateValue"><b>${current}</b><small>${current==='100%'?'已达上限':maxed?'已满级':'下级 '+next}</small></div>`;
  }).join('');
  const upgrade=button('upgradeRate',maxed?'已满级':`升级 <span>${number(cost)}</span>`,
    !maxed && cost<=profile.gold,`data-q="${q}" aria-label="${tiers[q]}${maxed?'已满级':'升级，消耗 '+number(cost)+' 金币'}" ${inactive(maxed)}`);
  return `<div class="rateRow" style="--q:${colors[q]}">
    <div class="rateTier"><i></i><div><div class="spread"><b>${tiers[q]}</b><strong>×${rateMultiplier(level).toFixed(1)}</strong></div>
      <div class="spread"><small>Lv. ${level} / ${maxRateLevel}</small><div class="levelTrack"><div style="width:${level/maxRateLevel*100}%"></div></div></div>
    </div></div>${odds}${upgrade}</div>`;
}
function dropTalents(){
  const heads=routes.map(([name],m)=>`<div>${name} <b>×${routeFactors[m]}</b></div>`).join('');
  return `<div class="rateHead"><div>品质天赋</div>${heads}<div>升级所需金币</div></div>
    ${qualityOrder.filter(q=>q>0).map(rateRow).join('')}`;
}
function resourceTalents(){
  return talents.map(([name,description],i)=>{
    const level=profile.talents[i],cost=4000+level*3500;
    return `<div class="talentRow">${tile([18,7,19][i])}<div><b>${name}　<small>Lv. ${level} / 5</small></b><p>${description}</p></div>
      ${button('upgrade',level===5?'已满级':'升级　'+number(cost),level<5 && cost<=profile.gold,`data-i="${i}" ${inactive(level===5)}`)}</div>`;
  }).join('');
}
function talentPage(){
  const tabs=['掉落天赋','收益天赋'].map((label,i)=>`<button data-act="talentTab" data-i="${i}" aria-pressed="${talentTab===i}">${label}</button>`).join('');
  const intro=talentTab?`已通关 ${number(profile.runs)} 轮　·　最高 ${profile.record} 连击`:
    '三个深渊共享　·　每级增加基础概率的 20%　·　最高 10 倍';
  const tip=talentTab?'收益天赋只影响金币和结晶。':'各品质独立判定，上限 100%。稀有固定掉落一件班图族装备。';
  return `<div class="body"><div class="talentTabs">${tabs}<span>${intro}</span></div>
    ${talentTab?resourceTalents():dropTalents()}
    <footer><div>${tip}<small>${game.active?'本轮已开始，升级从下一轮生效。':'天赋在每轮开战时生效。'}</small></div>
      ${button('routes','选择深渊')}${button('close',game.cleared?'返回结算':'返回战场',true)}</footer></div>`;
}
function routesPage(){
  const m=plan.mode;
  const menu=routes.map(([name,type,info,cost],i)=>{
    const boss=bossProfiles[i];
    const target=boss?`${boss.name} · 生命 ${number(boss.hp)}`:'清剿魔物，击破深渊魔晶';
    const fight=boss?`攻击 ${number(boss.damage)} · 每 ${boss.heavyEvery} 击触发重击`:'无领主 · 通关获得 1 枚结晶';
    return `<button class="route ${m===i?'selected':''}" data-act="mode" data-i="${i}">
      <canvas width="600" height="210" class="routePic"></canvas><em>掉率 ×${routeFactors[i]}</em>
      <strong>${name}</strong><small>${type}</small>
      <p><span>${target}</span>${fight}<br>${info}</p>
      <b>${cost?'消耗 '+cost+' 结晶':'免费挑战'}</b></button>`;
  }).join('');
  const select=(key,entries)=>`<select data-plan="${key}" aria-label="${key==='focus'?'目标套装':'部位'}">${entries.map(([val,name])=>`<option value="${val}" ${plan[key]===val?'selected':''}>${name}</option>`).join('')}</select>`;
  const chooseSet=select('focus',sets.slice(0,suitCount).map((s,i)=>[i,s[0]]));
  const choosePart=select('part',slots.slice(1).map((s,i)=>[i+1,s]));
  let goal=`<p>通关必掉 1 件班图族稀有装备，另外 4 档各有一次掉落机会。每轮最多 5 件。</p>`;
  if(m===1) goal=`<label>目标套装　${chooseSet}</label><span>神器及以上从所选套装随机掉落，稀有仍为班图族装备。</span>`;
  if(m===2) goal=`<label>目标套装　${chooseSet}</label>
    <button class="branch ${!plan.fate?'selected':''}" data-act="branch" data-i="0">指定部位</button>
    ${!plan.fate?choosePart:''}<button class="branch ${plan.fate?'selected':''}" data-act="branch" data-i="1">优先未收集</button>`;
  const rates=qualityOrder.map(q=>`<b style="color:${colors[q]}">${tiers[q]} ${rateLabel(q,m)}</b>`).join('');
  const note=m===2?'稀有只出班图族装备。超凡仅出辅助装备、魔法石或耳环。':'宝藏降临使基础金币翻倍。';
  return `<div class="body"><div class="routesList">${menu}</div><div class="target">${goal}</div>
    <div class="rateBand">天赋掉率 ×${routeFactors[m]} · 各档独立${rates}</div>
    <p class="muted">${game.active?'切换副本将重新开始本轮，未通关不扣结晶。':'结晶在通关时扣除。'}　${note}</p>
    <footer>${button('close','返回')}${button('enter',routes[m][3]>profile.shards?'结晶不足 · 先刷圣庭':'进入深渊',true)}</footer></div>`;
}
dialog.addEventListener('change',e=>{
  if(e.target.dataset.plan) plan[e.target.dataset.plan]=+e.target.value;
});
function updateRepeat(){
  const el=$('#repeatText');
  if(el) el.textContent=auto && profile.repeat?'停止连刷 ('+Math.ceil(game.repeatTime)+')':'自动连刷';
}
function showResult(){
  const b=game,win=b.cleared===1;
  const cost=routes[b.mode][3];
  sfx.play(win?'clear':'fail');
  $('#game').classList.add('finished');
  $('#result').hidden=false;
  $('#result').innerHTML=`<div class="ribbon">
    <div class="stageName"><em></em><b>${win?'深渊通关':'挑战失败'}</b><em></em></div>
    <p>${win?`用时 ${b.elapsed.toFixed(1)} 秒　·　${b.maxCombo} 连击　·　金币 +${number(b.gold)}　·　结晶 +${b.shards}${cost?' / 消耗 '+cost:''}`:'击败魔物前注意红圈，瞬步可躲避伤害'}</p></div>
    <footer>${button('routes','选择深渊')}${button('talent','深渊天赋')}${button('codex','装备图鉴')}
      ${win?button('repeat','<span id="repeatText"></span>'):''}${button('again',win?'再次挑战　R':'重新挑战　R',true)}</footer>`;
  if(phoneApp && win) $('#result [data-act="again"]').textContent='再次挑战';
  updateRepeat();
}
function updateGearStats(){
  const before=game.stat.score,portion=game.player.hp/game.stat.hp;
  game.stat=buildStats();
  game.player.hp=portion*game.stat.hp;
  const change=game.stat.score-before;
  save();sfx.play('equip');panel();updateHud();
  notice('当前战力 '+number(game.stat.score)+(change?'　'+(change>0?'↑ ':'↓ ')+Math.abs(change):''));
}
function dispatchAction(act,btn){
  const i=+btn.dataset.i,id=+btn.dataset.id;
  if(['codex','pause','routes','talent'].includes(act)) return openPanel(act);
  if(act==='auto') return toggleAuto();
  if(act==='close') return closePanel();
  if(act==='again') return newBattle();
  if(act==='full'){
    const op=document.fullscreenElement?document.exitFullscreen?.():document.documentElement.requestFullscreen?.();
    if(op) op.catch(()=>notice('当前浏览器不支持全屏'));
    else notice('当前浏览器不支持全屏');
    return;
  }
  if(act==='repeat'){
    if(auto && profile.repeat){auto=false;profile.repeat=false;}
    else{auto=true;profile.repeat=true;game.repeatTime=4;}
    save();updateRepeat();return;
  }
  if(act==='setting'){
    const key=btn.dataset.key;
    profile[key]=!profile[key];
    sfx.set(profile.sound,profile.music);
    save();updateRepeat();
  }
  if(act==='select') selectItem(id);
  if(act==='equipSet'){
    if(!isWearableSet(i) || i!==selectedSet || i===profile.activeSet) return;
    const picked=$('.dropCell[aria-pressed=true]');
    activateSet(i);
    updateGearStats();
    if(historyLayer.isConnected){
      if(picked) showHistory(+picked.dataset.id,+picked.dataset.q);
      else showHistory();
    }
    return;
  }
  if(act==='tune' && canTune(items[id])){
    const cost=tunePrice(id);
    if(profile.gold<cost) return notice('金币不足，通关可获得金币');
    profile.gold-=cost;
    const next=tuneLevel(id)+1;
    if(next===3){
      delete profile.tuning[id];
      profile.book[id]++;
    }else profile.tuning[id]=next;
    updateGearStats();
    sfx.play('upgrade');
    return notice(next===3?'升品成功 · '+tiers[tier(id)]:'调试成功 · 潜能 +0.25　再调试 '+(3-next)+' 次升品');
  }
  if(act==='set') selectGroup(i);
  if(act==='history') return showHistory();
  if(act==='pickDrop') return pickDrop(id,+btn.dataset.q);
  if(act==='backToCodex') return closeHistory();
  if(act==='stepSet'){
    selectGroup((selectedSet+i+sets.length)%sets.length);
    panel();
    return showHistory();
  }
  if(act==='inspect'){
    const it=items[id];
    openPanel('routes');plan.mode=2;plan.focus=it.set;plan.part=it.slot;plan.fate=0;
  }
  if(act==='wish'){openPanel('routes');plan.focus=selectedSet;plan.mode=1;}
  if(act==='talentTab') talentTab=i;
  if(act==='upgradeRate'){
    const q=+btn.dataset.q;
    if(!Number.isInteger(q) || q<=0 || q>=tiers.length || profile.rateLevels[q]>=maxRateLevel) return;
    const cost=rateCost(q);
    if(profile.gold<cost) return notice('还差 '+number(cost-profile.gold)+' 金币');
    profile.gold-=cost;
    profile.rateLevels[q]++;
    save();sfx.play('upgrade');updateHud();
  }
  if(act==='upgrade'){
    const cost=4000+profile.talents[i]*3500;
    if(profile.gold<cost) return notice('金币不足，通关可获得金币');
    if(profile.talents[i]<5){profile.talents[i]++;profile.gold-=cost;save();sfx.play('upgrade');updateHud();}
  }
  if(act==='mode') plan.mode=i;
  if(act==='branch') plan.fate=i;
  if(act==='enter'){
    Object.assign(profile,plan);save();closePanel();newBattle();
    return;
  }
  panel();
}
document.addEventListener('fullscreenchange',()=>{if(modal==='pause') panel();});
