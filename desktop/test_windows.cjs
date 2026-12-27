'use strict';
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
(async () => {
  const appDir = path.resolve(process.argv[2]);
  const executablePath = path.join(appDir, 'BalanceLab.exe');
  const app = await electron.launch({executablePath, timeout:60000});
  try {
    // The splash WebContentsView may appear before the editor and closes on startup.
    const url='http://127.0.0.1:18765/';
    const deadline=Date.now()+90000;
    let win;
    while(!win && Date.now()<deadline){
      win=app.windows().find(page=>!page.isClosed() && page.url()===url);
      if(!win)await new Promise(resolve=>setTimeout(resolve,100));
    }
    assert.ok(win,'Editor failed to load. Windows: '+app.windows().map(p=>p.url()).join(', '));
    await win.waitForLoadState('load');
    const editor = win.frameLocator('#studio');
    await editor.locator('#labDemo').waitFor({state:'visible', timeout:30000});
    const errors = [];
    win.on('pageerror', err => errors.push(err.message));
    assert.equal(await win.evaluate(() => window.desktopAudio?.enabled),true);
    for (const name of ['launch','controls']) {
      const response=await win.request.get('http://127.0.0.1:18765/'+name+'.wav');
      assert.equal(response.status(),200);
      assert.equal((await response.body()).subarray(0,4).toString(),'RIFF');
    }
    await editor.locator('#cgFiles').click();
    const sound=editor.getByRole('switch',{name:'界面音效'});
    await sound.click();
    const mutePath=path.join(await app.evaluate(({app})=>app.getPath('userData')),'audio-muted');
    const checkMute=async expected=>{
      for(let i=0;i<50&&fs.existsSync(mutePath)!==expected;i++)await new Promise(r=>setTimeout(r,40));
      assert.equal(fs.existsSync(mutePath),expected);
    };
    await checkMute(true);
    await sound.click();
    await checkMute(false);
    await editor.locator('#cgFileClose').click();
    await editor.locator('#cgFolderHome').evaluate(async button => {
      const w = button.ownerDocument.defaultView;
      const root = await w.navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle('win-fixture', {create:true});
      w.showDirectoryPicker=async()=>dir;
      const file = await dir.getFileHandle('battle.json',{create:true});
      const writer=await file.createWritable();
      await writer.write(JSON.stringify({player:{hp:100,attack:10,attackIntervalMs:1000},enemy:{hp:30,atk:5,attacksPerSecond:1}}));
      await writer.close();
    });
    await editor.locator('#cgFolderHome').click();
    await editor.locator('#cfChoose').click();
    await editor.locator('#cfList').filter({hasText:'获胜 · 3 秒'}).waitFor({timeout:20000});
    await editor.locator('#cfForget').click();
    await editor.locator('#cfClose').click();
    await editor.locator('#labDemo').click();
    await win.locator('#targetTime').waitFor();
    assert.equal(await win.inputValue('#targetTime'),'4');
    await win.locator('#go').click();
    await editor.locator('#labOutput h2').waitFor({timeout:60000});
    assert.match(await editor.locator('#labOutput').innerText(), /5 秒变为 4 秒/);
    const response=await win.request.get('http://127.0.0.1:18765/reports/runs/icejoint.pdf');
    assert.equal(response.status(),200);
    assert.equal((await response.body()).subarray(0,5).toString(), '%PDF-');
    await win.screenshot({path:path.resolve('outputs','desktop-windows','windows-smoke.png')});
    assert.deepEqual(errors,[]);
    console.log('Packaged Windows app: launch, folder scan, optimization, PDF passed');
  } finally { await app.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
