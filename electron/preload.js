'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('afia', {
  rpc: (action, params) => ipcRenderer.invoke('rpc', { action, params }),
  exportCsv: (payload) => ipcRenderer.invoke('export:csv', payload),
  printPdf: (payload) => ipcRenderer.invoke('print:pdf', payload),
  appInfo: () => ipcRenderer.invoke('app:info'),
  revealDb: () => ipcRenderer.invoke('app:reveal-db'),
  reload: () => ipcRenderer.invoke('app:reload')
});
