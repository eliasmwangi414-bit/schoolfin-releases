const { contextBridge, ipcRenderer } = require('electron');

// Expose safe IPC methods to the renderer (React app)
contextBridge.exposeInMainWorld('electronAPI', {
  // Auto-update events
  onUpdateDownloading: (callback) => ipcRenderer.on('update-downloading', (_e, info) => callback(info)),
  onUpdateReady:       (callback) => ipcRenderer.on('update-ready',       (_e, info) => callback(info)),
  onUpdateNotAvailable:(callback) => ipcRenderer.on('update-not-available', () => callback()),
  onUpdateError:       (callback) => ipcRenderer.on('update-error',       (_e, errStr) => callback(errStr)),
  installUpdate:       ()         => ipcRenderer.send('install-update'),
  checkForUpdates:     ()         => ipcRenderer.send('check-for-updates'),
  getVersion:          ()         => ipcRenderer.invoke('get-version'),
});
