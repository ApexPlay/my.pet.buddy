const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  ignore: v => ipcRenderer.send('ignore', v),
  menu: stats => ipcRenderer.send('menu', stats),
  onAction: cb => ipcRenderer.on('action', (_e, a) => cb(a)),
});
