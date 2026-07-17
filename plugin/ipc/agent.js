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

function createStyleSessionState(options = {}) {
    const styleLoader = options.loadStylePack || loadStylePack;
    let activeStyleKey = null;
    let generation = 0;

    return {
        reset() {
            activeStyleKey = null;
            generation += 1;
        },
        prepare(payload) {
            const { text, timelineContext, styleId } = normalizePromptPayload(payload);
            let prompt = formatPromptWithTimelineContext(text, timelineContext);
            let images = [];
            if (styleId) {
                const style = styleLoader(styleId);
                const nextKey = `${style.id}:${style.revision}`;
                const full = nextKey !== activeStyleKey;
                prompt += formatStyleContext(style, full ? 'full' : 'continue');
                if (full) images = style.referenceImages.map(image => image.absolutePath);
                return {
                    text: prompt,
                    images,
                    styleId: style.id,
                    styleRevision: style.revision,
                    styleMode: full ? 'full' : 'continue',
                    nextStyleKey: nextKey
                };
            }
            if (activeStyleKey) prompt += formatClearedStyleContext();
            return {
                text: prompt,
                images,
                styleId: null,
                styleRevision: null,
                styleMode: 'none',
                nextStyleKey: null
            };
        },
        commit(prepared, attemptGeneration) {
            if (!prepared || attemptGeneration !== generation) return false;
            activeStyleKey = prepared.nextStyleKey;
            return true;
        },
        get generation() {
            return generation;
        },
        get activeStyleKey() {
            return activeStyleKey;
        }
    };
}

const styleSession = createStyleSessionState();

function resetStyleSession() {
    styleSession.reset();
}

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
        resetStyleSession();
    }
    activeProviderId = nextId;
    const provider = providerFor(nextId);
    provider.setup(mainWindow, {
        onSessionReset: () => {
            if (activeProviderId === nextId) resetStyleSession();
        }
    });
    return provider;
}

async function restartActive() {
    if (activeProviderId) providerFor(activeProviderId).cleanup();
    activeProviderId = null;
    resetStyleSession();
    return ensureProvider().start();
}

function prepareStyledPrompt(payload) {
    return styleSession.prepare(payload);
}

async function sendWithStyleSession(provider, event, payload, state = styleSession) {
    let prepared = null;
    let attemptGeneration = null;
    const result = await provider.send(event, () => {
        prepared = state.prepare(payload);
        attemptGeneration = state.generation;
        const { nextStyleKey: _nextStyleKey, ...providerPayload } = prepared;
        return providerPayload;
    });
    if (result?.success === false) return result;
    state.commit(prepared, attemptGeneration);
    return result || { success: true };
}

function setupAgentHandlers(ipcMain, win) {
    mainWindow = win;
    ipcMain.handle('agent:send', async (event, payload) => {
        try {
            const provider = ensureProvider();
            return await sendWithStyleSession(provider, event, payload);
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
    resetStyleSession();
}

module.exports = {
    setupAgentHandlers,
    cleanupAgent,
    configuredProviderId,
    formatPromptWithTimelineContext,
    normalizePromptPayload,
    prepareStyledPrompt,
    createStyleSessionState,
    sendWithStyleSession
};
