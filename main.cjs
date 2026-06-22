const { app, BrowserWindow } = require('electron');
const path = require('path');

function createWindow() {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 768,
    show: false, // Don't show until ready-to-show
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false // Necessary for some local file protocol loads depending on routing
    },
    title: "SchoolFin Desktop",
    backgroundColor: '#090a10',
    autoHideMenuBar: true
  });

  // Remove the default menu entirely
  mainWindow.setMenuBarVisibility(false);

  // Load the index.html from the dist directory
  mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));

  // Show gracefully when loaded
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.maximize();
  });
}

// This method will be called when Electron has finished initialization
app.whenReady().then(() => {
  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// Quit when all windows are closed, except on macOS
app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});
