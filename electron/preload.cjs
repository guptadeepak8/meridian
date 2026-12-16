const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  minimize: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  toggleFullScreen: () => ipcRenderer.invoke('window:toggle-fullscreen'),
  toggleKiosk: () => ipcRenderer.invoke('window:toggle-kiosk'),
  exitKioskOrFullScreen: () => ipcRenderer.invoke('window:exit-kiosk-or-fullscreen'),
  getWindowState: () => ipcRenderer.invoke('window:get-state'),
  onWindowStateChange: (cb) => {
    const handler = (_evt, state) => cb(state);
    ipcRenderer.on('window:state-changed', handler);
    return () => ipcRenderer.removeListener('window:state-changed', handler);
  },
});
