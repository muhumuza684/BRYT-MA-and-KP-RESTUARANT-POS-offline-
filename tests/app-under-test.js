// Starts the real app, but on a throw-away data folder, with fake printers and no pop-ups.
const { app, dialog, shell, ipcMain } = require('electron'), path = require('path');
const dir = process.env.POS_TEST_DIR;
if (!dir) throw new Error('POS_TEST_DIR is not set: refusing to run on real data');
app.setName('Bryt Ma & KP POS');
app.setPath('userData', path.join(dir, 'data')); app.setPath('documents', path.join(dir, 'docs'));
dialog.showMessageBox = async () => ({ response: 0 });
shell.openPath = async () => ''; shell.showItemInFolder = () => {}; shell.openExternal = async () => {};
require('../main.js');
global.jobs = [];
ipcMain.removeHandler('print-html');
ipcMain.handle('print-html', (_e, html, printer) => { global.jobs.push({ printer: printer || '', text: html.replace(/<style>[\s\S]*?<\/style>/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') }); return { ok: true }; });
