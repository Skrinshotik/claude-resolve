const fs = require('fs');
const path = require('path');
const { spawn, exec, execFileSync } = require('child_process');
const { handleGetProjectName, handleGetCurrentPage, handleGetCurrentTimeline } = require('../resolve');
const { readConfig } = require('../config');
const { CODEX_PATH, CONFIG_DIR, ENV, isMac } = require('../paths');
const { buildSystemPrompt } = require('../claude');

const CODEX_WORK_DIR = path.join(CONFIG_DIR, 'codex-workspace');
const REQUEST_TIMEOUT_MS = 15000;

const CODEX_EFFORTS = [
    { value: 'low', label: 'Low' },
    { value: 'medium', label: 'Medium' },
    { value: 'high', label: 'High' },
    { value: 'xhigh', label: 'Extra high' },
    { value: 'max', label: 'Max' },
    { value: 'ultra', label: 'Ultra' }
];

// Keep the current recommended family visible even when an older CLI has a
// stale model cache. App Server results are still used for every other model.
const RECOMMENDED_MODELS = [
    {
        id: 'gpt-5.6-sol',
        label: 'GPT-5.6 Sol',
        description: 'Flagship; best for complex and polished work',
        isDefault: true,
        efforts: CODEX_EFFORTS
    },
    {
        id: 'gpt-5.6-terra',
        label: 'GPT-5.6 Terra',
        description: 'Balanced everyday workhorse',
        isDefault: false,
        efforts: CODEX_EFFORTS
    },
    {
        id: 'gpt-5.6-luna',
        label: 'GPT-5.6 Luna',
        description: 'Fast and affordable for clear, repeatable work',
        isDefault: false,
        efforts: CODEX_EFFORTS
    }
];

function normalizeRemoteModel(model) {
    const efforts = Array.isArray(model.supportedReasoningEfforts)
        ? model.supportedReasoningEfforts.map(option => ({
            value: option.reasoningEffort,
            label: option.reasoningEffort === 'xhigh'
                ? 'Extra high'
                : option.reasoningEffort.charAt(0).toUpperCase() + option.reasoningEffort.slice(1),
            description: option.description || ''
        }))
        : [];
    return {
        id: model.id || model.model,
        label: model.displayName || model.model || model.id,
        description: model.description || '',
        isDefault: Boolean(model.isDefault),
        hidden: Boolean(model.hidden),
        efforts: efforts.length ? efforts : CODEX_EFFORTS
    };
}

function mergeCodexCatalog(remoteModels = []) {
    const merged = new Map(RECOMMENDED_MODELS.map(model => [model.id, model]));
    for (const remote of remoteModels) {
        const model = normalizeRemoteModel(remote);
        if (!model.id || model.hidden) continue;
        merged.set(model.id, { ...merged.get(model.id), ...model });
    }
    return Array.from(merged.values());
}

let mainWindow = null;
let codexProcess = null;
let stdoutBuffer = '';
let nextRequestId = 1;
let threadId = null;
let activeTurnId = null;
let lastErrorMessage = null;
let onSessionReset = () => {};
const pending = new Map();

function makeIsolationConfig(effectiveConfig = {}) {
    const servers = effectiveConfig.mcp_servers || effectiveConfig.mcpServers || {};
    return {
        mcp_servers: Object.fromEntries(
            Object.keys(servers).map(name => [name, { enabled: false }])
        )
    };
}

async function getIsolationConfig() {
    try {
        const result = await request('config/read', {
            cwd: CODEX_WORK_DIR,
            includeLayers: false
        }, 15000);
        return makeIsolationConfig(result?.config);
    } catch {
        // Isolation is an optimization and a privacy boundary for this narrow
        // generation task. Older App Server versions may not expose config/read;
        // the read-only sandbox and no-tool instructions still remain in force.
        return makeIsolationConfig();
    }
}

function emit(channel, data) {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(channel, data);
    }
}

function emitErrorOnce(message) {
    if (!message || message === lastErrorMessage) return;
    lastErrorMessage = message;
    emit('agent:stderr', message);
}

function rejectPending(error) {
    for (const request of pending.values()) {
        clearTimeout(request.timer);
        request.reject(error);
    }
    pending.clear();
}

