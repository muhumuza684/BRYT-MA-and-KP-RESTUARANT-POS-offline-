const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('brytmaPrint', (frame) => {
  try { ipcRenderer.invoke('print-html', '<!doctype html>' + frame.contentDocument.documentElement.outerHTML); }
  catch (e) { console.error('Print failed', e); }
});
contextBridge.exposeInMainWorld('brytmaApp', {
  getConfig:   () => ipcRenderer.invoke('cfg-get'),
  setConfig:   (c) => ipcRenderer.invoke('cfg-set', c),
  getPrinters: () => ipcRenderer.invoke('printers'),
  openRecords: () => ipcRenderer.invoke('open-records'),
  backupNow:   () => ipcRenderer.invoke('backup-now')
});
