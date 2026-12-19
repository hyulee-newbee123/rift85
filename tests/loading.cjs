'use strict';
// node tests/loading.cjs webkit 或 node tests/loading.cjs chromium。只访问本地模拟服务。
const assert=require('node:assert/strict');
const engine=process.argv[2]||'chromium';
const ios='Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';
const android='Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Mobile Safari/537.36';

async function run(){
  const {startMock}=await import('./mock-server.mjs');
  const browser=await require('playwright')[engine].launch(engine==='chromium'?{channel:process.env.BROWSER_CHANNEL||'msedge'}:{});
  const {url,close}=await startMock();
  const errors=[];
  async function mobile(userAgent){
    const page=await browser.newPage({userAgent,viewport:{width:428,height:816},screen:{width:428,height:926},
      deviceScaleFactor:3,isMobile:true,hasTouch:true,serviceWorkers:'block'});
    page.setDefaultTimeout(15000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      HTMLImageElement.prototype.decode=()=>Promise.reject(new Error('decode unavailable'));
      Object.defineProperty(window,'caches',{value:{open:()=>new Promise(()=>{})}});
    });
    return page;
  }
  const ready=p=>p.waitForFunction(()=>typeof ready!=='undefined' && ready && modal==='start');
  try{
    for(const ua of [ios+' MicroMessenger/8.0.60',android+' QQ/9.1.5']){
      const p=await mobile(ua),requests=[];
      await p.route('**/*',route=>{
        const req=route.request();
        if(req.isNavigationRequest()) return route.continue();
        if(req.frame().url().includes('/play.html')) requests.push(req.url().slice(0,100));
        return route.abort();
      });
      await p.goto(url+'?from=chat#resume',{waitUntil:'commit'});
      await p.waitForURL('**/play.html*');
      await ready(p);
      assert.equal(new URL(p.url()).searchParams.get('from'),'chat');
      assert.equal(new URL(p.url()).hash,'#resume');
      await p.waitForFunction(()=>art.suits4 && art.dragon && art.duelist && art.stance);
      assert.ok(await p.evaluate(()=>Object.keys(art).every(name=>name in packedArt)));
      await p.tap('.start [data-act=heroes]');
      await p.tap('.heroes [data-act=enterHero]');
      await p.waitForFunction(()=>!modal && !inLobby && game.player.hp>0);
      await p.tap('#portrait');
      await p.tap('.collectionLink');
      assert.match(await p.innerText('.collectionSheet .dropInfo'),/648/);
      assert.deepEqual(requests,[]);
      await p.close();
    }
    console.log('通过：微信和 QQ 自动进入单文件版，阻断子请求后仍能选角、进战斗、打开图鉴');

    const interrupted=await mobile(ios+' QQ/9.1.5');
    let downloads=0;
    await interrupted.route('**/play.html*',async route=>{
      const response=await route.fetch();
      if(++downloads>2) return route.fulfill({response});
      // 模拟代理返回不完整的 HTML。连续失败时不应无限刷新。
      const html=await response.text(),end=html.indexOf('</script>',html.indexOf('RIFT85_ART["court"]'));
      assert.ok(end>0);
      return route.fulfill({contentType:'text/html',body:html.slice(0,end+9)});
    });
    await interrupted.goto(url+'play.html',{waitUntil:'commit'});
    await interrupted.waitForSelector('#retry');
    assert.equal(downloads,2);
    await interrupted.tap('#retry');
    await ready(interrupted);
    assert.equal(downloads,3);
    await interrupted.close();
    console.log('通过：整页下载不完整时自动重试一次，连续失败后可以手动恢复');

    const p=await mobile(ios+' Version/18.5 Safari/604.1');
    let block=false;
    const retried=new Set();
    await p.route('**/art/**',route=>{
      const req=route.request(),name=new URL(req.url()).pathname.split('/').pop();
      if(req.resourceType()==='xhr' || (block && name==='foes.webp')) return route.abort();
      retried.add(name);
      return route.continue();
    });
    await p.goto(url);
    await ready(p);
    assert.ok(retried.has('foes.webp'));
    await p.evaluate(()=>{profile.gold=28347;profile.heroName='星月';save();});
    block=true;
    await p.reload();
    await p.waitForSelector('#retry');
    assert.match(await p.innerText('.loadInfo'),/foes/);
    await p.tap('#compat');
    await ready(p);
    assert.deepEqual(await p.evaluate(()=>[profile.gold,profile.heroName,cloud.available]),[28347,'星月',true]);
    await p.tap('.start [data-act=cloud]');
    await p.fill('input[name=email]','local@example.invalid');
    await p.fill('input[name=password]','local-test-123');
    await p.tap('#cloudAuth [type=submit]');
    // 新账号不应静默覆盖刚恢复的游客档。确认将本机进度存入模拟账号。
    p.on('dialog',dialog=>dialog.accept());
    await p.tap('[data-act=keepLocal]');
    await p.waitForFunction(()=>cloud.account?.local && !cloud.account.busy && !cloud.account.local.dirty);
    block=false;
    await p.goto(url);
    await ready(p);
    await p.waitForFunction(()=>cloud.account?.local && !cloud.account.busy);
    assert.deepEqual(await p.evaluate(()=>[profile.gold,profile.heroName]),[28347,'星月']);
    assert.deepEqual(errors,[]);
    console.log('通过：缓存挂起、XHR 失败、图片重试、切换入口、游客进度及模拟账号读档');
  }finally{
    await browser.close();
    await close();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