function handleNotification(message) {
    const params = message.params || {};
    if (message.method === 'item/agentMessage/delta' && params.delta) {
        try {
            const structured = JSON.parse(params.delta);
            if (structured?.type === 'error' && structured.error?.message) {
                emitErrorOnce(structured.error.message);
                return;
            }
        } catch { /* ordinary assistant text */ }
        emit('agent:stdout', params.delta);
        return;
    }
    if (message.method === 'item/started' && params.item) {
        const item = params.item;
        const toolNames = {
            commandExecution: 'Bash',
            fileChange: 'Write',
            mcpToolCall: 'Tool',
            webSearch: 'WebSearch'
        };
        if (toolNames[item.type]) {
            emit('agent:status', {
                type: 'tool',
                name: toolNames[item.type],
                file: item.command || item.path || item.tool || item.query || null
            });
        }
        return;
    }
    if (message.method === 'thread/tokenUsage/updated') {
        const usage = params.tokenUsage || params.usage || {};
        const output = usage.outputTokens || usage.output_tokens || usage.totalTokens || 0;
        if (output) emit('agent:status', { type: 'tokens', output });
        return;
    }
    if (message.method === 'turn/started' && params.turn?.id) {
        activeTurnId = params.turn.id;
        return;
    }
    if (message.method === 'turn/completed') {
        const turn = params.turn || {};
        activeTurnId = null;
        if (turn.status === 'interrupted') {
            emit('agent:done', 2);
        } else if (turn.status === 'failed') {
            emitErrorOnce(turn.error?.message || 'Codex turn failed.');
            emit('agent:done', 1);
        } else {
            emit('agent:done', 0);
        }
        return;
    }
    if (message.method === 'error') {
        emitErrorOnce(params.error?.message || params.message || 'Codex App Server error.');
    }
}

function handleLine(line) {
    if (!line.trim()) return;
    let message;
    try {
        message = JSON.parse(line);
    } catch {
        return;
    }

    if (message.id !== undefined && pending.has(message.id)) {
        const request = pending.get(message.id);
        pending.delete(message.id);
        clearTimeout(request.timer);
        if (message.error) {
            request.reject(new Error(message.error.message || 'Codex App Server request failed.'));
        } else {
            request.resolve(message.result);
        }
        return;
    }
    if (message.method) handleNotification(message);
}

function notify(method, params = {}) {
    if (!codexProcess?.stdin?.writable) return;
    codexProcess.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
}

function request(method, params = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
    if (!codexProcess?.stdin?.writable) {
        return Promise.reject(new Error('Codex App Server is not running.'));
    }
    const id = nextRequestId++;
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            pending.delete(id);
            reject(new Error(`Codex App Server timed out during ${method}.`));
        }, timeoutMs);
        pending.set(id, { resolve, reject, timer });
        codexProcess.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
}

async function ensureServer() {
    if (codexProcess) return;
    stdoutBuffer = '';
    const useShell = process.platform === 'win32' && /\.(cmd|bat)$/i.test(CODEX_PATH);
    codexProcess = spawn(CODEX_PATH, ['app-server', '--stdio'], {
        shell: useShell,
        stdio: ['pipe', 'pipe', 'pipe'],
        env: ENV,
        windowsHide: true
    });
    const proc = codexProcess;

    proc.stdout.on('data', chunk => {
        if (codexProcess !== proc) return;
        stdoutBuffer += chunk.toString();
        const lines = stdoutBuffer.split(/\r?\n/);
        stdoutBuffer = lines.pop();
        for (const line of lines) handleLine(line);
    });
    proc.stderr.on('data', data => {
        if (codexProcess !== proc) return;
        const text = data.toString();
        // The CLI may warn about an old model cache and still return a valid
        // remote catalog. Only surface fatal-looking diagnostics to the UI.
        if (/panic|fatal|authentication failed/i.test(text)) emit('agent:stderr', text);
    });
    proc.on('error', error => {
        if (codexProcess !== proc) return;
        rejectPending(error);
        emit('agent:stderr', error.message);
    });
    proc.on('close', code => {
        // A process killed by cleanup() can close after its replacement has
        // already started. Never let that stale event clear the new thread or
        // reject requests that belong to the replacement process.
        if (codexProcess !== proc) return;
        codexProcess = null;
        threadId = null;
        activeTurnId = null;
        onSessionReset();
        rejectPending(new Error(`Codex App Server exited with code ${code}.`));
    });

    await request('initialize', {
        clientInfo: {
            name: 'claude-resolve',
            title: 'Claude Resolve',
            version: '0.9.0'
        }
    });
    notify('initialized');
}

