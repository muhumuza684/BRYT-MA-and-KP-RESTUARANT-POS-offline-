const { contextBridge, ipcRenderer } = require('electron');
const call = (op, a, b) => ipcRenderer.sendSync('db', op, a, b);
contextBridge.exposeInMainWorld('brytmaDB', {
  ok: () => call('ok').v === true,
  getItem: k => call('get', k).v,
  setItem: (k, v) => { const r = call('set', k, v); if (r.err) throw new Error(r.err); },
  removeItem: k => { const r = call('remove', k); if (r.err) throw new Error(r.err); },
  importAll: d => !call('importAll', d).err
});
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
