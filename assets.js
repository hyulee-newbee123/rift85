'use strict';
// 单文件入口和 App 都能直接读图，不依赖 XHR、Blob URL、缓存或服务工作线程。
const packedArt=window.RIFT85_ART;
const bundledArt=!!packedArt || location.protocol==='file:' || location.hostname==='appassets.androidplatform.net';
if(bundledArt) document.getElementById('compat')?.remove();
// 缓存偶尔会一直不返回结果。超时只跳过缓存，不动本地存档。
function readCache(read){
  let timer;
  const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),900);});
  return Promise.race([Promise.resolve().then(read),timeout]).catch(()=>null).finally(()=>clearTimeout(timer));
}
const artCache=!bundledArt && 'caches' in window ? readCache(()=>caches.open('rift85-art-1')) : null;
const pendingArt=new Map();
function fetchImage(url,onProgress){
  return new Promise((resolve,reject)=>{
    const req=new XMLHttpRequest();
    req.open('GET',url);
    req.responseType='blob';
    req.timeout=12000;
    req.onprogress=e=>{
      if(e.lengthComputable && e.total) onProgress(e.loaded/e.total);
    };
    const failed=()=>reject(new Error('图片加载失败 '+url));
    req.onerror=req.ontimeout=req.onabort=failed;
    req.onload=()=>req.status===200 && req.response?.size?resolve(req.response):failed();
    req.send();
  });
}
function openImage(src){
  // 部分内置浏览器能正常显示图片，但 img.decode() 会拒绝或挂起。
  return new Promise((resolve,reject)=>{
    const img=new Image();
    const timer=setTimeout(()=>finish(false),12000);
    function finish(ok){
      clearTimeout(timer);
      img.onload=img.onerror=null;
      if(ok && img.naturalWidth) resolve(img);
      else reject(new Error('图片读取失败'));
    }
    img.onload=()=>finish(true);
    img.onerror=()=>finish(false);
    img.src=src;
  });
}
async function openBlob(blob){
  const src=URL.createObjectURL(blob);
  try{ return await openImage(src); }
  catch(error){ URL.revokeObjectURL(src); throw error; }
}
async function decodeArt(name,onProgress){
  const url='art/'+name+'.webp';
  if(packedArt && packedArt[name]){
    // 部分容器限制 data URL 长度，只补取实际读不出的那张图。
    try{ return await openImage(packedArt[name]); }catch{ return openImage(url); }
  }
  if(bundledArt) return openImage(url);
  const cache=await artCache;
  if(cache){
    const saved=await readCache(async()=>(await cache.match(url))?.blob());
    if(saved){
      try{ return await openBlob(saved); }
      catch{ await readCache(()=>cache.delete(url)); }
    }
  }
  try{
    const blob=await fetchImage(url,onProgress);
    const img=await openBlob(blob);
    // 先验证能显示，再缓存。配额已满时不影响本局。
    if(cache) readCache(()=>cache.put(url,new Response(blob)));
    return img;
  }catch{
    // 绕过失败的 Blob 路径和可能损坏的 HTTP 缓存，直接用图片请求重试一次。
    return openImage(url+'?retry=1');
  }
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
  const names=['eclipse','lobby','vanguard','marksman','sorceress','arsenal','grimoire','hero','whirl','duelist','dragon',
    ...scenes.map(name=>name+'-small'),...Array.from({length:5},(_,i)=>'suits'+i)];
  async function worker(){
    while(names.length) await loadArt(names.shift()).catch(()=>{});
  }
  worker();worker();
}
window.addEventListener('online',()=>{
  if(!game) return;
  loadScene(game.mode);
  preloadExtras();
});

async function prepareArt(){
  const mode=playableMode(profile.mode),scene=scenes[mode];
  const required=['runner','foes','strike','icons','gear',actorAtlas[profile.heroId]];
  if(profile.heroId==='gunner') required.push('arsenal');
  if(profile.heroId==='mage') required.push('grimoire');
  const fractions=required.map(()=>0);
  function report(i,value){
    fractions[i]=Math.max(fractions[i],Math.min(1,value));
    const done=fractions.reduce((a,b)=>a+b,0)/required.length;
    const ratio=packedArt ? .9+.1*done : done;
    $('.loadTrack div').style.transform='scaleX('+ratio+')';
    $('.loadInfo b').textContent=Math.floor(ratio*100)+'%';
  }
  $('#retry').hidden=true;
  $('.loadInfo small').textContent='正在进入 · '+routes[mode][0];
  report(0,0);
  // 首屏只取当前关卡的缩略图。背景缺失时仍能进入，高清图就绪后自动替换。
  loadArt(scene+'-small').then(img=>{
    $('#loading').style.setProperty('--cover','url("'+img.src+'")');
  }).catch(()=>{});
  loadArt('eclipse').catch(()=>{});
  let next=0;
  const failed=[];
  async function worker(){
    while(next<required.length){
      const i=next++,name=required[i];
      try{
        await loadArt(name,f=>report(i,.96*f));
        report(i,1);
      }catch{ failed.push(name); }
    }
  }
  await Promise.all([worker(),worker(),worker()]);
  if(failed.length){
    $('.loadInfo small').textContent='加载失败 · '+failed[0]+(failed.length>1?' 等 '+failed.length+' 项':'');
    $('#retry').hidden=false;
    return false;
  }
  return true;
}

// 独立缓存启动文件，不让首次加载依赖服务工作线程的安装。
function cacheGameFiles(){
  if(!bundledArt && 'serviceWorker' in navigator){
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
  }
}
