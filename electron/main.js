'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { openDatabase } = require('./db');
const { buildRpc } = require('./queries');

if (process.env.AFIA_NO_SANDBOX) app.commandLine.appendSwitch('no-sandbox');
if (process.env.AFIA_NO_GPU) app.disableHardwareAcceleration();

const TEST_DIR = process.env.AFIA_TEST_DIR || '';
let win = null;
let db = null;
let rpc = null;

function dbPath() {
  if (process.env.AFIA_DB) return process.env.AFIA_DB;
  return path.join(app.getPath('userData'), 'afia-hospital.db');
}

function createWindow() {
  win = new BrowserWindow({
    width: 1500,
    height: 950,
    minWidth: 1180,
    minHeight: 720,
    show: false,
    backgroundColor: '#080d12',
    title: 'Afia Hospital — عافية',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  win.once('ready-to-show', () => win.show());
  const devUrl = process.env.AFIA_DEV_URL;
  if (devUrl) win.loadURL(devUrl);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

function targetFile(suggested) {
  if (TEST_DIR) {
    fs.mkdirSync(TEST_DIR, { recursive: true });
    return path.join(TEST_DIR, suggested);
  }
  return null;
}

ipcMain.handle('rpc', async (_e, { action, params }) => {
  try {
    return { ok: true, data: rpc(action, params) };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
});

ipcMain.handle('export:csv', async (_e, { suggestedName, csv }) => {
  let file = targetFile(suggestedName);
  if (!file) {
    const r = await dialog.showSaveDialog(win, {
      title: 'حفظ ملف CSV / Save CSV file',
      defaultPath: path.join(app.getPath('downloads'), suggestedName),
      filters: [{ name: 'CSV', extensions: ['csv'] }]
    });
    if (r.canceled || !r.filePath) return { ok: false, canceled: true };
    file = r.filePath;
  }
  fs.writeFileSync(file, '\ufeff' + csv, 'utf8');
  return { ok: true, path: file };
});

ipcMain.handle('print:pdf', async (_e, { suggestedName, landscape }) => {
  let file = targetFile(suggestedName);
  if (!file) {
    const r = await dialog.showSaveDialog(win, {
      title: 'حفظ ملف PDF / Save PDF file',
      defaultPath: path.join(app.getPath('downloads'), suggestedName),
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    });
    if (r.canceled || !r.filePath) return { ok: false, canceled: true };
    file = r.filePath;
  }
  const pdf = await win.webContents.printToPDF({
    printBackground: true,
    landscape: !!landscape,
    pageSize: 'A4',
    margins: { marginType: 'custom', top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 }
  });
  fs.writeFileSync(file, pdf);
  return { ok: true, path: file };
});

ipcMain.handle('app:info', async () => ({ dbPath: dbPath(), version: app.getVersion() }));
ipcMain.handle('app:reveal-db', async () => { shell.showItemInFolder(dbPath()); return { ok: true }; });
ipcMain.handle('app:reload', async () => { win.reload(); return { ok: true }; });

app.whenReady().then(() => {
  db = openDatabase(dbPath());
  rpc = buildRpc(db, { dbPath: dbPath(), version: app.getVersion() });
  Menu.setApplicationMenu(null);
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => {
  try { if (db) db.close(); } catch (e) { /* ignore */ }
  app.quit();
});
