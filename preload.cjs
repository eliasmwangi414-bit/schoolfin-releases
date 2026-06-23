const { contextBridge, ipcRenderer } = require('electron');

// Expose safe IPC methods to the renderer (React app)
contextBridge.exposeInMainWorld('electronAPI', {
  // Auto-update events
  onUpdateDownloading: (callback) => ipcRenderer.on('update-downloading', (_e, info) => callback(info)),
  onUpdateReady:       (callback) => ipcRenderer.on('update-ready',       (_e, info) => callback(info)),
  installUpdate:       ()         => ipcRenderer.send('install-update'),
  getVersion:          ()         => ipcRenderer.invoke('get-version'),
});
