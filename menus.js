'use strict';
const dialog=$('#modal article');
const iosApp=location.protocol==='file:' && navigator.userAgent.includes('Rift85IOS/');
const phoneApp=iosApp || location.hostname==='appassets.androidplatform.net';
const button=(act,txt,gold=false,extra='')=>`<button class="btn${gold?' gold':''}" data-act="${act}" ${extra}>${txt}</button>`;
const tile=n=>`<i class="tile${n>=16?' gear':''}" style="${tileStyle(n)}"></i>`;
const inactive=v=>v?'disabled':'';
const bladeTraits=['暴击率 +10%','承伤降低 20%','对领主增伤 25%'];
const feature=it=>it.set===weaponGroup?bladeTraits[groups[weaponGroup].indexOf(it)%3]:sets[it.set][1];
let selectedSet=profile.activeSet,selectedId=groups[selectedSet][0].id,plannedMode=profile.mode;
let talentTab=0,progressTab=0;
let inLobby=true,chosenSlot=profile.slotId,chosenHero='blade',createSlot=null;
function closePanel(){
  if(closeHistory()) return;
  if(modal==='create') return openPanel('heroes');
  if(inLobby) return openPanel('start');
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
  if(name==='routes') plannedMode=profile.mode;
  if(name==='heroes') chosenSlot=profile.slotId;
  if(name==='talent') talentTab=0;
  modal=name;
  $('#modal').hidden=false;
  panel();
}
function panel(keepListPosition=false){
  const titles={pause:'暂停与设置',cloud:'账号与存档',heroes:'选择角色',create:'创建角色',routes:'选择深渊',codex:'装备图鉴',talent:'深渊天赋'};
  const pages={pause:pausePage,cloud:cloudPage,heroes:heroesPage,create:createPage,codex:codexPage,routes:routesPage,talent:talentPage};
  const scrollTop=$('.setlist')?.scrollTop||0;
  dialog.className=modal;
  $('#game').classList.toggle('lobby',inLobby);
  if(modal==='start'){
    dialog.innerHTML=startPage();
    return;
  }
  dialog.innerHTML=`<header><strong>${titles[modal]}</strong><span>${modal==='heroes'?'角色 '+(1+Object.keys(profile.reserves).length)+' / '+slotIds.length:heroes[profile.heroId].job+'　'+profile.heroName}</span>
    ${modal==='codex'?`<div class="combatStats">战力 <b>${number(game.stat.score)}</b>　攻击 ${number(game.stat.atk)}　生命 ${number(game.stat.hp)}</div>`:''}
    <div class="wallet"><i class="crystal"></i>魔晶 ${number(profile.shards)} <i class="coin"></i>${number(profile.gold)}</div>
    ${modal==='routes'?button('shop','购买魔晶'):''}
    <button class="close" data-act="close" aria-label="关闭">×</button></header>${pages[modal]()}`;
  if(modal==='cloud') bindCloudPage();
  if(modal==='heroes' || modal==='create') drawHeroCards();
  if(phoneApp && modal==='pause'){
    dialog.querySelector('[data-act="full"]').remove();
    dialog.querySelectorAll('.moves small').forEach(el=>el.textContent=el.textContent.split(' · ').pop());
    const lines=dialog.querySelectorAll('p');
    lines[0].textContent='在左半屏按住拖动，摇杆跟随手指。轻点魔物追击，长按普攻连续攻击。';
    lines[1].textContent='红圈亮起时用'+skillName(4)+'闪避。'+(iosApp?'点击右上角关闭面板，切到后台会自动暂停。':'按手机返回键关闭面板，再按一次可将游戏切到后台。');
  }
  if(modal==='codex'){
    $('.setlist').scrollTop=scrollTop;
    if(!keepListPosition) $('.setlist .selected').scrollIntoView({block:'nearest'});
  }
  $$('.routePic').forEach((el,i)=>{
    const paint=image=>{
      if(!el.isConnected) return;
      el.width=el.clientWidth*2;
      el.height=el.clientHeight*2;
      drawBackdrop(el.getContext('2d'),image,el.width,el.height);
    };
    const preview=sceneImage(i);
    if(preview) paint(preview);
    else loadArt(scenes[i]+'-small').then(paint).catch(()=>{});
  });
}
function startPage(){
  const a=cloud.account,waiting=a && (!a.local || a.conflict);
  return `<div class="intro">
    <h1>月蚀深渊</h1><div class="introLevel">深渊挑战</div>
    <div class="launchActions">
      ${waiting?button('cloud',a.conflict?'选择存档':'账号与存档',true):
      button('heroes',a?'继续游戏':profile.runs || Object.keys(profile.reserves).length?'继续游客进度':'游客试玩',true)+
      button('cloud',a?'账号与存档':'账号登录')}
    </div>
    <small>${a?cloud.message||'本机保存中':'游客进度保存在本机，登录后可同步云存档'}</small>
    </div><div class="version">v1.7.4</div>`;
}
function heroesPage(){
  if(!roleAt(chosenSlot)) chosenSlot=profile.slotId;
  const lineup=slotIds.map(slot=>{
    const role=roleAt(slot);
    if(!role) return `<button class="roleSlot emptySlot" data-act="createRole" data-slot="${slot}"><b>＋</b>创建角色</button>`;
    const hero=heroes[role.heroId];
    return `<button class="roleSlot" data-act="pickSlot" data-slot="${slot}" data-hero="${role.heroId}" aria-pressed="${slot===chosenSlot}">
      <span>${hero.job}</span><strong>${role.heroName}</strong>
      <canvas width="520" height="515"></canvas><small>图鉴 ${collectedCount(collectionEntries,role)}/${collectionEntries.length}　·　${number(role.runs)} 轮</small></button>`;
  }).join('');
  return `<div class="lineup">${lineup}</div><footer>${button('close',inLobby?'返回首页':'返回')}
    <div>${inLobby?'选择角色进入深渊，点击空位创建新角色':'切换角色会重开本轮，未通关不扣魔晶'}</div>
    ${button('enterHero','进入游戏',true)}</footer>`;
}
function createPage(){
  const cards=Object.entries(heroes).map(([id,hero])=>{
    return `<button class="heroCard ${id}" data-act="pickHero" data-hero="${id}" aria-pressed="${chosenHero===id}">
      <canvas width="530" height="540"></canvas><strong>${hero.job}</strong><em>${hero.style}</em>
      </button>`;
  }).join('');
  return `<div class="body"><div class="roster">${cards}</div>
    <p>同职业可以多次创建。图鉴、装备和天赋独立，金币、魔晶和星锻石共享。</p>
    <footer>${button('close','返回')}<input id="roleName" aria-label="角色名" maxlength="8" autocomplete="off" placeholder="输入角色名，最多 8 个字">
      ${button('confirmRole','创建角色',true)}</footer></div>`;
}
let roleCanvases=[];
function drawHeroCards(){
  loadArt('lobby').catch(()=>{});
  const card=modal==='create';
  roleCanvases=$$('.heroCard,.roleSlot[data-hero]').map(el=>{
    const id=el.dataset.hero,c=el.querySelector('canvas').getContext('2d');
    loadArt(actorAtlas[id]).catch(()=>{});
    return {id,c,card};
  });
  paintHeroCards(0);
}
function paintHeroCards(now){
  for(const {id,c,card} of roleCanvases){
    if(!art[actorAtlas[id]]) continue;
    const v=poseAt(id,{stride:0,hp:1},now);
    c.clearRect(0,0,c.canvas.width,c.canvas.height);
    c.save();
    const size=id==='blade'?(card?1.92:1.84):card?2.17:2.1;
    c.translate(id==='blade'?300:275,card?503:484);
    c.scale(size,size);
    actorModel(c,id,v);
    c.restore();
  }
}
async function enterHero(btn){
  const slot=chosenSlot,id=roleAt(slot).heroId;
  if(id!=='blade' || !art.vanguard){
    btn.disabled=true;btn.textContent='正在加载…';
    try{await loadHero(id);}
    catch{btn.disabled=false;btn.textContent='网络异常，点击重试';return;}
    if(!btn.isConnected || modal!=='heroes' || slot!==chosenSlot) return;
  }
  if(cloud.account && (!cloud.account.local || cloud.account.conflict)) return openPanel('cloud');
  inLobby=false;
  $('#game').classList.remove('lobby');
  if(switchHero(slot)){
    auto=false;
    selectedSet=profile.activeSet;selectedId=groups[selectedSet][0].id;
    plannedMode=profile.mode;
    newBattle();
    save();
  }
  closePanel();
}
function pausePage(){
  const toggles=[['sound','音效'],['music','音乐'],['shake','震屏'],['repeat','自动连刷']];
  const settings=toggles.map(([key,name])=>`<button data-act="setting" data-key="${key}" class="toggle ${profile[key]?'active':''}">${name}<i></i></button>`).join('');
  return `<div class="body">
    <div class="toggles">${settings}</div>
    <h3>战斗操作</h3>
    <div class="moves">${skills.map((s,i)=>`<div>${tile(skillIcon(i))}<b>${skillName(i)}</b><small>${['J · 长按连击',profile.heroId==='mage'?'K · 冰冻':profile.heroId==='gunner'?'K · 贯穿':'K · 追击','L · 范围','I · 觉醒',profile.heroId==='mage'?'空格 · 瞬移':'空格 · 闪避'][i]}</small></div>`).join('')}</div>
    <p>在左半屏按住拖动摇杆，或按 WASD 移动。点击敌人追击，出现红圈时向外闪避。</p>
    <p>按 T 切换自动战斗，按 B 或 C 打开图鉴换装。结算后按 R 再战。</p>
    <p class="muted">自动连刷仅在自动战斗胜利后生效。结算倒计时 ${repeatDelay} 秒，魔晶不足时先刷圣庭补充。</p>
    <footer>${button('full',document.fullscreenElement?'退出全屏':'全屏显示')}${button('cloud',cloud.account?.conflict?'存档待选择':'账号与存档')}${button('heroes','选择角色')}${button('routes','选择深渊')}${button('close','返回游戏',true)}</footer></div>`;
}
// 同一件装备在图鉴、穿戴栏和掉落详情中共用同一个选择。
function selectItem(id){
  selectedId=id;
  selectedSet=items[id].set;
}
function selectGroup(g){
  if(g===weaponGroup && items[profile.gear[0]].set===weaponGroup) return selectItem(profile.gear[0]);
  const recent=profile.recent.find(id=>items[id].set===g);
  selectItem(recent??groups[g][0].id);
}
function potentialLabel(stats){
  return stats.n+' 点';
}
function nextPotential(stats){
  const next=nextThreshold(stats.n);
  return stats.n===(slots.length-1)*5?'全套超凡 · 11 件':'再攒 '+(next-stats.n)+' 点，攻击 +'+potentialBonus(next)+'%';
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
    <button class="bonus" data-act="potential" aria-label="查看潜能详情">
      <b>${sets[g][0]}　潜能 ${potentialLabel(stats)}</b>
      <small>${stats.effects[g]?sets[g][1]:common?'选择套装后点「一键穿戴」':'同套潜能达到 6 点后激活效果'}</small>
      <small>攻击 +${Math.round(stats.bonus*100)}%　最终伤害 +${stats.finalDamage}%</small>
      <strong>潜能详情　›</strong></button>
    </aside>`;
}
function setButton(g){
  const active=profile.activeSet===g;
  return button('equipSet',active?'已穿戴':'一键穿戴',!active,`data-i="${g}" ${inactive(active)}`);
}
function setSummary(g){
  if(g===commonGroup) return '班图族通用装备　·　武器独立穿戴';
  const count=countGroup(g),missing=groups[g].length-count;
  return missing?`本套 ${count} 件　班图族补位 ${missing} 件`:'本套 11 件已集齐';
}
function setPreview(g){
  if(g===weaponGroup){
    const weapon=items[profile.gear[0]];
    const manual=profile.weaponId!==null;
    return `<div class="setBar"><div><b>${manual?'手动穿戴':'自动穿戴'}　${weapon.name}</b>
      <small>${manual?'换套或获得新武器时，保留当前选择。':'自动选择战力最高的武器。'}</small></div>
      ${manual?button('autoWeapon','恢复自动'):button('routes','选择深渊')}</div>`;
  }
  const preview=buildStats(gearForSet(g)),diff=preview.score-game.stat.score;
  const delta=diff?`<span class="${diff>0?'gain':'loss'}">${diff>0?'+':''}${number(diff)}</span>`:'';
  const held=g===commonGroup?'':`<small class="heldTiers">现有${setTiers.map(q=>
    `<span style="color:${colors[q]}">${tiers[q]} ${groups[g].filter(it=>tier(it.id)===q).length}</span>`).join('')}</small>`;
  return `<div class="setBar"><div><b>${setSummary(g)}</b>${held}
    <small>整套战力 ${number(preview.score)} ${delta}　·　潜能 ${potentialLabel(preview)}</small></div>
    ${setButton(g)}</div>`;
}
function weaponForge(id){
  const q=tier(id),cost=forgeCosts[q],missing=cost-profile.stones;
  const hint=q<0?'先从深渊获取这把武器':q===4?'已达最高品质':
    `消耗 ${cost} 个${missing>0?'<br>还差 '+missing+' 个':''}`;
  return `<div class="forgeBar">
    <i aria-hidden="true"></i><div><b>星锻石　${number(profile.stones)}</b><small>幽影回廊 ${stoneRangeText(1)} 个 · 日蚀王座 ${stoneRangeText(3)} 个</small></div>
    <div class="forgeCost"><small>${hint}</small>
    ${cost?button('forgeWeapon','锻造至'+tiers[q+1],missing<=0,`data-id="${id}" ${inactive(missing>0)}`):''}</div>
    </div>`;
}
function itemDetail(it){
  const {id,slot,set}=it,q=tier(id);
  const product=q>=0?`${tiers[q]}　${it.name}`:it.name;
  let action='',sub;
  if(q<0){
    if(set===weaponGroup) sub=feature(it)+'　·　深渊通关后随机掉落';
    else sub='尚未收集，使用'+groups[commonGroup][slot].name+'补位';
  }else{
    sub='装备战力 +'+number(power(id))+'　·　'+(set<suitCount?'潜能 +'+pointsFor(id):
      set===weaponGroup?feature(it):'无套装潜能');
    if(set===commonGroup) sub+='　·　掉落 '+number(dropCount(id,0))+' 件';
    if(q===4) sub+='　·　最终伤害 +'+damagePerTranscendent+'%';
    if(slot===0){
      const pinned=profile.weaponId===id;
      action=button('equipWeapon',pinned?'已选用':profile.gear[0]===id?'锁定武器':'切换武器',!pinned,
        `data-id="${id}" ${inactive(pinned)}`);
    }
  }
  return `<section class="gearDetail spread"><div><b style="color:${colors[q]||'#e0d4c7'}">${product}</b>
    <p>${sub}</p></div>${action}</section>`;
}
function countGroup(g){return groups[g].filter(it=>tier(it.id)>=0).length;}
const qualityOrder=tiers.map((_,q)=>q).reverse();
const setTiers=qualityOrder.filter(q=>q!==0);
const rateLabel=(q,mode,levels)=>Number((rateFor(q,mode,levels)*100).toFixed(4))+'%';
const qualityTotal=(list,q)=>list.reduce((sum,it)=>sum+acquiredCount(it.id,q),0);
// 同一品质的同一件装备只点亮一次，折金和锻造均保留获取记录。
function qualityProgress(list,q){
  const eligible=list.filter(it=>canDropQuality(it,q));
  if(!eligible.length) return '—';
  const seen=eligible.filter(it=>isCollected(it.id,q)).length;
  return seen+'/'+eligible.length;
}
function groupProgress(g){
  const list=groups[g];
  if(g===commonGroup) return `<span class="rareProgress">稀有　${progressTab?'默认拥有':'掉落 '+list.filter(it=>dropCount(it.id,0)>0).length+'/'+list.length}</span>`;
  return `<span class="qualityGrid">${setTiers.map(q=>{
    const total=list.filter(it=>canDropQuality(it,q)).length;
    const progress=progressTab?list.filter(it=>tier(it.id)===q).length+'/'+total:qualityProgress(list,q);
    return `<span data-q="${q}" style="color:${colors[q]}" aria-label="${tiers[q]}${progressTab?'持有':'获取'} ${progress}">${progress}</span>`;
  }).join('')}</span>`;
}
const countFrom=()=>profile.dropStart?'从第 '+number(profile.dropStart+1)+' 轮起':'';
function dropSummary(){
  const counts=qualityOrder.map(q=>qualityTotal(library,q));
  const levels=game.active?game.rateLevels:profile.rateLevels;
  return `<div class="dropSummary"><div>累计获取 <b>${number(counts.reduce((a,b)=>a+b))}</b> 件
    <small>含武器锻造 · ${routes[game.mode][0]}掉率</small></div>
    ${qualityOrder.map((q,i)=>`<button data-act="collection" data-i="${q}" style="--q:${colors[q]}" aria-label="查看全部${tiers[q]}装备">${tiers[q]} <b>${number(counts[i])}</b><small>每轮 ${rateLabel(q,game.mode,levels)}</small></button>`).join('')}</div>`;
}
function groupCount(g){
  if(progressTab) return countGroup(g)+' / '+groups[g].length;
  const entries=collectionGroups[g];
  return collectedCount(entries)+' / '+entries.length;
}
function codexPage(){
  const g=selectedSet,count=collectedCount();
  const list=[commonGroup,weaponGroup,...sets.slice(0,suitCount).map((_,i)=>i)].map(i=>
    `<button class="${i===g?'selected':''}" data-act="set" data-i="${i}">
      <span class="spread">${sets[i][0]}${i===profile.activeSet?'<em>穿戴中</em>':improvesSet(i,game.stat.score)?'<b>↑</b>':''}
      <small>${groupCount(i)}</small></span>${groupProgress(i)}</button>`).join('');
  const cards=groups[g].map(it=>{
    const {id,slot}=it,q=tier(id),equipped=profile.gear[slot];
    const badge=equipped===id?'<em>穿戴中</em>':'';
    return `<button data-act="select" data-id="${id}" aria-pressed="${id===selectedId}" title="${it.name}" class="codexItem ${q<0?'missing':''}" style="--q:${colors[q]||'#aaa4ba'}">
      ${tile(it.icon)}<div>${g===weaponGroup?it.name:slots[slot]}<small>${q<0?(g===weaponGroup?'未收集':'通用补位'):tiers[q]}</small></div>${badge}</button>`;
  }).join('');
  const about=sets[g][1]+(g<suitCount?'　·　缺件刷到后自动穿戴':'');
  return `${dropSummary()}<div class="body columns">
    <div class="groups"><button class="collectionLink" data-act="collection" data-i="-1" aria-label="查看全部装备，已收集 ${count} 种">已收集 <b>${count} / ${collectionEntries.length}</b></button>
      <div class="progressTabs">${['累计获取','当前持有'].map((name,i)=>`<button data-act="progressTab" data-i="${i}" aria-pressed="${i===progressTab}">${name}</button>`).join('')}</div>
      <div class="qualityGrid legend" aria-label="各品质进度">${setTiers.map(q=>`<b style="color:${colors[q]}">${tiers[q]}</b>`).join('')}</div>
      <div class="setlist">${list}</div></div>
    <div class="catalog">
      <div class="spread catalogTitle"><div><h3>${sets[g][0]}　<small>Lv.80</small></h3>
        <p>${about}</p></div>
        ${button('history','<i class="gridIcon"></i>'+(g===weaponGroup?'获取详情':'掉落详情'))}</div>
      <div class="cards">${cards}</div>
      ${g===weaponGroup?weaponForge(selectedId):''}
      ${itemDetail(items[selectedId])}
      ${setPreview(g)}
    </div>${wearPanel()}</div>`;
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
function openSheet(){
  if(historyLayer.isConnected) return;
  $('#notice').style.opacity=0;
  $('#modal').append(historyLayer);
  dialog.inert=true;
  dialog.setAttribute('aria-hidden','true');
}
function showShop(amount){
  const missing=Math.max(0,routes[plannedMode][3]-profile.shards);
  const count=amount??(missing||1);
  const price=count*shardPrice,available=Math.floor(profile.gold/shardPrice);
  const choose=(n,label,disabled=false)=>button('selectShards',label,false,`data-i="${n}" ${inactive(disabled)}`);
  const options=[1,10,50,200].filter(n=>n!==missing).map(n=>choose(n,n+' 枚')).join('');
  const balance=price<=profile.gold?'购买后剩余 '+number(profile.gold-price)+' 金币':'还差 '+number(price-profile.gold)+' 金币';
  historyLayer.innerHTML=`<article class="dropSheet shopSheet" role="dialog" aria-modal="true" aria-label="购买魔晶">
    <header><strong>购买魔晶</strong><button class="close" data-act="dismissShop" aria-label="取消购买">×</button></header>
    <div class="shopPrice"><i class="crystal"></i><b>1 枚魔晶</b><span>＝</span><i class="coin"></i><b>${number(shardPrice)} 金币</b></div>
    <p>持有金币 ${number(profile.gold)}　·　持有魔晶 ${number(profile.shards)} 枚</p>
    <div class="shopOptions">${options}${missing?choose(missing,'补足本关 '+missing+' 枚'):''}</div>
    <div class="shopQuantity">${choose(count-10,'−10',count<=10)}${choose(count-1,'−1',count<=1)}
      <b>${number(count)} 枚</b>${choose(count+1,'+1',count>=available)}${choose(count+10,'+10',count+10>available)}</div>
    <div class="shopBalance">${balance}　${choose(available,'最多可买 '+number(available)+' 枚',!available)}</div>
    <footer>${button('dismissShop','取消')}${button('buyShards','花费 '+number(price)+' 金币购买',count<=available,
      `data-i="${count}" ${inactive(count>available)}`)}</footer>
  </article>`;
  openSheet();
}
function showPotential(){
  const s=game.stat,g=profile.activeSet;
  const steps=potentialTiers.map(([need])=>need);
  for(let n=35;n<=(slots.length-1)*5;n+=5) steps.push(n);
  const milestones=steps.map(need=>`<div class="${s.n>=need?'reached':''}">
    <b>${need}</b><i></i><span>+${potentialBonus(need)}%</span></div>`).join('');
  const weapon=tier(profile.gear[0])===4?1:0;
  historyLayer.innerHTML=`<article class="dropSheet potentialSheet" role="dialog" aria-modal="true" aria-label="潜能详情">
    <header><strong>潜能详情</strong><button data-act="backToCodex" class="close" aria-label="返回图鉴">×</button></header>
    <div class="spread"><div><b>${sets[g][0]}　${potentialLabel(s)}</b><p>${nextPotential(s)}</p></div>
      <strong>攻击 +${Math.round(s.bonus*100)}%</strong></div>
    <div class="milestones"><div>潜能<i></i>攻击</div>${milestones}</div>
    <p>同套装备每件计入潜能。神器 2 点，史诗 3 点，传世 4 点，超凡 5 点。班图族和武器不计点。</p>
    <p>潜能达到 30 点后，每增加 5 点，攻击再提高 10%。</p>
    <div class="spread"><div><b>超凡加成</b><p>已穿戴超凡套装部件 ${profile.gear.slice(1).filter(id=>tier(id)===4).length} 件，超凡武器 ${weapon} 件</p></div>
      <strong class="breakthrough">最终伤害 +${s.finalDamage}%</strong></div>
    <p>每件超凡增加 ${damagePerTranscendent}% 最终伤害。套装的 11 个部位都能掉落超凡，超凡武器可锻造或在日蚀王座获得。</p>
    </article>`;
  openSheet();
}
function dropCell(it,q){
  const {id,slot}=it;
  if(!canDropQuality(it,q)) return '<i class="unavailable" aria-label="无此品质"></i>';
  const n=acquiredCount(id,q),held=tier(id)===q,worn=held && profile.gear[slot]===id;
  const lit=isCollected(id,q);
  const label=`${it.name} · ${tiers[q]}，${lit?sourceLabel(id,q):'未收集'}${worn?'，穿戴中':''}`;
  return `<button class="dropCell ${lit?'lit':''}" data-act="pickDrop" data-id="${id}" data-q="${q}"
    aria-label="${label}" aria-pressed="false">${tile(it.icon)}
    ${worn?'<span>穿戴中</span>':''}
    ${lit?`<b class="${n>=10000?'long':''}">${n?number(n):'✓'}</b>`:''}</button>`;
}
// 一个套装的列始终对应相同部位，筛掉已收集的格子时也不挪动其余图标。
function collectionSection(g,filter,missing){
  const list=groups[g];
  const rows=qualityOrder.filter(q=>filter<0 || q===filter).map(q=>{
    const visible=it=>canDropQuality(it,q) && (!missing || !isCollected(it.id,q));
    const count=list.filter(visible).length;
    if(!count) return '';
    return `<div class="dropRow" style="--q:${colors[q]}" data-q="${q}">
      <div class="qualityName">${tiers[q]}<small>${missing?'缺 '+count:qualityProgress(list,q)}</small></div>
      ${list.map(it=>visible(it)?dropCell(it,q):'<i aria-hidden="true"></i>').join('')}</div>`;
  }).join('');
  if(!rows) return '';
  return `<section data-group="${g}" style="--cols:${list.length}">
    <div class="dropHead"><b>${sets[g][0]}</b>${list.map(it=>`<span>${g===weaponGroup?it.name:slots[it.slot]}</span>`).join('')}</div>
    ${rows}</section>`;
}
function showCollection(filter=-1,missing=false){
  const stats=[-1,...qualityOrder].map(q=>{
    const entries=q<0?collectionEntries:collectionEntries.filter(it=>it.q===q);
    return {q,seen:collectedCount(entries),total:entries.length};
  });
  const {seen,total}=stats.find(s=>s.q===filter);
  const tabs=stats.map(({q,seen,total})=>{
    return `<button data-act="collection" data-i="${q}" aria-pressed="${q===filter}" style="--q:${colors[q]||'var(--gold)'}">
      ${tiers[q]||'全部'} <b>${seen}/${total}</b></button>`;
  }).join('');
  const content=groups.map((_,g)=>collectionSection(g,filter,missing)).join('');
  historyLayer.innerHTML=`<article class="dropSheet collectionSheet" role="dialog" aria-modal="true" aria-label="全部装备">
    <header><strong>全部装备</strong><button data-act="backToCodex" class="close" aria-label="返回图鉴">×</button></header>
    <div class="collectionTabs">${tabs}
      <button data-act="missingOnly" data-i="${filter}" aria-pressed="${missing}">只看未收集</button></div>
    <div class="collectionList" tabindex="0" aria-label="按套装和品质查看装备">${content||'<p>该分类已全部收集</p>'}</div>
    <footer><div><div class="dropInfo">${tiers[filter]||'全部'}　已收集 ${seen} / ${total} 种　·　还缺 ${total-seen} 种${content?'　·　点击装备查看获取记录':''}</div>
      <small>同一装备按品质分别点亮。班图族默认拥有，重复获取只增加件数。</small></div>
      <div class="dropAction">${button('backToCodex','返回图鉴')}</div></footer>
    </article>`;
  openSheet();
}
function showHistory(id,quality){
  const g=selectedSet,list=groups[g];
  const heading=g===weaponGroup?'获取详情':'掉落详情';
  const heads=list.map(it=>`<span>${g===weaponGroup?it.name:slots[it.slot]}</span>`).join('');
  const available=qualityOrder.filter(q=>list.some(it=>canDropQuality(it,q)));
  const rows=available.map(q=>`<div class="dropRow" style="--q:${colors[q]}" data-q="${q}">
    <div class="qualityName">${tiers[q]}<small>${qualityProgress(list,q)} 种</small><small>${number(qualityTotal(list,q))} 件</small></div>
    ${list.map(it=>dropCell(it,q)).join('')}</div>`).join('');
  const title=sets[g][0]+(g<suitCount?' 套装':'');
  const sum=qualityOrder.reduce((n,q)=>n+qualityTotal(list,q),0);
  const layout=g===weaponGroup?'compact':g===commonGroup?'commonDrops':'';
  historyLayer.innerHTML=`<article class="dropSheet ${layout}" role="dialog" aria-modal="true" aria-label="${title}${heading}" style="--cols:${list.length}">
    <header><strong>${heading}</strong><button data-act="backToCodex" class="close" aria-label="返回图鉴">×</button></header>
    <div class="dropNav">
      <button data-act="stepSet" data-i="-1" aria-label="上一组"></button>
      <b>${title}</b><span>共 ${number(sum)} 件</span>
      <button data-act="stepSet" data-i="1" aria-label="下一组"></button>
    </div>
    <div class="dropHead"><span>品质</span>${heads}</div>
    ${rows}
    <footer><div><div class="dropInfo"></div><small>${profile.dropStart?countFrom()+'　·　':''}${g===weaponGroup?'掉落和锻造都计入图鉴，':''}同品质重复只加件数。</small></div>
      <div class="dropAction"></div></footer>
    </article>`;
  openSheet();
  $('.dropInfo').textContent=g===commonGroup?'每轮必掉一件班图族装备，默认拥有的装备不计入掉落。':
    g===weaponGroup?'超凡武器可锻造，或在日蚀王座掉落（合计约 '+throneWeaponPercent+'）。':setSummary(g);
  $('.dropAction').innerHTML=g===weaponGroup?button('routes','选择深渊',true):setButton(g);
  if(items[id]) pickDrop(id,quality);
}
function sourceLabel(id,q){
  if(q>0 && isCollected(id,q) && !acquiredCount(id,q)) return '旧档已收集 · 次数未记录';
  return (items[id].set===commonGroup?'默认拥有 · ':'')+'掉落 '+number(dropCount(id,q))+' 件'+(items[id].set===weaponGroup?' · 锻造 '+forgeCount(id,q)+' 件':'');
}
function pickDrop(id,q){
  const it=items[id],owned=tier(id);
  $('.dropCell[aria-pressed=true]')?.setAttribute('aria-pressed','false');
  $(`.dropCell[data-id="${id}"][data-q="${q}"]`).setAttribute('aria-pressed','true');
  const state=!isCollected(id,q)?'该品质未收集':owned===q?(profile.gear[it.slot]===id?'穿戴中':'已持有'):'已收集';
  $('.dropInfo').innerHTML=`<b style="color:${colors[q]}">${tiers[q]}　${it.name}</b>　${sourceLabel(id,q)}　<small>${state}</small>`;
  if($('.collectionSheet')) $('.dropAction').innerHTML=button('locateItem','定位装备',true,`data-id="${id}"`);
}
function rateRow(q){
  const level=profile.rateLevels[q],maxed=level>=maxRateLevel,cost=rateCost(q);
  const nextLevels=profile.rateLevels.slice();
  if(!maxed) nextLevels[q]++;
  const odds=routes.map((_,m)=>{
    const current=rateLabel(q,m),next=rateLabel(q,m,nextLevels);
    return `<div class="rateValue"><b>${current}</b><small>${m===3 && q===4?'通关必掉':current==='100%'?'已达上限':maxed?'已满级':'下级 '+next}</small></div>`;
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
    '四个深渊共享　·　每级增加基础概率的 20%　·　最高 10 倍';
  const tip=talentTab?'收益天赋只影响金币和魔晶。':'星轨迷宫的传世、超凡各判定两次，表中为每轮实际掉率。';
  return `<div class="body"><div class="talentTabs">${tabs}<span>${intro}</span></div>
    ${talentTab?resourceTalents():dropTalents()}
    <footer><div>${tip}<small>${game.active?'本轮已开始，升级从下一轮生效。':'天赋在每轮开战时生效。'}</small></div>
      ${button('routes','选择深渊')}${button('close',game.cleared?'返回结算':'返回战场',true)}</footer></div>`;
}
function routesPage(){
  const m=plannedMode,cost=routes[m][3],shortfall=cost-profile.shards;
  const menu=routes.map(([name,type,target,cost],i)=>{
    const boss=bossProfiles[i];
    const reward=['通关获得 1 枚魔晶','星锻石 '+stoneRangeText(1)+' 个','传世、超凡各有两次机会','必掉超凡 · 星锻石 '+stoneRangeText(3)+' 个'][i];
    const info=boss?`每 ${boss.heavyEvery} 次攻击触发一次重击`:'积攒魔晶，挑战领主';
    const fight=boss?`生命 ${number(boss.hp)} · 攻击 ${number(boss.damage)}`:'清剿魔物，击破深渊魔晶';
    return `<button class="route ${m===i?'selected':''}" data-act="mode" data-i="${i}">
      <canvas width="600" height="210" class="routePic"></canvas><em>${i===3?'推荐全身传世':'单次掉率 ×'+routeFactors[i]}</em>
      <strong>${name}</strong><small>${type}</small>
      <p><span>${target}</span>${fight}<br>${info}</p><div class="routeReward">${reward}</div>
      <b>${cost?'消耗 '+cost+' 魔晶':'免费挑战'}</b></button>`;
  }).join('');
  const rates=qualityOrder.map(q=>`<b style="color:${colors[q]}">${tiers[q]} ${rateLabel(q,m)}</b>`).join('');
  const note=shortfall>0?`还差 ${shortfall} 枚魔晶，可用金币补足。`:'超凡武器可用星锻石锻造。';
  const guide=['每轮最多掉落 5 件，必含一件班图族稀有装备。同一件套装装备再次掉落时，自动保留最高品质。',
    `持有星锻石 ${number(profile.stones)} 个。前往「装备图鉴 · ${sets[weaponGroup][0]}」锻造，传世升超凡需 ${forgeCosts[3]} 个。`,
    '建议穿戴史诗套装。传世、超凡各独立判定两次，每档最多掉一件。下方已计入两次机会。',
    `当前潜能 ${game.stat.n} 点，${throneThreshold} 点可破盾。每差 1 点，永夜邪龙减伤 6%，最多 40%。${game.stat.throneGuard?'当前减伤 '+game.stat.throneGuard+'%。':'已破除护盾。'}`][m];
  return `<div class="body"><div class="routesList">${menu}</div>
    <div class="target"><p>${guide}</p></div>
    <div class="rateBand">每轮实际掉率${rates}</div>
    <p class="muted">${game.active?'切换将重开本轮，未通关不扣魔晶。':'魔晶仅在通关时扣除。'}　${m===3?'必掉 1 件超凡，其中武器约占 '+throneWeaponPercent+'。　':''}${note}</p>
    <footer>${button('close','返回')}${shortfall>0?button('shop','补足 '+shortfall+' 枚魔晶',profile.gold>=shortfall*shardPrice):''}
      ${button('enter',shortfall>0?'魔晶不足 · 先刷圣庭':'进入深渊',shortfall<=0 || profile.gold<shortfall*shardPrice)}</footer></div>`;
}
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
    <p>${win?`用时 ${b.elapsed.toFixed(1)} 秒　·　${b.maxCombo} 连击　·　金币 +${number(b.gold)}　·　魔晶 +${b.shards}${cost?' / 消耗 '+cost:''}${b.stones?'　·　<b class="breakthrough">星锻石 +'+b.stones+'</b>':''}`:
      b.mode===3?`挑战失败不扣魔晶。潜能达到 ${throneThreshold} 点可破除护盾，留好${skillName(4)}躲开重击。`:`留意魔物的红圈，用${skillName(4)}躲开攻击。`}</p></div>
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
  if(['codex','pause','routes','talent','cloud','heroes'].includes(act)) return openPanel(act);
  if(act==='pickSlot'){
    chosenSlot=btn.dataset.slot;
    for(const el of $$('.roleSlot[data-hero]')) el.setAttribute('aria-pressed',el===btn);
    const enter=$('[data-act=enterHero]');
    enter.disabled=false;enter.textContent='进入游戏';
    return;
  }
  if(act==='createRole'){
    createSlot=btn.dataset.slot;
    chosenHero='blade';
    return openPanel('create');
  }
  if(act==='confirmRole'){
    const name=$('#roleName').value.trim();
    if(!validHeroName(name)) return notice('角色名需 1～8 个字，可用汉字、字母、数字、下划线或间隔号');
    const slot=createHero(chosenHero,name,createSlot);
    if(!slot) return notice('角色名或位置已被占用');
    save();
    chosenSlot=slot;
    modal='heroes';panel();sfx.play('upgrade');
    return;
  }
  if(act==='pickHero' && Object.hasOwn(heroes,btn.dataset.hero)){
    chosenHero=btn.dataset.hero;
    for(const card of $$('.heroCard')) card.setAttribute('aria-pressed',card===btn);
    return;
  }
  if(act==='enterHero') return enterHero(btn);
  if(modal==='cloud' && act!=='close') return cloudAction(act);
  if(act==='auto') return toggleAuto();
  if(act==='close') return closePanel();
  if(modal==='routes' && act==='shop') return showShop();
  if(modal==='routes' && historyLayer.contains(btn)){
    if(act==='dismissShop') return closeHistory();
    if(act==='selectShards') return showShop(i);
    if(act==='buyShards'){
      if(!buyShards(i)) return notice('金币不足');
      closeHistory();
      save();updateHud();panel();
      return notice('购买成功 · 魔晶 +'+number(i));
    }
  }
  if(act==='again') return newBattle();
  if(act==='full'){
    const op=document.fullscreenElement?document.exitFullscreen?.():document.documentElement.requestFullscreen?.();
    if(op) op.catch(()=>notice('当前浏览器不支持全屏'));
    else notice('当前浏览器不支持全屏');
    return;
  }
  if(act==='repeat'){
    if(auto && profile.repeat){auto=false;profile.repeat=false;}
    else{auto=true;profile.repeat=true;game.repeatTime=repeatDelay;}
    save();updateRepeat();return;
  }
  if(act==='setting'){
    const key=btn.dataset.key;
    profile[key]=!profile[key];
    if(key==='repeat' && profile.repeat) game.repeatTime=repeatDelay;
    sfx.set(profile.sound,profile.music);
    save();updateRepeat();
  }
  if(act==='select') selectItem(id);
  if(act==='equipWeapon' || act==='autoWeapon'){
    if(!setWeapon(act==='autoWeapon'?null:id)) return;
    selectItem(profile.gear[0]);
    updateGearStats();
    return notice((profile.weaponId===null?'已恢复自动穿戴':'已手动选用')+' · '+items[profile.gear[0]].name);
  }
  if(act==='forgeWeapon'){
    if(!forgeWeapon(id)) return;
    updateGearStats();
    sfx.play('upgrade');
    return notice('锻造成功 · '+tiers[tier(id)]+' '+items[id].name);
  }
  if(act==='potential') return showPotential();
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
  if(act==='set') selectGroup(i);
  if(act==='progressTab'){
    progressTab=i;
    return panel(true);
  }
  if(act==='history') return showHistory();
  if(act==='collection') return showCollection(i,!!$('.collectionTabs [data-act=missingOnly][aria-pressed=true]'));
  if(act==='missingOnly') return showCollection(i,btn.getAttribute('aria-pressed')!=='true');
  if(act==='locateItem'){
    closeHistory();
    selectItem(id);
    return panel();
  }
  if(act==='pickDrop') return pickDrop(id,+btn.dataset.q);
  if(act==='backToCodex') return closeHistory();
  if(act==='stepSet'){
    selectGroup((selectedSet+i+sets.length)%sets.length);
    panel();
    return showHistory();
  }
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
  if(act==='mode') plannedMode=i;
  if(act==='enter'){
    profile.mode=plannedMode;save();closePanel();newBattle();
    return;
  }
  panel();
}
document.addEventListener('fullscreenchange',()=>{if(modal==='pause') panel();});
