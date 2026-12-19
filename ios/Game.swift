import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {}

final class GameScene: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession,
               options connectionOptions: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.rootViewController = GameController()
        self.window = window
        window.makeKeyAndVisible()
    }

    func sceneWillResignActive(_ scene: UIScene) {
        UIApplication.shared.isIdleTimerDisabled = false
        (window?.rootViewController as? GameController)?.suspend()
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        UIApplication.shared.isIdleTimerDisabled = true
        (window?.rootViewController as? GameController)?.resume()
    }
}

final class GameController: UIViewController, WKNavigationDelegate, WKUIDelegate, UIDocumentPickerDelegate {
    private let entry = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Game")!
    private var web: WKWebView!
    private var exportFile: URL?

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { [.bottom, .left, .right] }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(named: "Night") ?? .black
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1"
        config.applicationNameForUserAgent = "Rift85IOS/\(version)"
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = .clear
        web.allowsBackForwardNavigationGestures = false
        web.allowsLinkPreview = false
        // 只关闭网页整体回弹，图鉴内部列表仍由 WebKit 原生滚动。
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        web.scrollView.showsVerticalScrollIndicator = false
        web.scrollView.showsHorizontalScrollIndicator = false
        web.scrollView.pinchGestureRecognizer?.isEnabled = false
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            web.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: safe.trailingAnchor),
            web.topAnchor.constraint(equalTo: safe.topAnchor),
            web.bottomAnchor.constraint(equalTo: safe.bottomAnchor)
        ])
        loadGame()
    }

    private func loadGame() {
        web.loadFileURL(entry, allowingReadAccessTo: entry.deletingLastPathComponent())
    }

    func suspend() {
        web?.evaluateJavaScript("""
        if (typeof ready !== 'undefined' && ready) {
            clearInput();
            if (!modal && game.active && !game.cleared) openPanel('pause');
            sfx.pause(true);
        }
        """, completionHandler: nil)
    }

    func resume() {
        web?.evaluateJavaScript("if (typeof sfx !== 'undefined') sfx.pause(false)", completionHandler: nil)
    }

    private func local(_ url: URL?) -> Bool {
        guard let url, url.isFileURL else { return false }
        return url.resolvingSymlinksInPath().path == entry.resolvingSymlinksInPath().path
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let allowed = action.targetFrame?.isMainFrame == true && local(action.request.url)
        decisionHandler(allowed ? .allow : .cancel)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        loadGame()
    }

    // 导入存档、云端冲突和退出登录均保留游戏原有的确认步骤。
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        guard frame.isMainFrame, local(webView.url), presentedViewController == nil else {
            completionHandler(false)
            return
        }
        let prompt = UIAlertController(title: "月蚀深渊", message: message, preferredStyle: .alert)
        prompt.addAction(UIAlertAction(title: "取消", style: .cancel) { _ in completionHandler(false) })
        prompt.addAction(UIAlertAction(title: "确认", style: .default) { _ in completionHandler(true) })
        present(prompt, animated: true)
    }

    // 只接收本地游戏发起的存档导出。文件名由应用生成，绝不接受页面传来的路径。
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String,
                 defaultText: String?, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping (String?) -> Void) {
        defer { completionHandler(nil) }
        guard frame.isMainFrame, local(webView.url), prompt == "rift85-export",
              presentedViewController == nil, exportFile == nil,
              let data = defaultText?.data(using: .utf8), data.count <= 65536,
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              json["book"] != nil, json["gear"] != nil, json["runs"] != nil else { return }
        let name = "Rift85-\(Int(Date().timeIntervalSince1970)).json"
        let file = FileManager.default.temporaryDirectory.appendingPathComponent(name)
        do {
            try data.write(to: file, options: [.atomic, .completeFileProtection])
            exportFile = file
            let picker = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
            picker.delegate = self
            present(picker, animated: true)
        } catch {
            webView.evaluateJavaScript("cloudFeedback('无法写入存档，请检查剩余空间')", completionHandler: nil)
        }
    }

    private func cleanExport() {
        if let url = exportFile { try? FileManager.default.removeItem(at: url) }
        exportFile = nil
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        cleanExport()
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        cleanExport()
        web.evaluateJavaScript("cloudFeedback('存档已导出')", completionHandler: nil)
    }

    #if DEBUG && targetEnvironment(simulator)
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        runSimulatorCheck(webView)
    }
    #endif
}
