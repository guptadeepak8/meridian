const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const path = require('path');

let mainWindow = null;

function getState(win) {
  return {
    isMaximized: win.isMaximized(),
    isFullScreen: win.isFullScreen(),
    isKiosk: win.isKiosk(),
  };
}

function sendState(win) {
  if (!win || win.isDestroyed()) return;
  win.webContents.send('window:state-changed', getState(win));
}

function createWindow() {
  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 1480,
    height: 900,
    minWidth: 1180,
    minHeight: 700,
    frame: false,
    autoHideMenuBar: true,
    backgroundColor: '#090B0F',
    title: 'Meridian',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    if (process.argv.includes('--kiosk')) {
      mainWindow.setKiosk(true);
    } else if (process.argv.includes('--fullscreen')) {
      mainWindow.setFullScreen(true);
    }
    sendState(mainWindow);
  });

  ['maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen'].forEach((evt) => {
    mainWindow.on(evt, () => sendState(mainWindow));
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('window:minimize', () => mainWindow?.minimize());
ipcMain.handle('window:toggle-maximize', () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
  sendState(mainWindow);
});
ipcMain.handle('window:close', () => mainWindow?.close());
ipcMain.handle('window:toggle-fullscreen', () => {
  if (!mainWindow) return false;
  if (mainWindow.isKiosk()) mainWindow.setKiosk(false);
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  sendState(mainWindow);
  return next;
});
ipcMain.handle('window:toggle-kiosk', () => {
  if (!mainWindow) return false;
  const next = !mainWindow.isKiosk();
  mainWindow.setKiosk(next);
  sendState(mainWindow);
  return next;
});
ipcMain.handle('window:exit-kiosk-or-fullscreen', () => {
  if (!mainWindow) return;
  if (mainWindow.isKiosk()) mainWindow.setKiosk(false);
  if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
  sendState(mainWindow);
});
ipcMain.handle('window:get-state', () =>
  mainWindow ? getState(mainWindow) : { isMaximized: false, isFullScreen: false, isKiosk: false }
);

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