async function start() {
    await ensureServer();
    if (threadId) return;

    const [projectName, currentPage, timelineName] = await Promise.all([
        handleGetProjectName(),
        handleGetCurrentPage(),
        handleGetCurrentTimeline()
    ]);
    const config = readConfig();
    const providerConfig = config.providers.codex;
    fs.mkdirSync(CODEX_WORK_DIR, { recursive: true });
    const isolatedConfig = await getIsolationConfig();
    const prompt = buildSystemPrompt(projectName, currentPage, timelineName, config) + `

<tool_policy>
You do not need to inspect files, edit files, run shell commands, browse the web, or call tools for this task. Generate the requested HTML directly in your response. The host plugin, not you, performs preview, rendering, encoding, and DaVinci Resolve import.
</tool_policy>`;

    const result = await request('thread/start', {
        model: providerConfig.model,
        cwd: CODEX_WORK_DIR,
        approvalPolicy: 'never',
        sandbox: providerConfig.sandbox || 'read-only',
        ephemeral: true,
        config: isolatedConfig,
        developerInstructions: prompt,
        serviceName: 'claude-resolve'
    }, 30000);
    threadId = result?.thread?.id;
    if (!threadId) throw new Error('Codex App Server did not return a thread id.');
}

function buildCodexInput(payload) {
    const normalized = typeof payload === 'string' ? { text: payload, images: [] } : payload;
    return [
        { type: 'text', text: String(normalized?.text || '') },
        ...(normalized?.images || []).map(imagePath => ({ type: 'localImage', path: imagePath }))
    ];
}

async function send(_event, payloadOrFactory) {
    try {
        lastErrorMessage = null;
        await start();
        const payload = typeof payloadOrFactory === 'function'
            ? payloadOrFactory()
            : payloadOrFactory;
        const providerConfig = readConfig().providers.codex;
        const params = {
            threadId,
            input: buildCodexInput(payload),
            model: providerConfig.model
        };
        if (providerConfig.effort && providerConfig.effort !== 'auto') {
            params.effort = providerConfig.effort;
        }
        const result = await request('turn/start', params, 30000);
        activeTurnId = result?.turn?.id || activeTurnId;
        return { success: true };
    } catch (error) {
        emitErrorOnce(error.message);
        emit('agent:done', 1);
        return { success: false, error: error.message };
    }
}

async function abort() {
    if (!threadId || !activeTurnId) return;
    try {
        await request('turn/interrupt', { threadId, turnId: activeTurnId });
    } catch (error) {
        emit('agent:stderr', error.message);
    }
}

async function restart() {
    cleanup();
    await start();
}

function checkAuth() {
    try {
        execFileSync(CODEX_PATH, ['--version'], {
            encoding: 'utf-8',
            timeout: 10000,
            env: ENV,
            windowsHide: true,
            shell: process.platform === 'win32' && /\.(cmd|bat)$/i.test(CODEX_PATH)
        });
    } catch {
        return { status: 'not-installed', provider: 'codex' };
    }
    try {
        execFileSync(CODEX_PATH, ['login', 'status'], {
            encoding: 'utf-8',
            timeout: 10000,
            env: ENV,
            windowsHide: true,
            shell: process.platform === 'win32' && /\.(cmd|bat)$/i.test(CODEX_PATH)
        });
        return { status: 'ready', provider: 'codex' };
    } catch {
        return { status: 'not-logged-in', provider: 'codex' };
    }
}

function openLoginTerminal() {
    if (isMac) {
        spawn('osascript', ['-e', `tell application "Terminal" to do script "'${CODEX_PATH}' login"`], {
            detached: true,
            stdio: 'ignore'
        }).unref();
    } else {
        spawn('cmd.exe', ['/c', 'start', '""', 'cmd.exe', '/k', `""${CODEX_PATH}" login"`], {
            detached: true,
            windowsVerbatimArguments: true,
            stdio: 'ignore'
        }).unref();
    }
}

async function listModels() {
    try {
        await ensureServer();
        const result = await request('model/list', { includeHidden: false, limit: 100 }, 30000);
        return { provider: 'codex', models: mergeCodexCatalog(result?.data || []) };
    } catch (error) {
        return {
            provider: 'codex',
            models: mergeCodexCatalog(),
            warning: error.message
        };
    }
}

function cleanup() {
    const proc = codexProcess;
    codexProcess = null;
    threadId = null;
    activeTurnId = null;
    stdoutBuffer = '';
    onSessionReset();
    rejectPending(new Error('Codex provider stopped.'));
    if (proc && !proc.killed) {
        if (process.platform === 'win32') {
            exec(`taskkill /F /T /PID ${proc.pid}`, { windowsHide: true }, () => {});
        } else {
            proc.kill();
        }
    }
}

function setup(win, options = {}) {
    mainWindow = win;
    onSessionReset = typeof options.onSessionReset === 'function'
        ? options.onSessionReset
        : () => {};
}

module.exports = {
    id: 'codex',
    setup,
    start,
    send,
    abort,
    restart,
    checkAuth,
    openLoginTerminal,
    listModels,
    cleanup,
    mergeCodexCatalog,
    RECOMMENDED_MODELS,
    CODEX_EFFORTS,
    makeIsolationConfig,
    buildCodexInput
};
