const fs = require('fs');
const path = require('path');
const { CONFIG_DIR } = require('./paths');

const CONFIG_PATH = path.join(CONFIG_DIR, 'config.json');
const DEFAULTS = {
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

function mergeConfig(raw = {}) {
    const legacyClaude = {};
    if (typeof raw.model === 'string') legacyClaude.model = raw.model;
    if (typeof raw.effort === 'string') legacyClaude.effort = raw.effort;

    return {
        ...DEFAULTS,
        ...raw,
        provider: raw.provider === 'claude' ? 'claude' : 'codex',
        styleId: typeof raw.styleId === 'string' ? raw.styleId : DEFAULTS.styleId,
        providers: {
            codex: {
                ...DEFAULTS.providers.codex,
                ...(raw.providers?.codex || {})
            },
            claude: {
                ...DEFAULTS.providers.claude,
                ...legacyClaude,
                ...(raw.providers?.claude || {})
            }
        }
    };
}

function readConfig() {
    try {
        return mergeConfig(JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8')));
    } catch {
        return mergeConfig();
    }
}

function writeConfig(partial) {
    const current = readConfig();
    const config = mergeConfig({
        ...current,
        ...partial,
        providers: {
            ...current.providers,
            ...(partial.providers || {}),
            codex: {
                ...current.providers.codex,
                ...(partial.providers?.codex || {})
            },
            claude: {
                ...current.providers.claude,
                ...(partial.providers?.claude || {})
            }
        }
    });
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
    return config;
}

function setupConfigHandlers(ipcMain) {
    ipcMain.handle('config:get', () => readConfig());
    ipcMain.handle('config:set', (_e, partial) => writeConfig(partial));
}

module.exports = { setupConfigHandlers, readConfig, writeConfig, mergeConfig, DEFAULTS };
