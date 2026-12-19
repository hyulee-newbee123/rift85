#if DEBUG && targetEnvironment(simulator)
import WebKit

// iOS 18.5 模拟器没有 libswiftWebKit，使用原生消息接口接收异步结果。
@MainActor
private final class SimulatorResult: NSObject, WKScriptMessageHandler {
    let output: URL

    init(output: URL) {
        self.output = output
        super.init()
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let text = message.body as? String else { return }
        try? text.write(to: output, atomically: true, encoding: .utf8)
        controller.removeScriptMessageHandler(forName: message.name)
    }
}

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
    // 等视图切换完成，让系统截取到图鉴和战场的实际画面。
    for(let i=0;i<4;i++) await new Promise(resolve=>requestAnimationFrame(resolve));
    await delay(800);
    return 'PASS ' + stage + ' ' + innerWidth + 'x' + innerHeight + ' ' + collectedCount() + '/' + collectionEntries.length;
    """
    let controller = web.configuration.userContentController
    controller.removeScriptMessageHandler(forName: "simulationResult")
    controller.add(SimulatorResult(output: output), name: "simulationResult")
    web.evaluateJavaScript("""
    (async (stage) => {
        \(js)
    })('\(stage)').then(
        result => window.webkit.messageHandlers.simulationResult.postMessage(result),
        err => window.webkit.messageHandlers.simulationResult.postMessage('FAIL ' + err)
    );
    void 0;
    """, completionHandler: nil)
}
#endif
