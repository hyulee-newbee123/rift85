// npm install --no-save playwright，然后执行 node tests/cloud.cjs。默认使用本机 Edge。
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs/promises');

async function run(){
  const {startMock}=await import('./mock-server.mjs');
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
  const {url,close}=await startMock();
  const errors=[];
  const started=p=>p.waitForFunction(()=>typeof ready!=='undefined' && ready && modal==='start');
  async function enterHero(p,slot='s1',job,name){
    await p.click('#modal [data-act=heroes]');
    if(job){
      await p.click('[data-act=createRole][data-slot="'+slot+'"]');
      await p.click('.heroCard[data-hero="'+job+'"]');
      await p.fill('#roleName',name);
      await p.click('[data-act=confirmRole]');
    }else await p.click('.roleSlot[data-slot="'+slot+'"]');
    await p.click('[data-act=enterHero]');
    await p.waitForFunction(slot=>!inLobby && !modal && profile.slotId===slot,slot);
  }
  async function page(mobile=false,address=url){
    const p=await browser.newPage(mobile?{viewport:{width:844,height:390},isMobile:true,hasTouch:true}:{viewport:{width:1366,height:768}});
    p.setDefaultTimeout(8000);
    if(address.startsWith('file:')) await p.context().setOffline(true);
    p.on('pageerror',error=>{errors.push(String(error));console.error(error);});
    p.on('dialog',d=>d.accept());
    await p.goto(address);
    await started(p);
    if(address.startsWith('file:')){
      await enterHero(p);
      await p.click('#pause');
      await p.click('.pause [data-act=cloud]');
    }else await p.click('.start [data-act=cloud]');
    return p;
  }
  async function shot(p,name){
    if(process.env.QA_DIR) await p.screenshot({path:path.join(process.env.QA_DIR,name+'.png')});
  }
  async function login(p,mail='abc@example.com'){
    await p.fill('input[name=email]',mail);
    await p.fill('input[name=password]','test-bc-123');
    await p.click('#cloudAuth [type=submit]');
    await p.waitForFunction(()=>cloud.account && !cloud.account.busy && (cloud.account.local || cloud.account.conflict));
  }
  const synced=(p,rev)=>p.waitForFunction(rev=>cloud.account?.local?.revision===rev && !cloud.account.local.dirty && !cloud.account.busy,rev);
  async function syncedAfter(p,rev){
    // 创建和出战可能合并上传，也可能分别上传，确认最后保存的是出战角色。
    await p.waitForFunction(rev=>cloud.account?.local?.revision>rev && !cloud.account.local.dirty &&
      !cloud.account.busy && cloud.account.local.profile.slotId===profile.slotId,rev);
    return p.evaluate(()=>cloud.account.local.revision);
  }
  const collectOne=p=>p.evaluate(()=>collect({event:'',mode:0,maxCombo:32,talents:profile.talents,drops:[{id:0,q:2},{id:174,q:0}]}));
  const runs=p=>p.evaluate(()=>profile.runs);
  try{
    const file=await page(false,pathToFileURL(path.join(__dirname,'../index.html')).href);
    await shot(file,'local');
    // 即使已经发布公开配置，直接以文件方式打开也要能离线使用原游客档。
    assert.equal(await file.evaluate(()=>cloud.savingAccount()),false);
    assert.equal(await file.evaluate(()=>cloud.available===cloud.enabled),true);
    await collectOne(file);
    await file.reload();
    await started(file);
    assert.equal(await runs(file),1);
    await file.click('.start [data-act=cloud]');
    assert.match(await file.locator('.saveSummary').first().innerText(),/图鉴 13 \/ 648/);
    const [download]=await Promise.all([file.waitForEvent('download'),file.click('[data-act=export]')]);
    const backup=await fs.readFile(await download.path());
    const data=JSON.parse(backup);
    assert.equal(data.runs,1);
    assert.equal(data.book[0],2);
    await file.close();
    console.log('通过：file 离线模式、游客自动保存、刷新与导出');
    // 旧档缺少角色栏和锻造字段。两端进度相同时应直接登录。
    const legacy={...data,tuning:{0:2}};
    delete legacy.forged;
    delete legacy.stones;
    delete legacy.weaponId;
    delete legacy.slotId;
    delete legacy.heroId;
    delete legacy.heroName;
    delete legacy.reserves;
    const old=await page();
    await old.setInputFiles('#saveFile',{name:'old.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))});
    await old.waitForFunction(()=>profile.runs===1);
    assert.deepEqual(await old.evaluate(()=>[profile.stones,profile.weaponId,profile.slotId,profile.heroId,profile.heroName,profile.reserves]),
      [0,null,'s1','blade','烬刃',{}]);
    await old.route('**/rest/v1/rpc/rift85_read',route=>route.fulfill({json:{revision:1,profile:legacy,updated_at:null}}));
    await login(old,'legacy@example.com');
    assert.equal(await old.evaluate(()=>!!cloud.account.conflict),false);
    await synced(old,1);
    assert.deepEqual(await old.evaluate(()=>[profile.forged,Object.hasOwn(profile,'tuning'),pointsFor(0)]),[{},false,3]);
    assert.equal(await old.evaluate(()=>validProfile({...profile,legacyGrades:{0:1}})),true);
    assert.equal(await old.evaluate(()=>[null,[],{0:0},{0:2},{0:3},{0:1.5},{1:1},{173:0},{999:1}]
      .some(legacyGrades=>validProfile({...profile,legacyGrades}))),false);
    assert.equal(await old.evaluate(()=>validProfile({...profile,weaponId:173})),true);
    assert.equal(await old.evaluate(()=>validProfile({...profile,dropCounts:{168:[2,1,0,0,0]}})),true);
    assert.equal(await old.evaluate(()=>[-1,1.5,'1',null,Number.MAX_SAFE_INTEGER+1].some(stones=>validProfile({...profile,stones}))),false);
    assert.equal(await old.evaluate(()=>[0,168,174,'173'].some(weaponId=>validProfile({...profile,weaponId}))),false);
    assert.equal(await old.evaluate(()=>{
      const h=newHero('gunner','流星一号'),missing={...h};
      delete missing.weaponId;
      const invalid=[null,[],{s1:h},{s6:h},{s2:missing},{s2:h,s3:h},{s2:{...h,heroName:'烬刃'}},
        {s2:{...h,stones:3}},{s2:{...h,weaponId:168}},{s2:{...h,mode:99}},{s2:{...h,heroId:'wrong'}},
        {s2:{...h,talents:[8,0,0]}},{s2:{...h,dropCounts:{168:[0,0,0,0,1]}}}];
      return invalid.some(reserves=>validProfile({...profile,reserves})) ||
        [null,'s6','blade',0].some(slotId=>validProfile({...profile,slotId})) ||
        [null,'',' ','<b>','角色'.repeat(20)].some(heroName=>
          validProfile({...profile,heroName}) || validProfile({...profile,reserves:{s2:{...h,heroName}}})) ||
        [null,'wrong','constructor',['blade']].some(heroId=>validProfile({...profile,heroId}));
    }),false);
    await old.close();
    console.log('通过：旧档导入与登录、历史掉落兼容、材料和武器校验');
    const prior=await page();
    const multi=await prior.evaluate(()=>{
      const p=newProfile(),h=newHero('mage','月漪二号');
      p.reserves.s2=h;
      for(const hero of [p,h]){
        delete hero.forged;
        hero.book[0]=3;
        hero.tuning={0:2};
        hero.book[168]=hero===p?4:2;
        hero.gear[0]=168;
        hero.dropCounts[168]=hero===p?[0,0,0,1,0]:[0,1,0,0,0];
      }
      p.runs=2;
      return p;
    });
    await prior.setInputFiles('#saveFile',{name:'v170.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(multi))});
    await prior.waitForFunction(()=>profile.runs===2);
    await prior.route('**/rest/v1/rpc/rift85_read',route=>route.fulfill({json:{revision:1,profile:multi,updated_at:null}}));
    await login(prior,'migrated@example.com');
    await synced(prior,1);
    assert.deepEqual(await prior.evaluate(()=>[!!cloud.account.conflict,profile.forged,profile.reserves.s2.forged,
      Object.hasOwn(profile.reserves.s2,'tuning'),switchHero('s2'),pointsFor(0),acquiredCount(168,2),acquiredCount(168,4),validProfile(profile)]),
      [false,{168:[4]},{168:[2]},false,true,4,1,0,true]);
    await prior.close();
    console.log('通过：旧版多角色存档补记锻造，登录没有误报冲突，切换后各自独立');
    const a=await page();
    await shot(a,'login');
    const upload=buffer=>a.setInputFiles('#saveFile',{name:'save.json',mimeType:'application/json',buffer});
    await upload(Buffer.from(JSON.stringify({...data,mode:9})));
    await a.waitForFunction(()=>document.querySelector('.saveStatus').textContent.includes('无法导入'));
    assert.equal(await runs(a),0);
    await upload(backup);
    await a.waitForFunction(()=>profile.runs===1);
    await a.locator('input[name=email]').pressSequentially('abc@example.com');
    await a.locator('input[name=password]').pressSequentially('test-bc-123');
    await a.click('[data-act=register]');
    await a.waitForFunction(()=>document.querySelector('.saveStatus').textContent.includes('验证邮件'));
    await login(a);
    await a.click('[data-act=keepLocal]');
    await synced(a,1);
    const b=await page(true);
    await shot(b,'mobile');
    await login(b);
    await synced(b,1);
    assert.equal(await b.innerText('.saveStatus'),'已同步');
    await shot(b,'synced');
    assert.equal(await runs(b),1);
    assert.equal(await b.evaluate(()=>profile.dropCounts[0][2]),1);
    assert.equal(await b.evaluate(()=>profile.gold),data.gold);
    console.log('通过：备份校验、注册提示、键盘输入、游客迁移和新设备读档');
    await enterHero(a);
    await a.click('nav [data-act=talent]');
    await a.click('[data-act=upgradeRate][data-q="1"]');
    await synced(a,2);
    await collectOne(b);
    await b.waitForFunction(()=>cloud.account.conflict?.revision===2 && !cloud.account.busy);
    assert.equal(await b.textContent('#cloudSave span'),'选档');
    await shot(b,'conflict');
    assert.equal(await runs(b),2);
    await b.click('[data-act=useRemote]');
    await synced(b,2);
    assert.equal(await runs(b),1);
    assert.equal(await b.evaluate(()=>profile.rateLevels[1]),1);
    await collectOne(b);
    await synced(b,3);
    await collectOne(a);
    await a.waitForFunction(()=>cloud.account.conflict?.revision===3 && !cloud.account.busy);
    await a.click('[data-act=keepLocal]');
    await synced(a,4);
    console.log('通过：两台设备并发修改、选择云端或本机进度');
    await a.context().setOffline(true);
    await collectOne(a);
    await a.waitForFunction(()=>cloud.account?.local?.dirty===true);
    await a.waitForFunction(()=>cloud.message.includes('连接失败'));
    await a.reload();
    await started(a);
    await a.waitForFunction(()=>cloud.account?.local?.dirty===true);
    assert.equal(await runs(a),3);
    await enterHero(a);
    await a.context().setOffline(false);
    await a.waitForFunction(()=>!cloud.account.busy);
    await a.evaluate(()=>cloud.sync());
    await synced(a,5);
    await a.click('#cloudSave');
    await b.click('[data-act=sync]');
    await synced(b,5);
    assert.equal(await runs(b),3);
    await b.reload();
    await started(b);
    await synced(b,5);
    await b.click('.start [data-act=cloud]');
    await b.click('[data-act=logout]');
    await b.waitForSelector('#cloudAuth');
    assert.equal(await runs(b),0);
    await login(b,'other@example.com');
    await synced(b,0);
    assert.equal(await runs(b),0);
    await b.click('[data-act=logout]');
    await b.waitForSelector('#cloudAuth');
    await b.setInputFiles('#saveFile',{name:'save.json',mimeType:'application/json',buffer:backup});
    await b.waitForFunction(()=>profile.runs===1);
    await login(b,'other@example.com');
    await b.waitForSelector('[data-act=keepLocal]');
    await collectOne(b);
    await b.click('[data-act=keepLocal]');
    await synced(b,1);
    await b.click('[data-act=logout]');
    await b.waitForSelector('#cloudAuth');
    assert.equal(await runs(b),2);
    await login(b);
    await synced(b,5);
    await b.setInputFiles('#saveFile',{name:'save.json',mimeType:'application/json',buffer:backup});
    await synced(b,6);
    assert.equal(await runs(b),1);
    await a.click('[data-act=sync]');
    await synced(a,6);
    assert.equal(await runs(a),1);
    await a.evaluate(()=>{
      // 逐轮结算同一套装的 11 个超凡部位，另行锻造武器。
      activateSet(0);
      for(const {id} of groups[0]){
        collect({event:'',mode:0,maxCombo:5,talents:profile.talents,drops:[{id,q:4},{id:174,q:0}]});
      }
      profile.shards+=routes[3][3];
      collect({event:'',mode:3,maxCombo:5,talents:profile.talents,drops:[{id:169,q:4},{id:174,q:0}]});
      profile.book[168]=3;
      profile.dropCounts[168]=[0,0,0,1,0];
      profile.stones=1007;
      profile.mode=3;
      setWeapon(168);
      forgeWeapon(168);
      save();
    });
    await synced(a,7);
    await b.click('[data-act=sync]');
    await synced(b,7);
    assert.equal(await b.evaluate(()=>profile.mode),3);
    assert.deepEqual(await b.evaluate(()=>groups[0].map(it=>[
      it.slot,canDropQuality(it,4),profile.gear[it.slot]===it.id,tier(it.id),dropCount(it.id,4)
    ])),Array.from({length:11},(_,i)=>[i+1,true,true,4,1]));
    assert.equal(await b.evaluate(()=>groups[weaponGroup].every(it=>canDropQuality(it,4))),true);
    assert.deepEqual(await b.evaluate(()=>[tier(169),dropCount(169,4)]),[4,1]);
    assert.deepEqual(await b.evaluate(()=>[profile.stones,profile.weaponId,profile.gear[0],tier(168),profile.dropCounts[168]]),
      [7,168,168,4,[0,0,0,1,0]]);
    assert.equal(await b.evaluate(()=>validProfile({...profile,dropCounts:{168:[0,0,0,1,1]}})),true);
    assert.deepEqual(await b.evaluate(()=>[forgeCount(168,4),forgeCount(169,4),acquiredCount(168,4),acquiredCount(169,4),
      qualityProgress(groups[weaponGroup],4),qualityTotal(groups[weaponGroup],4)]),[1,0,1,1,'2/5',2]);
    assert.equal(await b.evaluate(()=>[null,[],{0:[4]},{168:[1]},{168:[4,4]},{168:[5]},{168:[3,2]},{170:[2]}]
      .some(forged=>validProfile({...profile,forged}))),false);
    console.log('通过：跨设备同步 11 个超凡套装部位与次数，王座直掉和锻造分别计数、共同点亮图鉴');
    // 同一编号在两位角色上可拥有不同品质。切换只交换角色进度，货币和设置仍然共享。
    const blade=await b.evaluate(()=>currentHero());
    await enterHero(b,'s2','gunner','流星一号');
    let revision=await syncedAfter(b,7);
    assert.deepEqual(await b.evaluate(()=>[profile.runs,tier(168),profile.mode,profile.stones]),[0,-1,0,7]);
    await b.evaluate(()=>{
      profile.talents[0]=2;
      profile.rateLevels[1]=3;
      profile.music=true;
      collect({event:'',mode:0,maxCombo:15,talents:profile.talents,drops:[{id:168,q:1},{id:174,q:0}]});
      setWeapon(168);
      forgeWeapon(168);
      save();
    });
    revision=await syncedAfter(b,revision);
    await b.click('#cloudSave');
    await a.evaluate(()=>{openPanel('codex');showPotential();});
    assert.equal(await a.evaluate(()=>historyLayer.isConnected),true);
    await a.evaluate(()=>cloud.sync());
    await synced(a,revision);
    assert.equal(await a.evaluate(()=>historyLayer.isConnected || dialog.inert),false);
    assert.deepEqual(await a.evaluate(()=>[profile.slotId,profile.heroId,profile.heroName,profile.stones,tier(168),profile.talents[0],profile.rateLevels[1]]),
      ['s2','gunner','流星一号',1,2,2,3]);
    assert.deepEqual(await a.evaluate(()=>profile.reserves.s1),blade);
    assert.deepEqual(await a.evaluate(()=>[forgeCount(168,2),forgeCount(168,4),profile.reserves.s1.forged]),[1,0,{168:[4]}]);
    assert.deepEqual(await a.evaluate(()=>[collectedCount(),collectedCount(collectionEntries,profile.reserves.s1)]),[14,27]);
    const gunner=await a.evaluate(()=>currentHero());
    const shared=p=>p.evaluate(()=>[profile.gold,profile.shards,profile.stones,profile.music]);
    const wallet=await shared(b);
    await a.click('.codex [data-act=close]');
    await a.click('#pause');
    await enterHero(a);
    revision=await syncedAfter(a,revision);
    await a.click('#cloudSave');
    await b.click('[data-act=sync]');
    await synced(b,revision);
    assert.equal(await b.evaluate(()=>profile.heroId),'blade');
    assert.deepEqual(await b.evaluate(()=>currentHero()),blade);
    assert.deepEqual(await b.evaluate(()=>profile.reserves),{s2:gunner});
    assert.deepEqual(await shared(b),wallet);
    // 同职业新角色只带默认通用装备，满五人后拒绝创建或导入第六人。
    await b.click('.cloud header [data-act=close]');
    await b.click('#pause');
    await enterHero(b,'s3','blade','剑雨');
    revision=await syncedAfter(b,revision);
    assert.deepEqual(await b.evaluate(()=>[profile.heroName,profile.runs,tier(168),profile.weaponId]),['剑雨',0,-1,null]);
    assert.deepEqual(await b.evaluate(()=>{
      const added=[createHero('blade','剑雨'),createHero('mage','星雨'),createHero('gunner','夜雨'),createHero('blade','满员')];
      collect({event:'',mode:0,maxCombo:3,talents:profile.talents,drops:[{id:168,q:1},{id:174,q:0}]});
      return added;
    }),[null,'s4','s5',null]);
    revision=await syncedAfter(b,revision);
    await a.click('[data-act=sync]');
    await synced(a,revision);
    assert.deepEqual(await a.evaluate(()=>[profile.slotId,profile.heroId,profile.heroName,tier(168)]),['s3','blade','剑雨',1]);
    assert.deepEqual(await a.evaluate(()=>profile.reserves.s1),blade);
    assert.deepEqual(await a.evaluate(()=>profile.reserves.s2),gunner);
    assert.equal(await a.evaluate(()=>profile.reserves.s4.heroId),'mage');
    assert.equal(await a.evaluate(()=>validProfile({...profile,reserves:{...profile.reserves,s6:newHero('blade','满员')}})),false);
    assert.deepEqual(await a.evaluate(()=>profile),await b.evaluate(()=>profile));
    // jsonb 返回的备用角色可能与本地字段顺序不同，不应弹出选档。
    const both=await b.evaluate(()=>profile);
    const c=await page();
    await c.setInputFiles('#saveFile',{name:'both.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(both))});
    await c.waitForFunction(()=>profile.slotId==='s3' && profile.reserves.s2!=null);
    both.reserves.s2=Object.fromEntries(Object.entries(gunner).reverse());
    both.reserves=Object.fromEntries(Object.entries(both.reserves).reverse());
    await c.route('**/rest/v1/rpc/rift85_read',route=>route.fulfill({json:{revision,profile:both,updated_at:null}}));
    await login(c,'reordered@example.com');
    assert.equal(await c.evaluate(()=>!!cloud.account.conflict),false);
    await synced(c,revision);
    await c.close();
    console.log('通过：同职业多角色独立进度、共享资源、五人上限、双向同步、详情关闭和键序兼容');
    await a.click('[data-act=logout]');
    await a.waitForSelector('#cloudAuth');
    assert.equal(await runs(a),1);
    assert.deepEqual(await a.evaluate(()=>[profile.stones,profile.weaponId,tier(168)]),[0,null,-1]);
    assert.deepEqual(errors,[]);
    console.log('通过：离线暂存与联网补传、刷新、账号隔离以及退出恢复游客档');
  }finally{
    await browser.close();
    await close();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
