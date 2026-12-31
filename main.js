const { app, BrowserWindow, Menu, ipcMain, shell, dialog, Notification } = require('electron');
const path = require('path');
const fs = require('fs');
let db = null, dbNote = '';

// ---------- Visible records folder: Documents\Bryt Ma & KP POS ----------
const ROOT = () => path.join(app.getPath('documents'), 'Bryt Ma & KP POS');
const BACKUPS = () => path.join(ROOT(), 'Backups');
const EXPORTS = () => path.join(ROOT(), 'Exports');
const RECEIPTS = () => path.join(ROOT(), 'Receipts');
function ensureFolders() {
  for (const d of [ROOT(), BACKUPS(), EXPORTS(), RECEIPTS()]) { try { fs.mkdirSync(d, { recursive: true }); } catch {} }
}

// ---------- Printer settings (kept in the app's own data folder) ----------
const cfgFile = () => path.join(app.getPath('userData'), 'printer-config.json');
let cfg = { silent: true, printer: '', pdfCopy: false };   // printer '' = Windows default, '__PDF__' = save PDFs only
function loadCfg() { try { cfg = { ...cfg, ...JSON.parse(fs.readFileSync(cfgFile(), 'utf8')) }; } catch {} }
function saveCfg() { try { fs.writeFileSync(cfgFile(), JSON.stringify(cfg)); } catch {} }

let win, closing = false;

if (!app.requestSingleInstanceLock()) app.quit();  // never two copies on one data folder
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

// ---------- Automatic backups of all POS data ----------
const stamp = () => new Date().toISOString().slice(0, 10);
async function dump() {
  if (db) return JSON.stringify(db.all());
  return win.webContents.executeJavaScript('JSON.stringify(Object.fromEntries(Object.entries(localStorage)))');
}
async function backupNow() {
  try {
    ensureFolders();
    const file = path.join(BACKUPS(), `auto-backup-${stamp()}.json.gz`), tmp = file + '.tmp';   // one file per day
    const zip = require('zlib').gzipSync;
    if (db) {   // compress in 1 MB pieces so that a large history never sits in memory at once
      const fd = fs.openSync(tmp, 'w'); let buf = [], n = 0;
      const flush = () => { if (n) fs.writeSync(fd, zip(buf.join(''))); buf = []; n = 0; };
      try { db.stream(s => { buf.push(s); n += s.length; if (n > 1e6) flush(); }); flush(); } finally { fs.closeSync(fd); }
    } else {
      const data = await dump();
      if (!data || data === '{}') return false;
      fs.writeFileSync(tmp, zip(data));
    }
    fs.renameSync(tmp, file);
    const files = fs.readdirSync(BACKUPS()).filter(f => f.startsWith('auto-backup-') && f.endsWith('.gz')).sort();
    while (files.length > 14) fs.unlinkSync(path.join(BACKUPS(), files.shift()));   // keep last 30 days
    return true;
  } catch (e) { return false; }
}
async function offerRestoreIfEmpty() {
  try {
    const n = db ? Number(db.hasSetup()) : await win.webContents.executeJavaScript('localStorage.length');
    if (n > 0 || !fs.existsSync(BACKUPS())) return;
    const files = fs.readdirSync(BACKUPS()).filter(f => f.startsWith('auto-backup-')).sort();
    if (!files.length) return;
    const latest = files[files.length - 1];
    const r = await dialog.showMessageBox(win, {
      type: 'question', buttons: ['Restore my data', 'Start fresh'], defaultId: 0, cancelId: 1,
      title: 'Bryt Ma & KP POS', message: 'Saved records were found in your Documents folder.',
      detail: `Restore the latest backup (${latest.replace('auto-backup-', '').replace(/\.json(\.gz)?$/, '')})?`
    });
    if (r.response !== 0) return;
    let buf = fs.readFileSync(path.join(BACKUPS(), latest));
    if (latest.endsWith('.gz')) buf = require('zlib').gunzipSync(buf);
    const raw = buf.toString('utf8');
    await win.webContents.executeJavaScript(
      `(()=>{const d=JSON.parse(${JSON.stringify(raw)}),L=window.brytmaDB&&brytmaDB.ok()?brytmaDB:localStorage;for(const k in d)if(k.startsWith('sahani.'))L.setItem(k,d[k]);})()`);
    win.reload();
  } catch {}
}

