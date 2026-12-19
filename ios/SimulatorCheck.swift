#if DEBUG && targetEnvironment(simulator)
import WebKit

// 仅在模拟器的调试构建中，使用全新的测试容器。真机包不编译这段代码。
@MainActor
func runSimulatorCheck(_ web: WKWebView) {
    let args = ProcessInfo.processInfo.arguments
    guard let stage = ["catalog", "battle"].first(where: { args.contains("--check-" + $0) }) else { return }
    let output = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        .appendingPathComponent(stage + ".txt")
    let js = """
    const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
    function check(ok, why) { if (!ok) throw Error(why); }
    // 以实际游戏状态为准，避免低帧率下定时器先于首帧触发。
    async function until(test, why, timeout=10000) {
        const end=Date.now()+timeout;
        while (!test()) {
            if (Date.now()>end) throw Error(why + ' hidden=' + document.hidden + ' modal=' + (typeof modal==='undefined'?'?':modal));
            await delay(50);
        }
    }
    await until(()=>typeof ready!=='undefined' && ready && modal==='start' && art.vanguard && art.stance && art.suits4, 'game assets', 30000);
    check(iosApp && phoneApp && bundledArt && innerWidth>innerHeight, 'native landscape');
    check(writable && cloud.available && !cloud.savingAccount(), 'guest storage');
    document.querySelector('.start [data-act=heroes]').click();
    document.querySelector('.heroes [data-act=enterHero]').click();
    await until(()=>!modal && !inLobby && game.player.hp>0, 'enter game');
    if (stage==='catalog') {
        check(collectedCount()===12 && collectionEntries.length===648, 'new player');
        collect({mode:0,event:'',maxCombo:3,talents:profile.talents,drops:[{id:168,q:3},{id:0,q:2},{id:174,q:0}]});
        profile.stones=999;
        check(!forgeWeapon(168) && profile.stones===999, 'insufficient materials');
        profile.stones++;
        check(forgeWeapon(168) && profile.stones===0 && collectedCount()===15, 'weapon upgrade');
        save();
        document.getElementById('portrait').click();
        document.querySelector('.collectionLink').click();
        check(document.querySelectorAll('.collectionList .dropCell').length===648, 'collection size');
        check(document.querySelectorAll('.collectionList .lit').length===15, 'collected');
        document.querySelector('[data-act=missingOnly]').click();
        check(document.querySelectorAll('.collectionList .dropCell').length===633, 'missing filter');
        document.querySelector('[data-act=missingOnly]').click();
    } else {
        check(profile.runs===1 && tier(168)===4 && forgeCount(168,4)===1 && collectedCount()===15, 'restore');
        begin();
        for(const enemy of game.enemies) enemy.stun=120;
        const from=game.player.x;
        input.keys.add('KeyD');
        await until(()=>game.player.run && game.player.x>from+28, 'movement');
        input.keys.clear();
        await until(()=>!game.player.run && game.player.motion?.current.upright===1, 'standing after running');
        check(limbCache.has('bladehead'), 'unified blade head');
    }
    await delay(400);
    return 'PASS ' + stage + ' ' + innerWidth + 'x' + innerHeight + ' ' + collectedCount() + '/' + collectionEntries.length;
    """
    web.callAsyncJavaScript(js, arguments: ["stage": stage], in: nil, in: .page) { result in
        let text: String
        switch result {
        case .success(let value):
            text = value as? String ?? "FAIL missing test result"
        case .failure(let error):
            text = "FAIL \((error as NSError).userInfo)"
        }
        try? text.write(to: output, atomically: true, encoding: .utf8)
    }
}
#endif
