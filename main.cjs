const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');

// Auto-updater — checks GitHub Releases for new versions
let autoUpdater;
try {
  autoUpdater = require('electron-updater').autoUpdater;
  autoUpdater.autoDownload = true;        // Download update silently in background
  autoUpdater.autoInstallOnAppQuit = true; // Install when user quits

  // Logging for debugging
  autoUpdater.logger = require('electron').app
    ? { info: console.log, warn: console.warn, error: console.error }
    : null;
} catch (e) {
  console.warn('electron-updater not available:', e.message);
}

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 768,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false,
      preload: path.join(__dirname, 'preload.cjs')
    },
    title: 'SchoolFin Desktop',
    backgroundColor: '#090a10',
    autoHideMenuBar: true
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.maximize();

    // Check for updates 3 seconds after launch (give app time to load)
    if (autoUpdater) {
      setTimeout(() => {
        autoUpdater.checkForUpdates().catch(err => {
          console.warn('Update check failed:', err.message);
        });
      }, 3000);
    }
  });
}

// ── Auto-updater event handlers ───────────────────────────────────────────
function setupAutoUpdater() {
  if (!autoUpdater) return;

  autoUpdater.on('update-available', (info) => {
    // Notify the renderer process that an update is downloading
    if (mainWindow) {
      mainWindow.webContents.send('update-downloading', {
        version: info.version
      });
    }
  });

  autoUpdater.on('update-downloaded', (info) => {
    // Notify renderer that update is ready to install
    if (mainWindow) {
      mainWindow.webContents.send('update-ready', {
        version: info.version
      });
    }
  });

  autoUpdater.on('update-not-available', () => {
    if (mainWindow) {
      mainWindow.webContents.send('update-not-available');
    }
  });

  autoUpdater.on('error', (err) => {
    console.warn('Auto-update error:', err.message);
    if (mainWindow) {
      mainWindow.webContents.send('update-error', err.message);
    }
  });
}

// IPC: renderer can trigger install-and-restart
ipcMain.on('install-update', () => {
  if (autoUpdater) autoUpdater.quitAndInstall(false, true);
});

// IPC: renderer can trigger manual update check
ipcMain.on('check-for-updates', () => {
  if (autoUpdater) autoUpdater.checkForUpdates();
});

// IPC: renderer can request current app version
ipcMain.handle('get-version', () => app.getVersion());

app.whenReady().then(() => {
  setupAutoUpdater();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
