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
    const data = await dump();
    if (!data || data === '{}') return false;
    ensureFolders();
    fs.writeFileSync(path.join(BACKUPS(), `auto-backup-${stamp()}.json`), data);   // one file per day
    const files = fs.readdirSync(BACKUPS()).filter(f => f.startsWith('auto-backup-')).sort();
    while (files.length > 30) fs.unlinkSync(path.join(BACKUPS(), files.shift()));   // keep last 30 days
    return true;
  } catch (e) { return false; }
}
async function offerRestoreIfEmpty() {
  try {
    const n = db ? Object.values(db.all()).filter(v => String(v).includes('"setup":true')).length : await win.webContents.executeJavaScript('localStorage.length');
    if (n > 0 || !fs.existsSync(BACKUPS())) return;
    const files = fs.readdirSync(BACKUPS()).filter(f => f.startsWith('auto-backup-')).sort();
    if (!files.length) return;
    const latest = files[files.length - 1];
    const r = await dialog.showMessageBox(win, {
      type: 'question', buttons: ['Restore my data', 'Start fresh'], defaultId: 0, cancelId: 1,
      title: 'Bryt Ma & KP POS', message: 'Saved records were found in your Documents folder.',
      detail: `Restore the latest backup (${latest.replace('auto-backup-', '').replace('.json', '')})?`
    });
    if (r.response !== 0) return;
    const raw = fs.readFileSync(path.join(BACKUPS(), latest), 'utf8');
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
let warned = 0;
function upkeep() {
  if (!db) return;
  db.snapshot().catch(x => console.error('Snapshot failed', x));
  try {
    const s = fs.statfsSync(app.getPath('userData')), free = s.bavail * s.bsize;
    if (free < 2e9 && Date.now() - warned > 864e5) {
      warned = Date.now();
      dialog.showMessageBox(win, { type: 'warning', title: 'Bryt Ma & KP POS', message: 'This computer is almost full.', detail: 'Less than 2 GB is free. Free up space so that sales keep saving.' });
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

ipcMain.handle('print-html', async (_e, html) => {
  const pw = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  await pw.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  await new Promise(r => setTimeout(r, 300));
  const savePdf = async () => {
    try {
      ensureFolders();
      const t = new Date(), z = n => String(n).padStart(2, '0');
      const name = `receipt-${t.getFullYear()}${z(t.getMonth()+1)}${z(t.getDate())}-${z(t.getHours())}${z(t.getMinutes())}${z(t.getSeconds())}.pdf`;
      fs.writeFileSync(path.join(RECEIPTS(), name), await pw.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true }));
    } catch {}
  };
  // Which printer will really be used? (the chosen one, else the Windows default)
  let target = cfg.printer;
  if (!target) { try { const l = await win.webContents.getPrintersAsync(); const d = l.find(p => p.isDefault); target = d ? d.name : ''; } catch { target = ''; } }
  const virtual = /pdf|xps|onenote|fax|document writer/i;       // PDF-type printers always ask for a file name
  if (cfg.printer === '__PDF__' || !target || virtual.test(target)) {
    await savePdf();
    if (cfg.printer !== '__PDF__') {
      try { new Notification({ title: 'Bryt Ma & KP POS', body: 'No receipt printer is set up. The receipt was saved as a PDF in Documents\\Bryt Ma & KP POS\\Receipts. Choose your printer in Settings > Receipt & printing.' }).show(); } catch {}
    }
    return pw.close();
  }
  if (cfg.pdfCopy) await savePdf();
  const opts = { silent: cfg.silent, printBackground: true };
  if (cfg.printer) opts.deviceName = cfg.printer;
  pw.webContents.print(opts, () => pw.close());
});
ipcMain.handle('cfg-get', () => cfg);
ipcMain.handle('cfg-set', (_e, c) => { cfg = { ...cfg, ...c }; saveCfg(); return cfg; });
ipcMain.handle('printers', async () => { try { return (await win.webContents.getPrintersAsync()).map(p => ({ name: p.name, label: p.displayName || p.name })); } catch { return []; } });
ipcMain.handle('open-records', () => { ensureFolders(); return shell.openPath(ROOT()); });
ipcMain.handle('backup-now', () => backupNow());

app.setAppUserModelId('tech.brytma.kppos');
app.whenReady().then(() => { loadCfg(); ensureFolders(); createWindow(); });
app.on('window-all-closed', () => app.quit());
