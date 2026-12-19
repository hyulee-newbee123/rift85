'use strict';
let authPending=false;
function saveSummary(label,data){
  const count=collectedCount(collectionEntries,data);
  const hero=heroes[data.heroId??'blade'];
  return `<div class="saveSummary"><h3>${label} · ${data.heroName??hero.name}（${1+Object.keys(data.reserves??{}).length} 角色）</h3><strong>${number(data.runs)} 轮通关</strong>
    <div>金币 ${number(data.gold)}　·　魔晶 ${number(data.shards)}　·　图鉴 ${count} / ${collectionEntries.length}</div>
    <div>星锻石 ${number(data.stones??0)}　·　武器 ${data.weaponId==null?'自动穿戴':hero.weapons[data.weaponId-168]??items[data.weaponId].name}</div></div>`;
}
function cloudPage(){
  const a=cloud.account,remote=a?.conflict;
  const local=saveSummary(a?.local?'本机进度':'游客进度',profile);
  const account=a?'<div class="accountEmail"></div>':'';
  const email='<label>邮箱<input name="email" type="email" placeholder="输入邮箱地址" autocomplete="email" required maxlength="254"></label>';
  const password=`<label>${cloud.recovery?'新密码':'密码'}<input name="password" type="password" autocomplete="${cloud.recovery?'new':'current'}-password" placeholder="输入密码" required maxlength="128"></label>`;
  let body='',actions='';
  if(!cloud.available){
    body='<h3>本机自动存档</h3><p>通关、换装和升级时自动保存。清除浏览器数据前，请先导出备份。</p>';
    actions='此版本尚未连接云存档服务。换设备时可导出存档，再在新设备导入。';
  }else if(!a || cloud.recovery){
    body=`<form id="cloudAuth">${cloud.recovery?'':email}${password}
      <div class="authActions"><button class="btn gold" type="submit">${cloud.recovery?'更新密码':'登录'}</button>
      ${cloud.recovery?'':button('register','注册',false,'type="button"')+'<button type="button" data-act="reset">忘记密码</button>'}</div></form>`;
    actions=cloud.recovery?'请设置至少 8 位的新密码。':'注册密码至少 8 位。两台设备使用同一邮箱登录即可同步。';
  }else if(remote){
    body=remote.profile?saveSummary('云端进度',remote.profile):
      '<div class="saveSummary"><h3>云端进度</h3><strong>暂无存档</strong><div>可以沿用游客进度，也可以从头开始。</div></div>';
    const disabled=inactive(a.busy);
    actions=`<div class="saveChoices">${button('keepLocal',remote.profile?'用本机覆盖云端':'上传游客进度',false,disabled)}
      ${button('useRemote',remote.profile?'使用云端进度':'从头开始',true,disabled)}</div>`;
  }else{
    const stamp=a.local?.updated_at;
    body=`<h3>云端自动存档</h3><p>${stamp?'上次同步　'+new Date(stamp).toLocaleString('zh-CN'):'登录后自动读取账号进度'}</p>
      ${button('sync','立即同步',true,inactive(a.busy))}`;
    actions='换设备前请确认已同步。另一台设备回到游戏时会自动检查云存档。';
  }
  const more=button('import','导入存档',false,inactive(!cloud.canImport()))+
    '<input type="file" id="saveFile" accept=".json,application/json" hidden>'+
    (a?button('logout','退出登录',false,inactive(a.busy)):'');
  return `<div class="body">
    <div class="cloudGrid"><div>${local}${account}</div><div>${body}</div></div>
    <div class="saveStatus" role="status"></div><div class="saveHint">${actions}</div>
    <p class="muted">保留装备、天赋、货币和通关记录。切换存档会重开本轮，未结算的战斗不保存。</p>
    <footer>${button('export','导出存档')}${more}${inLobby?button('close','返回首页')+
      (a?.local && !remote?button('heroes','选择角色',true):''):button('pause','返回设置')+button('close','返回游戏',true)}</footer>
    </div>`;
}
function cloudFeedback(msg){
  const el=$('.saveStatus');
  if(el) el.textContent=msg;
  else if(msg) notice(msg);
}
function bindCloudPage(){
  const a=cloud.account;
  if(a) $('.accountEmail').textContent=a.email;
  cloudFeedback(!writable?'本机存储失败，请先导出备份':cloud.message);
  $('#cloudAuth')?.addEventListener('submit',e=>{
    e.preventDefault();
    cloudAction(cloud.recovery?'change':'login');
  });
  $('#saveFile')?.addEventListener('change',async e=>{
    const file=e.target.files[0];
    e.target.value='';
    if(!file) return;
    try{
      if(file.size>65536) throw new Error();
      const data=JSON.parse(await file.text());
      if(!validProfile(data)) throw new Error();
      if(modal!=='cloud' || a!==cloud.account || !cloud.canImport()) return;
      const target=a?'账号进度并同步到云端':'游客进度';
      if(!confirm('导入已通关 '+number(data.runs)+' 轮的存档？本轮将重开，存档将替换当前'+target+'。')) return;
      cloudFeedback(cloud.importSave(data)?(a?'已导入，等待上传':'已导入游客存档'):'导入失败，请检查浏览器存储空间');
    }catch{cloudFeedback('无法导入，请选择本游戏导出的有效 JSON 存档');}
  });
}
function exportProfile(){
  // Android WebView 由宿主调起系统文件选择器，导出内容与网页版一致。
  if(phoneApp){
    window.prompt('rift85-export',JSON.stringify(profile));
    return;
  }
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([JSON.stringify(profile)],{type:'application/json'}));
  link.download='rift85-'+profile.runs+'-'+Date.now()+'.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
async function cloudAction(action){
  if(action==='export') return exportProfile();
  if(action==='import') return $('#saveFile').click();
  if(action==='sync') return cloud.sync();
  if(action==='keepLocal' || action==='useRemote'){
    const local=action==='keepLocal';
    if(local && cloud.account.conflict?.profile && !confirm('确认用本机进度替换云端存档？其他设备下次同步时会读取此进度。')) return;
    if(!local && cloud.account.local && !confirm('确认替换本机账号进度并重开本轮？')) return;
    return cloud.choose(local);
  }
  if(authPending) return;
  const form=$('#cloudAuth'),email=form?.elements.email,password=form?.elements.password;
  if(action==='logout'){
    if(cloud.account?.local?.dirty && !confirm('尚有未上传的进度，退出后只会保留在本机。继续退出？')) return;
  }else{
    if(!form || (email && !email.reportValidity())) return;
    if(action!=='reset' && !password.reportValidity()) return;
    if(['register','change'].includes(action) && password.value.length<8) return cloudFeedback('密码至少需要 8 位');
  }
  authPending=true;
  cloudFeedback('正在处理…');
  try{
    const msg=await cloud.auth(action,email?.value.trim(),password?.value);
    if(msg) cloudFeedback(msg);
  }catch(error){
    const errors={
      invalid_credentials:'邮箱或密码不正确',email_not_confirmed:'请先在邮箱中确认注册',
      email_address_not_authorized:'暂时无法向此邮箱发送验证邮件，请联系游戏管理员',
      weak_password:'请设置更强的密码',over_email_send_rate_limit:'邮件发送过于频繁，请稍后再试',
      over_request_rate_limit:'操作过于频繁，请稍后重试',user_already_exists:'邮箱已注册，请直接登录'
    };
    cloudFeedback(errors[error.code]||'操作失败，请检查网络或稍后重试');
  }finally{authPending=false;}
}
