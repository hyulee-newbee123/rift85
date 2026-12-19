# 月蚀深渊 · iOS

支持 iOS / iPadOS 16.0 及以上的真机，左右横屏均可。游戏和美术资源随包安装，游客可以离线游玩。登录和同步进度需要网络。

## 安装到自己的设备

下载构建产物 `Rift85-iOS-unsigned`，解压外层 ZIP，保留里面的 `.ipa` 文件。IPA 没有签名，需要用自己的开发签名和匹配的描述文件安装。

- Windows 用户可以用 [Sideloadly](https://sideloadly.io/) 连接手机，选中自己的设备，把 IPA 拖进工具后完成签名和安装。设备若提示需要开发者模式，请参阅[安装说明](https://sideloadly.io/faq)。
- Mac 用户也可以按下文步骤用 Xcode 直接运行。使用免费的个人团队时，[Apple 的个人账号说明](https://developer.apple.com/help/account/basics/about-your-developer-account/)列出的描述文件有效期为 7 天，到期需要重新签名。

网页、安卓版和 iOS 版的游客存档各自独立。换设备或重装前，先在原设备确认云存档已经同步，或在「存档」里点「导出存档」，将 JSON 保存到应用以外的位置。新设备登录同一游戏账号或导入 JSON 即可。若出现冲突，请根据角色、轮数和图鉴进度选择保留的存档。

## 使用 GitHub Actions

在仓库的 **Actions → iOS device IPA → Run workflow** 选择要构建的分支。流程仅手动触发，使用 GitHub 的 macOS 构建机，无需在仓库中配置 Apple 账号、证书或私钥。

- `Rift85-iOS-unsigned` 包含 arm64 真机 IPA 和 SHA-256 校验文件，保留 14 天。
- `Rift85-iOS-check-iphone` 和 `Rift85-iOS-check-ipad` 分别包含两台模拟器的图鉴与战斗截图、测试结果，保留 7 天。两项检查在独立的构建机上运行，失败时可以单独重试。

## 在 Mac 本地运行

在完整仓库根目录执行以下命令。使用装有 iOS SDK 的 Xcode 和 Python 3.9 以上版本。

```sh
python3 ios/prepare.py
open ios/Rift85.xcodeproj
```

在 `Rift85` 目标的 **Signing & Capabilities** 里选自己的 Team，使用唯一的 Bundle Identifier，选择设备后运行。替换游戏资源或更新版本后，重新执行 `prepare.py`。它会重新生成 `ios/Game` 与 `ios/Build.xcconfig`。

也可以直接运行以下脚本，输出位于 `ios/out/`。

```sh
bash ios/build.sh
bash ios/simulator.sh
```

第二条命令需要可用的 iOS 模拟器运行时，默认编译并检查 iPhone。之后运行 `bash ios/simulator.sh ipad` 可以复用这份模拟器构建来检查 iPad。测试覆盖离线启动、收集统计、传世武器升级材料门槛、退出重进后恢复进度和剑士跑停动作。
