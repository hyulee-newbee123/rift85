'use strict';
// 图集在页面内按需缓存。浏览器禁用存储时仍可正常联网游玩。
const bundledArt=location.protocol==='file:' || location.hostname==='appassets.androidplatform.net';
const artCache=(async()=>{
  try{
    if(!bundledArt && 'caches' in window) return await caches.open('rift85-art-1');
  }catch{}
  return null;
})();
const pendingArt=new Map();
function fetchImage(url,onProgress){
  return new Promise((resolve,reject)=>{
    const req=new XMLHttpRequest();
    req.open('GET',url);
    req.responseType='blob';
    req.timeout=45000;
    req.onprogress=e=>{
      if(e.lengthComputable && e.total) onProgress(e.loaded/e.total);
    };
    const failed=()=>reject(new Error('图片加载失败 '+url));
    req.onerror=req.ontimeout=req.onabort=failed;
    req.onload=()=>req.status===200 && req.response.size?resolve(req.response):failed();
    req.send();
  });
}
async function decodeArt(name,onProgress){
  const url='art/'+name+'.webp',cache=await artCache;
  let saved;
  if(cache){
    try{ saved=await (await cache.match(url))?.blob(); }catch{}
  }
  async function decode(blob){
    const img=new Image();
    img.src=blob?URL.createObjectURL(blob):url;
    try{ await img.decode(); }
    catch(err){ if(blob) URL.revokeObjectURL(img.src); throw err; }
    return img;
  }
  if(bundledArt) return decode();
  if(saved){
    try{ return await decode(saved); }
    catch{ cache.delete(url).catch(()=>{}); }
  }
  const blob=await fetchImage(url,onProgress);
  const img=await decode(blob);
  // 先验证能解码，再缓存。配额已满时不影响本局。
  if(cache) cache.put(url,new Response(blob)).catch(()=>{});
  return img;
}
function loadArt(name,onProgress=()=>{}){
  if(art[name]) return Promise.resolve(art[name]);
  if(!pendingArt.has(name)){
    const pending=decodeArt(name,onProgress).then(img=>{
      const frames={dragon:2,duelist:1};
      if(frames[name]){
        // 透明边缘预乘一次，避免角色切帧时叠出底色方框。
        const sheet=document.createElement('canvas');
        sheet.width=img.width;sheet.height=img.height;
        const c=sheet.getContext('2d');
        c.drawImage(img,0,0);c.globalCompositeOperation='destination-in';
        for(let i=0;i<frames[name];i++) c.drawImage(img,0,0);
        art[name]=sheet;
      }else art[name]=img;
      if(['icons','gear','arsenal','grimoire','eclipse','lobby','vanguard'].includes(name)||name.startsWith('suits')){
        document.documentElement.style.setProperty('--'+name,'url("'+img.src+'")');
      }
      return art[name];
    }).finally(()=>pendingArt.delete(name));
    pendingArt.set(name,pending);
  }
  return pendingArt.get(name);
}
function sceneImage(mode){
  const name=scenes[mode];
  return art[name]||art[name+'-small'];
}
function loadScene(mode){
  // 切关与连刷不等待高清背景，下载完成的下一帧自动替换预览。
  const name=scenes[mode];
  if(!art[name]) loadArt(name).catch(()=>{});
  const boss=[null,null,'duelist','dragon'][mode];
  if(boss) loadArt(boss).catch(()=>{});
  loadHero(profile.heroId).catch(()=>{});
}
function loadHero(id){
  // 站姿和回旋斩可以在基础骨架就绪后补入，弱网下不阻塞进入游戏。
  loadArt('stance').catch(()=>{});
  if(id==='blade'){
    for(const name of ['hero','whirl']) loadArt(name).catch(()=>{});
    return loadArt(actorAtlas[id]);
  }
  return Promise.all([actorAtlas[id],id==='mage'?'grimoire':'arsenal'].map(name=>loadArt(name)));
}
function preloadExtras(){
  // 首屏就绪后再缓存备用角色和各套装，避免堵住启动所需的资源。
  const names=['lobby','vanguard','marksman','sorceress','arsenal','grimoire','hero','whirl','duelist','dragon',...Array.from({length:5},(_,i)=>'suits'+i)];
  async function worker(){
    while(names.length) await loadArt(names.shift()).catch(()=>{});
  }
  worker();worker();
}
window.addEventListener('online',()=>{
  if(!game) return;
  loadScene(game.mode);
  loadArt('eclipse').catch(()=>{});
  preloadExtras();
});

async function prepareArt(){
  const mode=playableMode(profile.mode),scene=scenes[mode];
  const required=['runner','foes','strike','icons','gear',scene];
  loadArt('stance').catch(()=>{});
  if(profile.heroId==='blade') required.push('vanguard');
  if(profile.heroId==='gunner') required.push('marksman','arsenal');
  if(profile.heroId==='mage') required.push('sorceress','grimoire');
  loadArt('eclipse').catch(()=>{});
  const fractions=required.map(()=>0);
  function report(i,value){
    fractions[i]=value;
    const ratio=fractions.reduce((a,b)=>a+b,0)/required.length;
    $('.loadTrack div').style.transform='scaleX('+ratio+')';
    $('.loadInfo b').textContent=Math.floor(ratio*100)+'%';
  }
  $('#retry').hidden=true;
  $('.loadInfo small').textContent='正在进入 · '+routes[mode][0];
  // 选关预览也用于断网时的场景。预览失败不阻塞其他场景。
  const previews=scenes.map((name,i)=>loadArt(name+'-small').then(img=>{
    if(i===mode) $('#loading').style.setProperty('--cover','url("'+img.src+'")');
    return img;
  }).catch(()=>null));
  const results=await Promise.allSettled(required.map(async (name,i)=>{
    try{
      await loadArt(name,f=>report(i,.96*f));
    }catch(err){
      if(name!==scene || !await previews[mode]) throw err;
    }
    report(i,1);
  }));
  if(results.some(result=>result.status==='rejected')){
    $('.loadInfo small').textContent='部分资源未加载，请检查网络';
    $('#retry').hidden=false;
    return false;
  }
  return true;
}

// 独立缓存启动文件，不让首次加载依赖服务工作线程的安装。
if(!bundledArt && 'serviceWorker' in navigator){
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
  },{once:true});
}