// ---------- Database ----------
function openDb() {
  try {
    const d = require('./db');
    ensureFolders();
    dbNote = d.init(path.join(app.getPath('userData'), 'pos.db'), path.join(BACKUPS(), 'Database'));
    db = d;
  } catch (e) { console.error('Database failed to open', e); }
}
ipcMain.on('db', (e, op, a, b) => {
  try {
    if (op === 'ok') e.returnValue = { v: !!db };
    else e.returnValue = { v: db[op](a, b) ?? null };
  } catch (x) { console.error(x); e.returnValue = { v: null, err: String(x.message) }; }
});
let warned = 0, warnedAt = 0;
function upkeep() {
  if (!db) return;
  db.snapshot().catch(x => console.error('Snapshot failed', x));
  try {
    const s = fs.statfsSync(app.getPath('userData')), free = s.bavail * s.bsize;
    // [free space below, hours between reminders, type, title, advice]
    const level = [[5e8, 1, 'error', 'Free up space now.', 'Less than 500 MB is free. Sales may soon stop saving.'],
      [2e9, 24, 'warning', 'This computer is almost full.', 'Less than 2 GB is free. Free up space so that sales keep saving.'],
      [5e9, 168, 'info', 'Space is getting low.', 'Less than 5 GB is free. Clear some space when you can.']].find(x => free < x[0]);
    if (level && (level[0] !== warnedAt || Date.now() - warned > level[1] * 36e5)) {
      warned = Date.now(); warnedAt = level[0];
      dialog.showMessageBox(win, { type: level[2], title: 'Bryt Ma & KP POS', message: level[3], detail: level[4] });
    }
  } catch {}
}

// ---------- Window ----------
function createWindow() {
  openDb();
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 360, minHeight: 500, show: false, title: 'Bryt Ma & KP POS', icon: path.join(__dirname, 'build', 'icon.ico'), autoHideMenuBar: true,
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#1b3f94', symbolColor: '#ffffff', height: 44 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false }
  });
  Menu.setApplicationMenu(null); win.removeMenu();
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    if (i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (i.control && (i.key === '=' || i.key === '+')) { win.webContents.setZoomLevel(win.webContents.getZoomLevel() + 0.5); e.preventDefault(); }
    if (i.control && i.key === '-') { win.webContents.setZoomLevel(win.webContents.getZoomLevel() - 0.5); e.preventDefault(); }
    if (i.control && i.key === '0') { win.webContents.setZoomLevel(0); e.preventDefault(); }
  });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); shell.openExternal(url); } });

  // CSV / backup downloads go straight into Documents\Bryt Ma & KP POS\Exports
  win.webContents.session.on('will-download', (_e, item) => {
    ensureFolders();
    let name = item.getFilename(), p = path.join(EXPORTS(), name);
    if (fs.existsSync(p)) { const ext = path.extname(name); p = path.join(EXPORTS(), `${path.basename(name, ext)}-${Date.now()}${ext}`); }
    item.setSavePath(p);
    item.once('done', (_ev, state) => { if (state === 'completed') shell.showItemInFolder(p); });
  });

  win.webContents.once('did-finish-load', async () => {
    if (dbNote) await dialog.showMessageBox(win, { type: 'warning', title: 'Bryt Ma & KP POS', message: dbNote });
    await offerRestoreIfEmpty();
    upkeep();
  });
  setInterval(upkeep, 60 * 60 * 1000);
  setInterval(backupNow, 30 * 60 * 1000);                // readable backup every 30 minutes
  win.on('close', async (e) => {                         // and once more on exit
    if (closing) return;
    e.preventDefault(); closing = true;
    await backupNow();
    win.close();
  });
}

