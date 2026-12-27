'use strict';
const { app, ipcMain, BrowserWindow, WebContentsView, dialog, Menu } = require('electron');
const { spawn, spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const url = 'http://127.0.0.1:18765/';
let engine, win, quitting = false;
const site = path.join(process.resourcesPath, 'site');
const windows = process.platform === 'win32';
if (windows) app.setAppUserModelId('com.crimson227.balancelab');
function fail(message) {
  if (quitting) return;
  dialog.showErrorBox('BalanceLab 启动失败', message);
  app.quit();
}
function openWindow() {
  const muteFile=path.join(app.getPath('userData'),'audio-muted');
  const muted=fs.existsSync(muteFile);
  ipcMain.on('bl-sound',(event,enabled)=>{
    if(event.sender!==win?.webContents||event.senderFrame?.url!==url||typeof enabled!=='boolean')return;
    try {
      if(enabled)fs.rmSync(muteFile,{force:true});
      else fs.writeFileSync(muteFile,'muted');
    } catch(error){ console.warn('Sound preference:',error.message); }
  });
  win = new BrowserWindow({
    title: 'BalanceLab · 数值工坊', width: 1390, height: 900,
    minWidth: 760, minHeight: 540, backgroundColor: '#181819',
    ...(windows ? { icon: path.join(process.resourcesPath, 'BalanceLab.ico') } : {}),
    webPreferences: { preload:path.join(site,'web','audio-preload.cjs'),
      additionalArguments:muted?['--bl-muted']:[], nodeIntegration: false, contextIsolation: true, sandbox: true }
  });
  const wc = win.webContents;
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (e, dest) => { if (!dest.startsWith(url)) e.preventDefault(); });
  wc.session.on('will-download', (_, item) => {
    item.setSaveDialogOptions({title: '保存文件', defaultPath: path.join(app.getPath('downloads'), path.basename(item.getFilename()))});
  });
  // Keep the startup layer visible while the local engine and editor load underneath.
  const layer = new WebContentsView({webPreferences:{sandbox:true,contextIsolation:true,autoplayPolicy:'no-user-gesture-required'}});
  layer.setBackgroundColor('#00000000');
  win.contentView.addChildView(layer);
  const fit = () => {
    const [width,height] = win.getContentSize();
    layer.setBounds({x:0,y:0,width,height});
  };
  fit();
  win.on('resize',fit);
  const view = layer.webContents;
  const forwardEscape = (event,input) => {
    if (input.type === 'keyDown' && input.key === 'Escape' && !view.isDestroyed()) {
      event.preventDefault();
      view.executeJavaScript("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))").catch(() => {});
    }
  };
  wc.on('before-input-event',forwardEscape);
  const shown = view.loadFile(path.join(site,'web','splash.html'),{query:{sound:muted?'off':'on'}}).catch(() => {});
  win.once('closed', () => { if (!view.isDestroyed()) view.close(); });
  return async () => {
    await shown;
    if (quitting) return;
    win.setBackgroundColor('#f6f4ee');
    await win.loadURL(url);
    await view.executeJavaScript('window.workshopReady?.()').catch(() => {});
    if (quitting || win.isDestroyed()) return;
    wc.off('before-input-event',forwardEscape);
    win.off('resize',fit);
    win.contentView.removeChildView(layer);
    view.close();
    wc.focus();
  };
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { win.show(); win.focus(); } });
  app.on('before-quit', () => {
    quitting = true;
    if (engine && engine.pid && engine.exitCode === null) {
      if (windows) spawnSync('taskkill', ['/PID', String(engine.pid), '/T', '/F'], {windowsHide:true, stdio:'ignore'});
      else engine.kill();
    }
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      windows ? {label:'文件',submenu:[{role:'quit',label:'退出'}]} : { role: 'appMenu' }, { role: 'editMenu' },
      {label:'视图',submenu:[{role:'reload'},{role:'resetZoom'},{role:'zoomIn'},{role:'zoomOut'},{role:'togglefullscreen'}]},
      {role:'windowMenu'}
    ]));
    const reveal = openWindow();
    let started = false;
    const data = path.join(app.getPath('userData'), 'local');
    fs.mkdirSync(data,{recursive:true});
    const log = fs.openSync(path.join(app.getPath('userData'),'engine.log'),'a');
    engine = spawn(path.join(process.resourcesPath,'BalanceEngine',windows ? 'BalanceEngine.exe' : 'BalanceEngine'),[],{
      windowsHide:true,
      cwd:site, env:{...process.env,BALANCE_DATA:data,BALANCE_NODE:process.execPath,BALANCE_PORT:'18765',PYTHONUTF8:'1'},
      stdio:['ignore','pipe',log]
    });
    fs.closeSync(log);
    const timer = setTimeout(()=>fail('计算服务启动超时，请查看 '+app.getPath('userData')+'/engine.log'),45000);
    let output = '';
    engine.stdout.on('data',chunk=>{
      output=(output+chunk).slice(-512);
      if (!started && output.includes(url)) {
        started = true;
        clearTimeout(timer);
        reveal().catch(e => fail(e.message));
      }
    });
    engine.on('error',e=>fail(e.message));
    engine.on('exit',()=>fail('计算服务已停止。请检查本机 18765 端口或查看 '+app.getPath('userData')+'/engine.log'));
  }).catch(e=>fail(e.message));
}
