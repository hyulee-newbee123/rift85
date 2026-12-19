"""将当前版本的游戏和 iOS 构建参数准备到工程目录。"""
from pathlib import Path
import re
import shutil

ios = Path(__file__).resolve().parent
root = ios.parent
game = ios / 'Game'
html = (root / 'index.html').read_text(encoding='utf8')
# App 使用包内资源，不执行网站入口跳转，也不放宽本地页面的脚本策略。
html = re.sub(r'<script id="web-launch">.*?</script>\n', '', html, flags=re.S)
html = re.sub(r' *<a id="compat".*?</a>\n', '', html)
version = re.search(r'class="version">v(\d+\.\d+\.\d+)<', (root / 'menus.js').read_text(encoding='utf8'))[1]
build = version.replace('.', '')
scripts = re.findall(r'(?:src|href)="([\w./-]+\.(?:js|css))\?v=(\d+)"', html)
if not scripts or any(v != build for _, v in scripts):
    raise SystemExit('iOS and web versions differ')
# 仅复制游戏运行文件，禁止把测试、源码仓库或开发者配置打进 IPA。
assets = [Path(name) for name, _ in scripts] + [Path('vendor/supabase.LICENSE.txt')]
assets += [item.relative_to(root) for item in sorted((root / 'art').glob('*.webp'))
           if item.stem not in {'title', 'mage', 'gunner'}]
if not all((root / f).resolve().is_relative_to(root) and (root / f).is_file() for f in assets):
    raise SystemExit('Invalid game resource')
if game.is_symlink() or game.resolve() != ios / 'Game':
    raise SystemExit('Unexpected Game directory')
if game.exists():
    shutil.rmtree(game)
for path in assets:
    dest = game / path
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(root / path, dest)
host = re.search(r"url:\s*'(https://[a-z0-9]+\.supabase\.co)'", (root / 'cloud-config.js').read_text(encoding='utf8'))[1]
policy = ("default-src 'none'; script-src file:; style-src file: 'unsafe-inline'; "
          "img-src file: data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'; "
          f"connect-src {host}/auth/v1/ {host}/rest/v1/rpc/")
csp = f'<meta http-equiv="Content-Security-Policy" content="{policy}">'
(game / 'index.html').write_text(html.replace('<head>', '<head>\n'+csp, 1), encoding='utf8')
(ios / 'Build.xcconfig').write_text(f'MARKETING_VERSION = {version}\nCURRENT_PROJECT_VERSION = {build}\n')
print(f'iOS {version} with {len(assets) + 1} game files')
