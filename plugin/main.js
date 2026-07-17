// Claude Resolve — Main Process
// Sandboxed Electron app loaded by DaVinci Resolve as a Workflow Integration Plugin.
// IPC handlers are split into ipc/ modules.

const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const { setupResolveHandlers } = require('./ipc/resolve');
const { setupAgentHandlers, cleanupAgent } = require('./ipc/agent');
const { setupOverlayHandlers } = require('./ipc/overlay');
const { setupConfigHandlers } = require('./ipc/config');
const { setupUpdateHandlers } = require('./ipc/updates');
const { setupPreviewHandlers } = require('./ipc/preview');
const { setupStyleHandlers, cleanupStyleWatcher } = require('./ipc/styles');

let mainWindow = null;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 500,
        height: 700,
        alwaysOnTop: true,
        useContentSize: true,
        icon: path.join(__dirname, 'src', 'assets', 'favicon.png'),
        webPreferences: {
            preload: path.join(__dirname, 'preload.js')
        }
    });

    mainWindow.on('close', () => {
        cleanupAgent();
        app.quit();
    });
    mainWindow.loadFile('dist/index.html');
}

app.whenReady().then(async () => {
    createWindow();
    setupResolveHandlers(ipcMain);
    setupAgentHandlers(ipcMain, mainWindow);
    setupOverlayHandlers(ipcMain, mainWindow);
    setupConfigHandlers(ipcMain);
    setupUpdateHandlers(ipcMain);
    setupPreviewHandlers(ipcMain);
    setupStyleHandlers(ipcMain, mainWindow, shell);
    ipcMain.handle('window:resize', (_event, { width, height }) => {
        mainWindow.setSize(width, height);
    });
    ipcMain.handle('shell:openExternal', (_event, url) => {
        shell.openExternal(url);
    });
});

app.on('window-all-closed', () => {
    cleanupStyleWatcher();
    if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
