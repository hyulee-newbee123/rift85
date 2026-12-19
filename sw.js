'use strict';
// 与 index.html 的静态文件版本一起更新。只接管当前游戏目录的入口和脚本。
const version='171',cacheName='rift85-shell-'+version;
const base=self.registration.scope;
const files=['game.css','audio.js','equipment.js','battle.js','render.js','runner.js','assets.js',
  'vendor/supabase.js','cloud-config.js','cloud.js','cloud-menu.js','menus.js','controls.js'];
const urls=files.map(file=>new URL(file+'?v='+version,base).href);
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    await cache.addAll([new Request(base,{cache:'no-cache'}),...urls]);
    // 新资源就绪后，下一次刷新即可进入新版，不中断正在进行的战斗。
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>/^rift85-shell-\d+$/.test(key)&&key!==cacheName).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET') return;
  const path=req.url.split('?')[0];
  const entry=req.mode==='navigate' && (path===base || path===base+'index.html');
  if(!entry && !urls.includes(req.url)) return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    return await cache.match(entry?base:req) || fetch(req);
  })());
});
