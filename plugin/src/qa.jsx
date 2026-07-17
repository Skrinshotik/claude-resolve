// Development-only renderer harness. Vite serves this entry during UI tests;
// the production build still uses index.html and Electron's preload bridge.
let config = {
    provider: 'codex',
    providers: {
        codex: { model: 'gpt-5.6-sol', effort: 'medium', sandbox: 'read-only' },
        claude: { model: 'sonnet', effort: 'auto' }
    },
    styleId: 'subtitle-systems',
    fps: 25,
    width: 1920,
    height: 1080
};

const catalogs = {
    codex: {
        provider: 'codex',
        models: [
            { id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol', description: 'Flagship', efforts: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'].map(value => ({ value, label: value })) },
            { id: 'gpt-5.6-terra', label: 'GPT-5.6 Terra', description: 'Balanced', efforts: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'].map(value => ({ value, label: value })) },
            { id: 'gpt-5.6-luna', label: 'GPT-5.6 Luna', description: 'Fast', efforts: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'].map(value => ({ value, label: value })) }
        ]
    },
    claude: {
        provider: 'claude',
        models: [
            { id: 'opus', label: 'Opus', efforts: ['auto', 'low', 'medium', 'high'].map(value => ({ value, label: value })) },
            { id: 'sonnet', label: 'Sonnet', efforts: ['auto', 'low', 'medium', 'high'].map(value => ({ value, label: value })) },
            { id: 'haiku', label: 'Haiku', efforts: ['auto', 'low', 'medium'].map(value => ({ value, label: value })) }
        ]
    }
};

function mergeConfig(partial) {
    config = {
        ...config,
        ...partial,
        providers: {
            ...config.providers,
            ...(partial.providers || {}),
            codex: { ...config.providers.codex, ...(partial.providers?.codex || {}) },
            claude: { ...config.providers.claude, ...(partial.providers?.claude || {}) }
        }
    };
    return config;
}

window.resolveAPI = {
    cleanup: async () => {},
    getProjectName: async () => 'Claude Resolve Codex QA',
    getCurrentPage: async () => 'edit',
    getCurrentTimeline: async () => 'QA Timeline',
    getTimelineContext: async () => ({
        projectId: 'qa-project',
        projectName: 'Claude Resolve Codex QA',
        timelineId: 'qa-timeline',
        timelineName: 'QA Timeline',
        source: 'video',
        fps: 25,
        inFrame: 100,
        outFrameInclusive: 149,
        durationFrames: 50,
        durationSeconds: 2,
        trackIndex: 1,
        trackName: 'Dialogue',
        captionCount: 2,
        cues: [
            { start: '00:00.000', end: '00:00.800', text: 'First caption' },
            { start: '00:00.900', end: '00:01.800', text: 'Second caption' }
        ],
        warning: null
    }),
    validateTimelineContext: async () => ({ valid: true }),
    openPage: async () => true
};
window.overlayAPI = {
    listRenders: async () => [],
    deleteRender: async () => {},
    deleteAllRenders: async () => {},
    revealRender: () => {},
    syncToMediaPool: async () => ({ synced: 0 }),
    renderMov: async () => ({ success: true, placed: true }),
    onRenderProgress: () => () => {}
};
const qaAgentListeners = { output: null, error: null, done: null, status: null };
const qaStyles = [
    ['contour-compare', 'Contour — Compare', 'Two-side comparisons'],
    ['contour-flow', 'Contour — Flow', 'Technical flows and architecture'],
    ['subtitle-systems', 'Contour — Overlay', 'Footage-aware transparent overlay'],
    ['contour-punch', 'Contour — Punchline', 'Minimal kinetic phrase'],
    ['contour-card', 'Contour — Signal Card', 'Self-contained editorial panel'],
    ['contour-visual', 'Contour — Visual', 'Image-led explanation']
].map(([id, name, description], index) => ({
    id,
    name,
    version: '2.0.0',
    extends: 'contour-core',
    revision: `qa-revision-${index + 1}`,
    description,
    referenceCount: 2,
    assetCount: 0,
    warnings: []
}));
let qaStyleChanged = null;
window.__qa = { sentPrompts: [], styleScans: 0, openedStylesFolder: false, materialized: [] };
document.documentElement.dataset.qaSentPrompts = '[]';
window.agentAPI = {
    checkAuth: async provider => ({ provider, status: 'ready' }),
    listModels: async provider => catalogs[provider],
    start: async () => {},
    restart: async () => {},
    sendPrompt: async payload => {
        window.__qa.sentPrompts.push(payload);
        document.documentElement.dataset.qaSentPrompts = JSON.stringify(window.__qa.sentPrompts);
        queueMicrotask(() => {
            qaAgentListeners.output?.('QA response received.');
            qaAgentListeners.done?.(0);
        });
    },
    abort: async () => {},
    openLoginTerminal: async () => {},
    onOutput: callback => { qaAgentListeners.output = callback; },
    onError: callback => { qaAgentListeners.error = callback; },
    onDone: callback => { qaAgentListeners.done = callback; },
    onStatus: callback => { qaAgentListeners.status = callback; }
};
window.configAPI = {
    get: async () => config,
    set: async partial => mergeConfig(partial)
};
window.styleAPI = {
    list: async () => {
        window.__qa.styleScans += 1;
        return { directory: 'C:\\QA\\styles', styles: qaStyles, warnings: [] };
    },
    openFolder: async () => {
        window.__qa.openedStylesFolder = true;
        return { success: true, path: 'C:\\QA\\styles' };
    },
    materializeHtml: async payload => {
        window.__qa.materialized.push(payload);
        return { html: payload.html.replaceAll('style-asset://contour-core/assets/mark.svg', 'data:image/svg+xml;base64,PHN2Zy8+') };
    },
    onChanged: callback => {
        qaStyleChanged = callback;
        return () => { qaStyleChanged = null; };
    }
};
window.__qa.triggerStyleChange = () => qaStyleChanged?.();
window.updatesAPI = { check: async () => ({ current: '0.9.1-beta', hasUpdate: false }) };
window.windowAPI = { resize: async () => {}, openExternal: () => {} };
window.previewAPI = { getRealtimeBundle: async () => ({}) };

await import('./main.jsx');
