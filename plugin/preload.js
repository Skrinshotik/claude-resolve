// Claude Resolve — Preload Bridge
// Exposes a safe resolveAPI surface to the renderer via contextBridge.
// Each method maps 1:1 to an ipcMain.handle channel in main.js.

const { contextBridge, ipcRenderer } = require('electron/renderer');

contextBridge.exposeInMainWorld('resolveAPI', {
    // Navigation
    openPage: (pageName) => ipcRenderer.invoke('resolve:openPage', pageName),
    getCurrentPage: () => ipcRenderer.invoke('resolve:getCurrentPage'),

    // Project
    getProjectName: () => ipcRenderer.invoke('resolve:getProjectName'),

    // Timeline
    getCurrentTimeline: () => ipcRenderer.invoke('resolve:getCurrentTimeline'),
    getTimelineContext: () => ipcRenderer.invoke('resolve:getTimelineContext'),
    validateTimelineContext: (context) => ipcRenderer.invoke('resolve:validateTimelineContext', context),

    // Lifecycle
    cleanup: () => ipcRenderer.invoke('resolve:cleanup')
});

contextBridge.exposeInMainWorld('overlayAPI', {
    renderMov: (data) => ipcRenderer.invoke('overlay:renderMov', data),
    onRenderProgress: (callback) => {
        const handler = (_e, data) => callback(data);
        ipcRenderer.on('overlay:renderProgress', handler);
        return () => ipcRenderer.removeListener('overlay:renderProgress', handler);
    },
    listRenders: () => ipcRenderer.invoke('renders:list'),
    deleteRender: (name) => ipcRenderer.invoke('renders:delete', name),
    revealRender: (name) => ipcRenderer.invoke('renders:reveal', name),
    deleteAllRenders: () => ipcRenderer.invoke('renders:deleteAll'),
    syncToMediaPool: () => ipcRenderer.invoke('renders:syncToMediaPool')
});

const agentAPI = {
    checkAuth: (provider) => ipcRenderer.invoke('agent:checkAuth', provider),
    openLoginTerminal: (provider) => ipcRenderer.invoke('agent:openLoginTerminal', provider),
    start: () => ipcRenderer.invoke('agent:start'),
    restart: () => ipcRenderer.invoke('agent:restart'),
    sendPrompt: (payload) => ipcRenderer.invoke('agent:send', payload),
    abort: () => ipcRenderer.invoke('agent:abort'),
    listModels: (provider) => ipcRenderer.invoke('agent:listModels', provider),
    onOutput: (callback) => ipcRenderer.on('agent:stdout', (_e, data) => callback(data)),
    onError: (callback) => ipcRenderer.on('agent:stderr', (_e, data) => callback(data)),
    onDone: (callback) => ipcRenderer.on('agent:done', (_e, code) => callback(code)),
    onStatus: (callback) => ipcRenderer.on('agent:status', (_e, data) => callback(data))
};

contextBridge.exposeInMainWorld('agentAPI', agentAPI);

contextBridge.exposeInMainWorld('windowAPI', {
    resize: ({ width, height }) => ipcRenderer.invoke('window:resize', { width, height }),
    openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url)
});

contextBridge.exposeInMainWorld('configAPI', {
    get: () => ipcRenderer.invoke('config:get'),
    set: (partial) => ipcRenderer.invoke('config:set', partial)
});

contextBridge.exposeInMainWorld('updatesAPI', {
    check: (opts) => ipcRenderer.invoke('app:checkUpdate', opts)
});

contextBridge.exposeInMainWorld('previewAPI', {
    getRealtimeBundle: () => ipcRenderer.invoke('preview:getRealtimeBundle')
});

contextBridge.exposeInMainWorld('styleAPI', {
    list: () => ipcRenderer.invoke('styles:list'),
    openFolder: () => ipcRenderer.invoke('styles:openFolder'),
    materializeHtml: (payload) => ipcRenderer.invoke('styles:materializeHtml', payload),
    onChanged: (callback) => {
        const handler = () => callback();
        ipcRenderer.on('styles:changed', handler);
        return () => ipcRenderer.removeListener('styles:changed', handler);
    }
});
