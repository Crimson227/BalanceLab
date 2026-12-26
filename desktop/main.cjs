'use strict';
const { app, BrowserWindow, dialog, Menu } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const url = 'http://127.0.0.1:18765/';
let engine, win, quitting = false;
const site = path.join(process.resourcesPath, 'site');
function fail(message) {
  if (quitting) return;
  dialog.showErrorBox('BalanceLab 启动失败', message);
  app.quit();
}
function openWindow() {
  win = new BrowserWindow({
    title: 'BalanceLab · 数值工坊', width: 1390, height: 900,
    minWidth: 760, minHeight: 540, backgroundColor: '#f6f4ee',
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true }
  });
  const wc = win.webContents;
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (e, dest) => { if (!dest.startsWith(url)) e.preventDefault(); });
  wc.session.on('will-download', (_, item) => {
    item.setSaveDialogOptions({title: '保存文件', defaultPath: path.join(app.getPath('downloads'), path.basename(item.getFilename()))});
  });
  win.loadURL(url).catch(e => fail(e.message));
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { win.show(); win.focus(); } });
  app.on('before-quit', () => { quitting = true; if (engine) engine.kill(); });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { role: 'appMenu' }, { role: 'editMenu' },
      {label:'视图',submenu:[{role:'reload'},{role:'resetZoom'},{role:'zoomIn'},{role:'zoomOut'},{role:'togglefullscreen'}]},
      {role:'windowMenu'}
    ]));
    const data = path.join(app.getPath('userData'), 'local');
    fs.mkdirSync(data,{recursive:true});
    const log = fs.openSync(path.join(app.getPath('userData'),'engine.log'),'a');
    engine = spawn(path.join(process.resourcesPath,'BalanceEngine','BalanceEngine'),[],{
      cwd:site, env:{...process.env,BALANCE_DATA:data,BALANCE_NODE:process.execPath,BALANCE_PORT:'18765',PYTHONUTF8:'1'},
      stdio:['ignore','pipe',log]
    });
    fs.closeSync(log);
    const timer = setTimeout(()=>fail('计算服务启动超时，请查看 '+app.getPath('userData')+'/engine.log'),45000);
    let output = '';
    engine.stdout.on('data',chunk=>{
      output=(output+chunk).slice(-512);
      if (!win && output.includes(url)) {clearTimeout(timer);openWindow();}
    });
    engine.on('error',e=>fail(e.message));
    engine.on('exit',()=>fail('计算服务已停止。请检查本机 18765 端口或查看 '+app.getPath('userData')+'/engine.log'));
  }).catch(e=>fail(e.message));
}
