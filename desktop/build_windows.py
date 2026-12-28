"""Build a self-contained Windows x64 portable desktop edition."""
import hashlib
import json
import os
import platform
import shutil
import subprocess
import sys
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if sys.platform != 'win32' or platform.machine().lower() not in {'amd64', 'x86_64'}:
    raise SystemExit('Requires Windows x64 with 64-bit Python')
os.chdir(ROOT)
OUT = ROOT / 'outputs' / 'desktop-windows'
OUT.mkdir(parents=True, exist_ok=True)
VERSION = '45.8.2'
APP_VERSION = '1.6.1'
ARCHIVE = OUT / f'electron-v{VERSION}-win32-x64.zip'
SHA256 = '995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3'
if not ARCHIVE.is_file():
    tmp = ARCHIVE.with_suffix('.download')
    urllib.request.urlretrieve(f'https://github.com/electron/electron/releases/download/v{VERSION}/{ARCHIVE.name}', tmp)
    tmp.replace(ARCHIVE)
if hashlib.sha256(ARCHIVE.read_bytes()).hexdigest() != SHA256:
    raise SystemExit('Electron checksum mismatch')

def run(*args):
    subprocess.run([str(a) for a in args], check=True)

os.environ['PYINSTALLER_CONFIG_DIR'] = str(OUT / 'cache')
run(sys.executable, '-m', 'PyInstaller', '-y', '--onedir', '--name', 'BalanceEngine',
    '--collect-all', 'optuna', '--distpath', OUT / 'bin', '--workpath', OUT / 'work', '--specpath', OUT, 'server.py')
app = OUT / 'BalanceLab'
if app.exists():
    shutil.rmtree(app)
app.mkdir()
with zipfile.ZipFile(ARCHIVE) as z:
    z.extractall(app)
(app / 'electron.exe').rename(app / 'BalanceLab.exe')
resources = app / 'resources'
(resources / 'default_app.asar').unlink(missing_ok=True)
(resources / 'app').mkdir()
shutil.copy2('desktop/main.cjs', resources / 'app' / 'main.cjs')
(resources / 'app' / 'package.json').write_text(json.dumps({'name': 'BalanceLab', 'version': APP_VERSION, 'main': 'main.cjs'}), encoding='utf-8')
shutil.copytree(OUT / 'bin' / 'BalanceEngine', resources / 'BalanceEngine')
site = resources / 'site'
for d in ['web', 'configs', 'runs', 'game', 'source/connected-core']:
    shutil.copytree(d, site / d, ignore=shutil.ignore_patterns('.DS_Store', '__pycache__'))
for f in ['worker.cjs', 'workshop.cjs', 'node_modules/echarts/dist/echarts.min.js', 'node_modules/echarts/LICENSE', 'source/vendor/js-yaml.LICENSE']:
    (site / f).parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(f, site / f)
# Same artwork as the Mac bundle; the Windows window uses the generated ICO.
from PIL import Image, ImageDraw
icon = Image.new('RGBA', (1024, 1024))
draw = ImageDraw.Draw(icon)
draw.rounded_rectangle((65, 65, 959, 959), radius=198, fill='#f6f4ee')
for points in [[(1,22),(10,4),(16,4),(7,22)],[(10,22),(19,4),(25,4),(16,22)],[(19,22),(24,12),(29,22)]]:
    draw.polygon([(x*26+122, y*26+174) for x, y in points], fill='#b83324')
icon.save(resources / 'BalanceLab.ico', format='ICO', sizes=[(16,16),(32,32),(48,48),(64,64),(128,128),(256,256)])
(app / '使用说明.txt').write_text('数值工坊 1.6.1 · Windows x64 便携版\n请完整解压此文件夹，双击 BalanceLab.exe 启动；不可只复制 EXE。\n启动动画和功能与 Mac 版一致，无需另外安装 Python 或 Node.js。\n本地项目及任务数据保存在用户的 AppData 目录。\n本版本未进行 Windows 代码签名，系统可能显示安全提示。\n', encoding='utf-8-sig')
archive = OUT / 'BalanceLab-Windows-x64.zip'
with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=6, allowZip64=True) as z:
    for p in sorted(app.rglob('*')):
        if p.is_file():
            z.write(p, p.relative_to(OUT))
with zipfile.ZipFile(archive) as z:
    if z.testzip() is not None:
        raise SystemExit('Invalid ZIP')
print(archive)
