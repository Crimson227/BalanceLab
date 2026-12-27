const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('desktopAudio',{
  enabled:!process.argv.includes('--bl-muted'),
  setEnabled:enabled=>ipcRenderer.send('bl-sound',!!enabled)
});
