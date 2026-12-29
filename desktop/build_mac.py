"""Build an offline Apple Silicon app. Run from the checkout, in .venv-lab."""
import os, pathlib, plistlib, json, subprocess, hashlib, shutil, sys, platform
from pathlib import Path

root=Path(__file__).resolve().parents[1]
os.chdir(root)
if sys.platform!='darwin' or platform.machine()!='arm64':
    raise SystemExit('Requires an Apple Silicon Mac')
out=root/'outputs/desktop'
release=out/'launch' if '--stage' in sys.argv else out
release.mkdir(exist_ok=True,parents=True)
out.mkdir(exist_ok=True,parents=True)
app=release/'BalanceLab.app'
version='45.8.2'
archive=out/f'electron-v{version}-darwin-arm64.zip'
if not archive.is_file():
    subprocess.run(['curl','-fLsS','--retry','2',f'https://github.com/electron/electron/releases/download/v{version}/{archive.name}','-o',archive],check=True)
if hashlib.sha256(archive.read_bytes()).hexdigest()!='4b70082b29acbb746d1a0d4f20290ca7f988f2c07a29a2082b2b3b88bac79b1e':
    raise SystemExit('Electron checksum mismatch')
def run(*args):
    subprocess.run(list(map(str,args)),check=True)
os.environ['PYINSTALLER_CONFIG_DIR']=str(out/'cache')
if '--reuse-engine' not in sys.argv:
    run(sys.executable,'-m','PyInstaller','-y','--onedir','--name','BalanceEngine','--collect-all','optuna',
        '--distpath',out/'bin','--workpath',out/'work','--specpath',out,'server.py')
if app.exists():shutil.rmtree(app)
shell=out/'shell'
if shell.exists():shutil.rmtree(shell)
run('ditto','-xk',archive,shell)
(shell/'Electron.app').rename(app)
contents=app/'Contents'
resources=contents/'Resources'
(resources/'default_app.asar').unlink(missing_ok=True)
for f in ['LICENSE','LICENSES.chromium.html']:
    shutil.copy2(shell/f,resources/f)
info=contents/'Info.plist'
meta=plistlib.loads(info.read_bytes())
meta.update(CFBundleDisplayName='BalanceLab',CFBundleName='BalanceLab',CFBundleIdentifier='com.crimson227.balancelab',
            CFBundleShortVersionString='1.6.3',CFBundleVersion='163',CFBundleExecutable='BalanceLab')
info.write_bytes(plistlib.dumps(meta))
(contents/'MacOS/Electron').rename(contents/'MacOS/BalanceLab')
(resources/'app').mkdir()
shutil.copy2('desktop/main.cjs',resources/'app/main.cjs')
(resources/'app/package.json').write_text(json.dumps({'name':'BalanceLab','version':'1.6.3','main':'main.cjs'}))
shutil.copytree(out/'bin/BalanceEngine',resources/'BalanceEngine',symlinks=True)
site=resources/'site'
for d in ['web','configs','runs','game','source/connected-core']:
    shutil.copytree(d,site/d,ignore=shutil.ignore_patterns('.DS_Store','__pycache__'))
for f in ['worker.cjs','workshop.cjs','node_modules/echarts/dist/echarts.min.js','node_modules/echarts/LICENSE','source/vendor/js-yaml.LICENSE']:
    (site/f).parent.mkdir(parents=True,exist_ok=True)
    shutil.copy2(f,site/f)
# Draw the workshop's existing three-stripe mark.
from PIL import Image, ImageDraw
icon=Image.new('RGBA',(1024,1024))
draw=ImageDraw.Draw(icon)
draw.rounded_rectangle((65,65,959,959),radius=198,fill='#f6f4ee')
for points in [[(1,22),(10,4),(16,4),(7,22)],[(10,22),(19,4),(25,4),(16,22)],[(19,22),(24,12),(29,22)]]:
    draw.polygon([(x*26+122,y*26+174) for x,y in points],fill='#b83324')
icon.save(resources/'electron.icns',format='ICNS')
run('codesign','--force','--deep','--sign','-',app)
run('codesign','--verify','--deep','--strict',app)
run('ditto','-c','-k','--keepParent',app,release/'BalanceLab-Mac-arm64.zip')
