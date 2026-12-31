const { contextBridge, ipcRenderer } = require('electron');
const call = (op, a, b) => ipcRenderer.sendSync('db', op, a, b);
contextBridge.exposeInMainWorld('brytmaDB', {
  ok: () => call('ok').v === true,
  getItem: k => call('get', k).v,
  setItem: (k, v) => { const r = call('set', k, v); if (r.err) throw new Error(r.err); },
  patch: (k, meta, ch) => { const r = call('patch', k, { meta, ch }); if (r.err) throw new Error(r.err); },
  recent: (k, since) => call('recent', k, since).v,
  older: (k, off) => { const r = call('older', k, off); if (r.err) throw new Error(r.err); return r.v; },
  removeItem: k => { const r = call('remove', k); if (r.err) throw new Error(r.err); },
  importAll: d => !call('importAll', d).err
});
contextBridge.exposeInMainWorld('brytmaPrint', (frame, printer) => {
  try { ipcRenderer.invoke('print-html', '<!doctype html>' + frame.contentDocument.documentElement.outerHTML, printer).then(r => { if (r && r.ok === false && !/cancel/i.test(r.reason || '')) window.postMessage({ brytmaPrint: true }, '*'); }); }
  catch (e) { console.error('Print failed', e); }
});
contextBridge.exposeInMainWorld('brytmaApp', {
  getConfig:   () => ipcRenderer.invoke('cfg-get'),
  setConfig:   (c) => ipcRenderer.invoke('cfg-set', c),
  getPrinters: () => ipcRenderer.invoke('printers'),
  openRecords: () => ipcRenderer.invoke('open-records'),
  pdf:         (h, n) => ipcRenderer.invoke('pdf', h, n),
  storage:     () => ipcRenderer.invoke('storage'),
  backupNow:   () => ipcRenderer.invoke('backup-now')
});

contextBridge.exposeInMainWorld('brytmaSync', {
  info:    () => ipcRenderer.invoke('sync-info'),
  main:    k => ipcRenderer.invoke('sync-main', k),
  join:    (host, code) => ipcRenderer.invoke('sync-join', host, code),
  reset:   k => ipcRenderer.invoke('sync-reset', k),
  stop:    () => ipcRenderer.invoke('sync-stop'),
  applied: n => ipcRenderer.invoke('sync-applied', n),
  merge:   (state, ops) => ops.reduce(require('./sync').apply, state),
});
