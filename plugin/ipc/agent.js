const { readConfig } = require('./config');
const claude = require('./claude');
const codex = require('./providers/codex');
const { formatPromptWithTimelineContext, normalizePromptPayload } = require('./timeline-context');

const PROVIDERS = { claude, codex };
let mainWindow = null;
let activeProviderId = null;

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
    }
    activeProviderId = nextId;
    const provider = providerFor(nextId);
    provider.setup(mainWindow);
    return provider;
}

async function restartActive() {
    if (activeProviderId) providerFor(activeProviderId).cleanup();
    activeProviderId = null;
    return ensureProvider().start();
}

function setupAgentHandlers(ipcMain, win) {
    mainWindow = win;
    ipcMain.handle('agent:send', (event, payload) => {
        const { text, timelineContext } = normalizePromptPayload(payload);
        return ensureProvider().send(event, formatPromptWithTimelineContext(text, timelineContext));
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
}

module.exports = {
    setupAgentHandlers,
    cleanupAgent,
    configuredProviderId,
    formatPromptWithTimelineContext,
    normalizePromptPayload
};
