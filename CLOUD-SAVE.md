# 月蚀深渊存档

打开[月蚀深渊](https://hyulee-newbee123.github.io/rift85/)，点右上角云朵图标「存档」。也可以按 Esc 或点右上角暂停，再选「账号与存档」。未登录时，本机自动保存、导出和导入都可用。

## 玩家使用方法

1. 在有进度的设备注册邮箱账号，按邮件提示完成验证，再登录。首次使用时选择上传游客进度。已有云档时，先对比两边的轮数、金币、魔晶和图鉴。
2. 通关、换装、升级、选关和调整设置后会自动保存。换设备前确认云朵下方显示「已同步」。另一台设备登录同一账号，打开游戏、切回前台或点「立即同步」即可读取。
3. 未结算的战斗不会保存。两台设备各自游玩时，如果双方都改了进度，游戏会暂停上传，请手动选择保留的一份。两份资源不会相加。
4. 双击打开的本地网页与 GitHub 网页各有独立的浏览器存储。转移旧进度时，在原浏览器、原地址导出 JSON 文件，再在新页面导入。向已登录账号导入会覆盖当前进度并同步，请先导出原档。
5. 游客档和每个账号的本机缓存分开保存。退出登录会回到游客进度。断网时不要清除网站数据。建议同一浏览器只开一个游戏页面，公用设备用完要退出账号。

## 部署到 GitHub Pages

- 在 [Supabase 控制台](https://supabase.com/dashboard) 的免费组织内创建专用项目。数据库密码只在控制台中设置并妥善保管。
- 打开项目 SQL Editor，完整执行 [supabase/setup.sql](supabase/setup.sql)。保留 Data API，公开 public 下的两个 RPC，勿将 rift85_private 加入 Exposed schemas。数据表启用行级安全策略，调用者只能访问自己的一条云存档。
- 在 Authentication 中启用邮箱密码注册和邮箱确认，最短密码设置为 8 位。将 Site URL 和允许的回跳地址设为 [游戏首页](https://hyulee-newbee123.github.io/rift85/)，包含末尾斜杠。保持 [cloud-config.js](cloud-config.js) 的 redirectTo 一致。注册确认和重置密码会返回该网页。
- 对普通玩家开放前，在 Authentication 的 SMTP 设置中接入发信服务，完成发件人验证并测试收信。默认发信仅支持项目团队成员。参考 [Supabase 邮件配置](https://supabase.com/docs/guides/auth/auth-smtp)。
- 将项目的 HTTPS URL 和以 `sb_publishable_` 开头的公开密钥填到 [cloud-config.js](cloud-config.js) 的 `url` 和 `publishableKey`。禁止提交数据库密码、SMTP 密码、`sb_secret_` 或 `service_role`。详见 [Supabase API 密钥说明](https://supabase.com/docs/guides/api/api-keys)。
- 发布前先在本地用两个独立浏览器会话和真实项目验证注册、登录、存档、退出、冲突提示及账号隔离。测试重置密码或注册回跳时，可将专用测试页加入允许地址并临时调整 redirectTo。测试完恢复正式地址。
- 静态资源更新时，让 index.html 所有版本参数与 sw.js 的 version 保持一致并递增。发布游戏文件时一并发布 vendor 目录、cloud-config.js、cloud.js 和 cloud-menu.js。老页面可能要先关闭所有旧标签再重新打开。不要将测试服务作为线上服务运行。

## 同步与测试

客户端使用 [@supabase/supabase-js 2.120.0](https://www.npmjs.com/package/@supabase/supabase-js/v/2.120.0) 的 UMD 发行版，许可证见 [vendor/supabase.LICENSE.txt](vendor/supabase.LICENSE.txt)。存档只包含角色 profile，不包含账号口令和会话令牌。客户端能编辑自己的游戏数据，这套机制不验证掉落或排行榜成绩。

每次上传都带上次读取的版本号。数据库只在旧版本匹配时更新并增加版本号。写入失败时保留本机待上传标记，恢复网络后重试。客户端按账号隔离缓存。选择替换时，本机另存最近一份被替换的数据到对应存档键加 `.backup`，下一次替换会覆盖这份备份。

开发验证使用 Node.js 22 或更高版本。在临时测试副本中安装依赖并运行以下命令，默认使用已安装的 Edge 浏览器。

```sh
npm install --no-save --package-lock=false playwright @electric-sql/pglite@0.6.3
node supabase/check.mjs
node tests/cloud.cjs
```

数据库测试使用内存 PostgreSQL，模拟 Supabase 角色和用户。浏览器测试只监听本机随机端口，使用合成账号、模拟登录和存档接口，不发送邮件。以上测试不替代真实项目验收。
