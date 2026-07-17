const { readConfig } = require('./config');
const claude = require('./claude');
const codex = require('./providers/codex');
const { formatPromptWithTimelineContext, normalizePromptPayload } = require('./timeline-context');
const {
    loadStylePack,
    formatStyleContext,
    formatClearedStyleContext
} = require('./styles');

const PROVIDERS = { claude, codex };
let mainWindow = null;
let activeProviderId = null;
let activeStyleKey = null;

function configuredProviderId() {
    const id = readConfig().provider;
    return PROVIDERS[id] ? id : 'codex';
}

function providerFor(id = configuredProviderId()) {
    return PROVIDERS[id] || codex;
}

function ensureProvider() {
    const nextId = configuredProviderId();
    if (activeProviderId && activeProviderId !== nextId) {
        providerFor(activeProviderId).cleanup();
        activeStyleKey = null;
    }
    activeProviderId = nextId;
    const provider = providerFor(nextId);
    provider.setup(mainWindow);
    return provider;
}

async function restartActive() {
    if (activeProviderId) providerFor(activeProviderId).cleanup();
    activeProviderId = null;
    activeStyleKey = null;
    return ensureProvider().start();
}

function prepareStyledPrompt(payload) {
    const { text, timelineContext, styleId } = normalizePromptPayload(payload);
    let prompt = formatPromptWithTimelineContext(text, timelineContext);
    let images = [];
    if (styleId) {
        const style = loadStylePack(styleId);
        const nextKey = `${style.id}:${style.revision}`;
        // Backend session state is authoritative. After a provider restart the
        // pack is sent again even if the renderer UI still considers it active.
        const full = nextKey !== activeStyleKey;
        prompt += formatStyleContext(style, full ? 'full' : 'continue');
        if (full) images = style.referenceImages.map(image => image.absolutePath);
        activeStyleKey = nextKey;
        return { text: prompt, images, styleId: style.id, styleRevision: style.revision, styleMode: full ? 'full' : 'continue' };
    }
    if (activeStyleKey) prompt += formatClearedStyleContext();
    activeStyleKey = null;
    return { text: prompt, images, styleId: null, styleRevision: null, styleMode: 'none' };
}

function setupAgentHandlers(ipcMain, win) {
    mainWindow = win;
    ipcMain.handle('agent:send', (event, payload) => {
        try {
            return ensureProvider().send(event, prepareStyledPrompt(payload));
        } catch (error) {
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('agent:stderr', error.message);
                mainWindow.webContents.send('agent:done', 1);
            }
            return { success: false, error: error.message };
        }
    });
    ipcMain.handle('agent:abort', () => ensureProvider().abort());
    ipcMain.handle('agent:restart', restartActive);
    ipcMain.handle('agent:checkAuth', (_event, providerId) => providerFor(providerId).checkAuth());
    ipcMain.handle('agent:openLoginTerminal', (_event, providerId) => providerFor(providerId).openLoginTerminal());
    ipcMain.handle('agent:start', () => ensureProvider().start());
    ipcMain.handle('agent:listModels', (_event, providerId) => providerFor(providerId).listModels());
}

function cleanupAgent() {
    for (const provider of Object.values(PROVIDERS)) provider.cleanup();
    activeProviderId = null;
    activeStyleKey = null;
}

module.exports = {
    setupAgentHandlers,
    cleanupAgent,
    configuredProviderId,
    formatPromptWithTimelineContext,
    normalizePromptPayload,
    prepareStyledPrompt
};