ipcMain.handle('print-html', async (_e, html, printer) => {
  const chosen = printer || cfg.printer;      // a section's own printer, else the receipt printer
  const pw = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  await pw.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  await new Promise(r => setTimeout(r, 300));
  const savePdf = async () => {
    try {
      ensureFolders();
      const t = new Date(), z = n => String(n).padStart(2, '0');
      const name = `receipt-${t.getFullYear()}${z(t.getMonth()+1)}${z(t.getDate())}-${z(t.getHours())}${z(t.getMinutes())}${z(t.getSeconds())}-${t.getMilliseconds()}-${pw.id}.pdf`;
      fs.writeFileSync(path.join(RECEIPTS(), name), await pw.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true }));
    } catch {}
  };
  // Which printer will really be used? (the chosen one, else the Windows default)
  let target = chosen;
  if (!target) { try { const l = await win.webContents.getPrintersAsync(); const d = l.find(p => p.isDefault); target = d ? d.name : ''; } catch { target = ''; } }
  const virtual = /pdf|xps|onenote|fax|document writer/i;       // PDF-type printers always ask for a file name
  if (chosen === '__PDF__' || !target || virtual.test(target)) {
    await savePdf();
    if (chosen !== '__PDF__') {
      try { new Notification({ title: 'Bryt Ma & KP POS', body: 'No receipt printer is set up. The receipt was saved as a PDF in Documents\\Bryt Ma & KP POS\\Receipts. Choose your printer in Settings > Receipt & printing.' }).show(); } catch {}
    }
    return pw.close();
  }
  if (cfg.pdfCopy) await savePdf();
  const opts = { silent: cfg.silent, printBackground: true };
  if (chosen) opts.deviceName = chosen;
  return new Promise(res => pw.webContents.print(opts, (ok, reason) => { pw.close(); res({ ok, reason }); }));
});
ipcMain.handle('cfg-get', () => cfg);
ipcMain.handle('cfg-set', (_e, c) => { cfg = { ...cfg, ...c }; saveCfg(); return cfg; });
ipcMain.handle('printers', async () => { try { return (await win.webContents.getPrintersAsync()).map(p => ({ name: p.name, label: p.displayName || p.name })); } catch { return []; } });
ipcMain.handle('open-records', () => { ensureFolders(); return shell.openPath(ROOT()); });
ipcMain.handle('storage', () => { const dir = app.getPath('userData'), s = fs.statfsSync(dir); return { used: fs.readdirSync(dir).filter(f => f.startsWith('pos.db')).reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0), free: s.bavail * s.bsize }; });
ipcMain.handle('pdf', async (_e, html, name) => {
  const pw = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
  const tmp = path.join(app.getPath('temp'), 'brytma-report.html');
  try {
    ensureFolders(); fs.writeFileSync(tmp, html); await pw.loadFile(tmp);
    const out = path.join(EXPORTS(), `${path.basename(name)}-${Date.now()}.pdf`);
    fs.writeFileSync(out, await pw.webContents.printToPDF({ pageSize: 'A4', printBackground: true }));
    shell.showItemInFolder(out); return true;
  } catch { return false; } finally { pw.destroy(); }
});
ipcMain.handle('backup-now', () => backupNow());

app.setAppUserModelId('tech.brytma.kppos');
// ---------- Sync between computers ----------
let sy = { role: 'one' }, server = null, timer = null, shared = null, syState = '';
const SYF = () => path.join(app.getPath('userData'), 'sync-config.json');
function startSync() {
  const net = require('./net'); clearInterval(timer); if (server) server.close(); server = null; shared = null; syState = '';
  if (!db) return;
  if (sy.role === 'main') { db.backfill(sy.k); syState = 'Waiting for other computers'; server = net.serve(db, sy.code, 47615, sy.k).on('error', e => { syState = e.message; }); }
  if (sy.role === 'join') {
    let busy = false;
    const tick = async () => { if (busy) return; busy = true; try { const r = await net.sync(db, sy.host, sy.code); shared = r.shared || shared; syState = 'Connected'; } catch (e) { syState = e.message; } busy = false; };
    timer = setInterval(tick, 3000); tick();
  }
}
const saveSync = x => { sy = x; fs.writeFileSync(SYF(), JSON.stringify(sy)); startSync(); };
ipcMain.handle('sync-info', () => ({ ...sy, state: syState, shared, ips: Object.values(require('os').networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal).map(a => a.address), ops: db && sy.role !== 'one' ? db.opsAfter(db.cursor('applied'), db.device(), false) : [] }));
ipcMain.handle('sync-main', (_e, k) => saveSync({ role: 'main', k, code: sy.code || require('./net').newCode() }));
ipcMain.handle('sync-join', async (_e, host, code) => { const r = await require('./net').sync(db, host, code); if (!r.shared) throw new Error('That computer is not set as the main one'); saveSync({ role: 'join', host, code }); return r.shared; });
ipcMain.handle('sync-reset', (_e, k) => { if (sy.role === 'main') db.reset(k); });
ipcMain.handle('sync-stop', () => saveSync({ role: 'one' }));
ipcMain.handle('sync-applied', (_e, n) => { db.cursor('applied', n); });

app.whenReady().then(() => { loadCfg(); ensureFolders(); createWindow(); try { sy = JSON.parse(fs.readFileSync(SYF(), 'utf8')); } catch {} startSync(); });
app.on('window-all-closed', () => app.quit());
