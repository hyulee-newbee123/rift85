'use strict';
// 旧版单角色存档沿用剑士，缺失的共享材料及武器选择由 restoreProfile 补齐。
function validProfile(p){
  const object=v=>v!=null && typeof v==='object' && !Array.isArray(v);
  const uint=(v,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v) && v>=0 && v<=max;
  const array=(v,n,fn)=>Array.isArray(v) && v.length===n && v.every(fn);
  const itemMap=(v,fn)=>object(v) && Object.entries(v).every(([id,x])=>
    Object.hasOwn(items,id) && fn(items[id],x));
  const validHero=h=>typeof h.heroId==='string' && Object.hasOwn(heroes,h.heroId) && validHeroName(h.heroName) &&
    ['runs','record','dropStart'].every(k=>uint(h[k])) && h.dropStart<=h.runs &&
    uint(h.mode,routes.length-1) && isWearableSet(h.activeSet) &&
    array(h.talents,talents.length,v=>uint(v,5)) &&
    array(h.rateLevels,tiers.length,v=>uint(v,maxRateLevel)) && h.rateLevels[0]===0 &&
    itemMap(h.book,(it,q)=>uint(q,tiers.length-1) && canDropQuality(it,q)) &&
    (h.legacyGrades===undefined || itemMap(h.legacyGrades,(it,q)=>
      uint(q) && canDropQuality(it,q) && q<h.book[it.id])) &&
    (h.weaponId==null || (uint(h.weaponId) && items[h.weaponId]?.slot===0 && h.book[h.weaponId]!=null)) &&
    groups[commonGroup].every(it=>h.book[it.id]===0) &&
    array(h.gear,slots.length,(id,slot)=>uint(id) && items[id]?.slot===slot && h.book[id]!=null) &&
    // 接受旧版存档字段，加载后删除。新档的锻造记录必须属于本人持有的职业武器，且逐档不重复。
    (h.tuning===undefined || itemMap(h.tuning,(it,v)=>uint(v,2) && h.book[it.id]>0)) &&
    (h.forged===undefined || itemMap(h.forged,(it,v)=>it.set===weaponGroup && h.book[it.id]>=2 &&
      Array.isArray(v) && v.length>0 && v.every((q,i)=>uint(q,h.book[it.id]) && q>=2 && (!i || q>v[i-1])))) &&
    // 旧版套装、武器曾掉落稀有，不能用当前掉落池回查全部历史。
    itemMap(h.dropCounts,(it,v)=>array(v,tiers.length,n=>uint(n)) && (it.set!==weaponGroup || !v[4] || h.book[it.id]===4)) &&
    Array.isArray(h.recent) && h.recent.length<=library.length &&
    h.recent.every(id=>uint(id) && h.book[id]!=null);
  if(!object(p) || !Object.keys(p).every(k=>k==='tuning' || Object.hasOwn(profile,k))) return false;
  if(!uint(p.gold) || !uint(p.shards) || (p.stones!==undefined && !uint(p.stones)) ||
     !['sound','music','shake','repeat'].every(k=>typeof p[k]==='boolean')) return false;
  // 旧档完全没有角色栏。新档缺少部分角色信息时不能误当成旧档读取。
  if(['slotId','heroId','heroName'].every(k=>!Object.hasOwn(p,k))){
    return (p.reserves===undefined || (object(p.reserves) && !Object.keys(p.reserves).length)) &&
      validHero({...p,heroId:'blade',heroName:heroes.blade.name});
  }
  if(!slotIds.includes(p.slotId) || !validHero(p) || !object(p.reserves) ||
     Object.keys(p.reserves).length>=slotIds.length) return false;
  // 同职业可以有多个角色，但角色名必须唯一。备用栏只保留完整的个人进度。
  const names=new Set([p.heroName]);
  for(const [slot,h] of Object.entries(p.reserves)){
    if(!slotIds.includes(slot) || slot===p.slotId || !object(h) ||
       !Object.keys(h).every(k=>k==='tuning' || heroKeys.includes(k)) ||
       !heroKeys.every(k=>k==='forged' || k==='legacyGrades' || (Object.hasOwn(h,k) && h[k]!==undefined)) ||
       !validHero(h) || names.has(h.heroName)) return false;
    names.add(h.heroName);
  }
  return true;
}
const cloud=window.cloud=(()=>{
  const config=window.RIFT85_CLOUD||{};
  const enabled=!!(config.url && config.publishableKey?.startsWith('sb_publishable_'));
  const copy=p=>JSON.parse(JSON.stringify(p));
  // Postgres jsonb 会调整备用角色的字段顺序，比较时按键取值，兼容旧版缺失的默认字段。
  const defaults=newProfile();
  function sameData(a,b){
    if(a===b) return true;
    if(!a || !b || typeof a!=='object' || typeof b!=='object' || Array.isArray(a)!==Array.isArray(b)) return false;
    const keys=Object.keys(a);
    return keys.length===Object.keys(b).length && keys.every(k=>Object.hasOwn(b,k) && sameData(a[k],b[k]));
  }
  function same(left,right){
    const a=migrateProfile(left),b=migrateProfile(right);
    return Object.keys(defaults).every(key=>sameData(a[key]??defaults[key],b[key]??defaults[key]));
  }
  let client,account,guest,message='',recovery=false;
  function refresh(){
    const button=$('#cloudSave');
    const synced=account?.local?.revision>0 && message==='已同步' && !account.local.dirty;
    const pending=account && !synced && (account.conflict || account.local?.dirty || !account.local || account.local.revision>0);
    button.classList.toggle('synced',!!synced);
    button.classList.toggle('alert',!!pending && !account.busy);
    button.querySelector('span').textContent=account?.conflict?'选档':synced?'已同步':account?.busy?'同步中':pending?'待同步':'存档';
    button.title=account?'账号与存档 · '+message:'账号与存档';
    if(modal==='cloud' || modal==='start') panel();
  }
  function status(text){
    message=text;
    refresh();
  }
  function switchProfile(data){
    if(modal) closeHistory();
    restoreProfile(copy(data));
    selectedSet=profile.activeSet;
    selectedId=groups[selectedSet][0].id;
    plannedMode=profile.mode;
    auto=false;
    sfx.set(profile.sound,profile.music);
    newBattle();
    draw();
    if(modal) panel();
  }
  function store(a){
    try{
      const previous=localStorage.getItem(a.key);
      // 同一浏览器的另一个标签可能已有尚未上传的进度。
      if(previous && previous!==a.cached){
        const other=JSON.parse(previous);
        if(other.dirty && !same(other.profile,a.local.profile)){
          if(!a.local.dirty) return;
          localStorage.setItem(a.key+'.backup',JSON.stringify(other.profile));
          notice('已备份另一标签页的进度，请只打开一个游戏页面');
        }
        if(!a.local.dirty && other.revision>a.local.revision) return;
      }
      const next=JSON.stringify(a.local);
      localStorage.setItem(a.key,next);
      a.cached=next;
      writable=true;
    }catch{
      writable=false;
      notice('本机存储失败，请先导出备份');
    }
  }
  function apply(a,row){
    if(!a.local) guest=copy(profile);
    a.local={revision:row.revision,updated_at:row.updated_at,profile:row.profile||newProfile(),dirty:false};
    a.conflict=null;
    store(a);
    if(!same(profile,a.local.profile)) switchProfile(a.local.profile);
    status(row.revision?'已同步':'下一次进度变化时自动上传');
  }
  function conflict(a,row){
    a.conflict=row;
    status(a.local?'两端进度不同，请选择要保留的存档':'请选择这个账号要使用的进度');
    if(modal!=='cloud') openPanel('cloud');
  }
  function schedule(a,delay){
    clearTimeout(a.timer);
    if(!a.conflict) a.timer=setTimeout(()=>sync(a),delay);
  }
  function saveAccount(){
    const a=account;
    a.local.profile=copy(profile);
    a.local.dirty=true;
    store(a);
    if(!a.conflict){
      status('等待上传');
      schedule(a,400);
    }
  }
  // 每个账号一次只执行一个请求。写入时提交上次读到的版本，绝不盲写。
  async function sync(a=account){
    if(!a || a!==account || a.busy || recovery) return;
    clearTimeout(a.timer);
    a.busy=true;
    const sending=a.local?.dirty && !a.conflict;
    const sent=sending?a.local.profile:null;
    const args={p_account:a.id};
    if(sending){
      if(!validProfile(sent)){
        a.busy=false;
        return status('本机存档格式异常，已暂停上传');
      }
      args.p_expected=a.local.revision;
      args.p_profile=sent;
    }
    status(sending?'正在上传…':'正在读取云存档…');
    try{
      const {data:row,error}=await client.rpc(sending?'rift85_write':'rift85_read',args)
        .abortSignal(AbortSignal.timeout(12000));
      if(account!==a) return;
      if(error) throw error;
      if(!row || !Number.isInteger(row.revision) || row.revision<0 ||
        (row.revision===0?row.profile!==null:!validProfile(row.profile))){
        return status('云存档格式异常，已停止同步。本机进度已保留。');
      }
      if(sending && !row.conflict){
        a.local.revision=row.revision;
        a.local.updated_at=row.updated_at;
        // 请求进行时又存了一次，新的进度也要上传。
        a.local.dirty=a.local.profile!==sent;
        store(a);
        if(a.local.dirty) schedule(a,0);
        return status(a.local.dirty?'等待上传':'已同步');
      }
      const remote=row.profile||newProfile();
      if(same(profile,remote)){
        return apply(a,row);
      }
      if(!a.local){
        if(!same(profile,newProfile()) || game.active) return conflict(a,row);
        return apply(a,row);
      }
      if(row.revision===a.local.revision && !row.conflict){
        if(a.local.dirty) schedule(a,0);
        return status(a.local.dirty?'等待上传':'已同步');
      }
      if(a.local.dirty || game.active || row.revision<a.local.revision) return conflict(a,row);
      apply(a,row);
      notice('已读取其他设备的进度');
    }catch(error){
      if(account!==a) return;
      if(error.code==='PGRST202') status('存档服务尚未初始化，请联系游戏管理员');
      else if(error.code==='42501' || error.code==='PGRST301') status('登录状态已失效，请退出后重新登录');
      else{
        status(a.local?'连接失败，进度暂存本机，稍后重试':'暂时无法读取云档，当前使用游客进度');
        schedule(a,15000);
      }
    }finally{
      a.busy=false;
      if(account===a) refresh();
    }
  }
  function choose(local){
    const a=account,row=a?.conflict;
    if(!row || a.busy) return;
    const other=local?row.profile:profile;
    try{
      if(other) localStorage.setItem(a.key+'.backup',JSON.stringify(other));
    }catch{ return status('无法备份旧进度，请先释放浏览器空间'); }
    if(!local) return apply(a,row);
    if(!a.local) guest=copy(profile);
    a.conflict=null;
    a.local={revision:row.revision,updated_at:row.updated_at};
    saveAccount();
    sync(a);
  }
  function sessionChanged(event,session){
    const user=session?.user;
    if(event==='PASSWORD_RECOVERY') recovery=true;
    if(user?.id===account?.id){
      if(recovery) openPanel('cloud');
      return;
    }
    if(account){
      clearTimeout(account.timer);
      if(account.local) switchProfile(guest);
      account=null;
      message='';
    }
    if(!user){
      recovery=false;
      return refresh();
    }
    guest=copy(profile);
    const key=KEY+'.account.'+user.id;
    const a=account={key,id:user.id,email:user.email,local:null,conflict:null,busy:false};
    try{
      a.cached=localStorage.getItem(key);
      const saved=JSON.parse(a.cached);
      if(saved && (saved.revision>0 || saved.dirty) &&
         Number.isInteger(saved.revision) && saved.revision>=0 &&
         typeof saved.dirty==='boolean' && validProfile(saved.profile)){
        a.local=saved;
        if(!same(profile,saved.profile)) switchProfile(saved.profile);
      }
    }catch{}
    if(recovery) return openPanel('cloud');
    sync(a);
  }
  function start(){
    if(!enabled) return;
    try{
      client=window.supabase.createClient(config.url,config.publishableKey,{
        auth:{storageKey:'rift85.auth.'+new URL(config.url).host,detectSessionInUrl:true}
      });
      client.auth.onAuthStateChange((event,session)=>{
        // 等待 Supabase 释放会话锁，再访问数据库。
        setTimeout(()=>sessionChanged(event,session),0);
      });
    }catch{ status('无法初始化账号服务，请检查云端配置'); }
    window.addEventListener('online',()=>sync());
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden || account?.local?.dirty) sync();
    });
  }
  async function auth(action,email,password){
    const api=client.auth;
    const redirectTo=config.redirectTo || location.origin+location.pathname;
    let result;
    if(action==='register') result=await api.signUp({email,password,options:{emailRedirectTo:redirectTo}});
    if(action==='login') result=await api.signInWithPassword({email,password});
    if(action==='logout') result=await api.signOut({scope:'local'});
    if(action==='reset') result=await api.resetPasswordForEmail(email,{redirectTo});
    if(action==='change') result=await api.updateUser({password});
    if(result.error) throw result.error;
    if(action==='change'){
      recovery=false;
      sync();
      return '密码已更新';
    }
    if(action==='register' && !result.data.session) return '请查收验证邮件，验证后用邮箱登录';
    if(action==='reset') return '请查看邮箱并打开重置链接';
    return '';
  }
  return {start,auth,enabled,sync:()=>sync(),choose,save:saveAccount,
    savingAccount:()=>!!account?.local,
    get account(){return account;},get message(){return message;},get recovery(){return recovery;},
    get available(){return !!client;},
    canImport:()=>!account || (account.local && !account.busy && !account.local.dirty && !account.conflict && !recovery),
    importSave(data){
      if(!this.canImport() || !validProfile(data)) return false;
      try{
        localStorage.setItem((account?.key||KEY)+'.backup',JSON.stringify(profile));
        if(!account) localStorage.setItem(KEY,JSON.stringify(data));
      }catch{return false;}
      switchProfile(data);
      writable=true;
      if(account) saveAccount();
      return true;
    }
  };
})();
