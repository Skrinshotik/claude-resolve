// Platform-aware paths for Claude Resolve plugin.
// Centralizes Windows ↔ macOS path differences and executable resolution.

const os = require('os');
const fs = require('fs');
const path = require('path');
const { execSync, execFileSync } = require('child_process');

const isMac = process.platform === 'darwin';

// Base application-support directory (APPDATA equivalent on macOS)
const APP_SUPPORT = isMac
    ? path.join(os.homedir(), 'Library', 'Application Support')
    : process.env.APPDATA;

const RESOLVE_DATA = path.join(APP_SUPPORT, 'Blackmagic Design', 'DaVinci Resolve');

// Rendered .mov output directory
const RENDER_DIR = path.join(RESOLVE_DATA, 'Claude Resolve', 'renders');

// Thumbnail directory (one PNG per render, written by render.js)
const THUMBNAIL_DIR = path.join(RENDER_DIR, 'thumbnails');

// Plugin config directory
const CONFIG_DIR = path.join(RESOLVE_DATA, 'Claude Resolve');

// User-editable brand/style packs. Bundled defaults are copied here once and
// never overwrite a user's customized version.
const STYLES_DIR = path.join(CONFIG_DIR, 'styles');

// Resolve an executable: try a shell lookup first (inherits whatever PATH
// the lookup shell has), then known install locations. Falls back to the
// first candidate. Shared by claude.js and overlay.js.
function findExecutable(candidates, verifyCmd) {
    try {
        const out = execSync(verifyCmd, { encoding: 'utf-8', shell: true, timeout: 5000 }).trim();
        for (const line of out.split(/\r?\n/)) {
            const found = line.trim();
            if (found && fs.existsSync(found)) return found;
        }
    } catch (_e) { /* fall through to candidates */ }
    for (const p of candidates) {
        if (fs.existsSync(p)) return p;
    }
    return candidates[0]; // last resort
}

function parseCliVersion(output) {
    const match = String(output || '').match(/(\d+)\.(\d+)\.(\d+)/);
    return match ? match.slice(1).map(Number) : null;
}

function compareCliVersions(left, right) {
    for (let index = 0; index < 3; index++) {
        const difference = (left?.[index] || 0) - (right?.[index] || 0);
        if (difference) return difference;
    }
    return 0;
}

function codexDesktopRuntimeCandidates() {
    if (isMac) return [];
    const runtimeRoot = path.join(process.env.LOCALAPPDATA || '', 'OpenAI', 'Codex', 'bin');
    try {
        return fs.readdirSync(runtimeRoot, { withFileTypes: true })
            .filter(entry => entry.isDirectory())
            .map(entry => path.join(runtimeRoot, entry.name, 'codex.exe'))
            .filter(candidate => fs.existsSync(candidate));
    } catch {
        return [];
    }
}

function findNewestCodex(candidates, verifyCmd) {
    const discovered = [];
    try {
        const output = execSync(verifyCmd, { encoding: 'utf-8', shell: true, timeout: 5000 });
        discovered.push(...output.split(/\r?\n/).map(line => line.trim()).filter(Boolean));
    } catch { /* fall through to explicit candidates */ }

    const unique = [...new Set([...candidates, ...discovered].filter(Boolean))];
    let best = null;
    for (const candidate of unique) {
        if (!fs.existsSync(candidate)) continue;
        try {
            const output = execFileSync(candidate, ['--version'], {
                encoding: 'utf-8',
                timeout: 10000,
                windowsHide: true,
                shell: process.platform === 'win32' && /\.(cmd|bat)$/i.test(candidate)
            });
            const version = parseCliVersion(output);
            if (version && (!best || compareCliVersions(version, best.version) > 0)) {
                best = { candidate, version };
            }
        } catch { /* candidate is not runnable from this process */ }
    }
    return best?.candidate || findExecutable(candidates, verifyCmd);
}

// ── Claude Code CLI ──────────────────────────────────────────────
// DaVinci Resolve is a launchd GUI app: it never inherits the user's
// terminal PATH, so a bare `claude` lookup fails on macOS. Resolve an
// absolute path from known locations, plus a login+interactive shell
// (`zsh -lic`) which sources the user's rc files and so sees nvm / fnm /
// Homebrew installs the static list can't enumerate.
const CLAUDE_CANDIDATES = [
    '/usr/local/bin/claude',
    '/opt/homebrew/bin/claude',
    path.join(os.homedir(), '.claude', 'local', 'claude'),
    path.join(os.homedir(), '.npm-global', 'bin', 'claude'),
    path.join(os.homedir(), '.bun', 'bin', 'claude'),
    path.join(os.homedir(), '.volta', 'bin', 'claude'),
    path.join(os.homedir(), '.local', 'bin', 'claude'),
    'claude'
];
// nvm / fnm install global bins under version-specific dirs the static list
// can't enumerate — the login+interactive shell probe sources the user's rc
// and so resolves those.
const CLAUDE_VERIFY_CMD = "zsh -lic 'command -v claude' 2>/dev/null";

// Resolve per-OS. macOS uses the login-shell probe + candidates (launchd strips
// PATH). Windows GUI apps inherit a usable PATH, but a custom npm prefix / fnm /
// Volta can move the CLI off the default %APPDATA%\npm path, so try `where
// claude` plus a candidate list there too.
const WIN_CLAUDE_CANDIDATES = [
    path.join(process.env.APPDATA || '', 'npm', 'claude.cmd'),
    path.join(process.env.LOCALAPPDATA || '', 'npm', 'claude.cmd'),
    path.join(os.homedir(), '.volta', 'bin', 'claude.exe'),
    path.join(os.homedir(), '.claude', 'local', 'claude.exe'),
    'claude.cmd'
];
const CLAUDE_PATH = isMac
    ? findExecutable(CLAUDE_CANDIDATES, CLAUDE_VERIFY_CMD)
    : findExecutable(WIN_CLAUDE_CANDIDATES, 'where claude 2>nul');

// Codex CLI. The desktop app ships a native executable on Windows, while npm,
// Homebrew, Volta, nvm and fnm installs use the same common bin locations as
// Claude Code.
const CODEX_CANDIDATES = isMac
    ? [
        '/usr/local/bin/codex',
        '/opt/homebrew/bin/codex',
        path.join(os.homedir(), '.npm-global', 'bin', 'codex'),
        path.join(os.homedir(), '.bun', 'bin', 'codex'),
        path.join(os.homedir(), '.volta', 'bin', 'codex'),
        path.join(os.homedir(), '.local', 'bin', 'codex'),
        'codex'
    ]
    : [
        process.env.CODEX_CLI_PATH || '',
        ...codexDesktopRuntimeCandidates(),
        path.join(process.env.LOCALAPPDATA || '', 'Programs', 'OpenAI', 'Codex', 'bin', 'codex.exe'),
        path.join(process.env.APPDATA || '', 'npm', 'codex.cmd'),
        path.join(process.env.LOCALAPPDATA || '', 'npm', 'codex.cmd'),
        path.join(os.homedir(), '.volta', 'bin', 'codex.exe'),
        'codex.exe',
        'codex.cmd'
    ].filter(Boolean);
const CODEX_VERIFY_CMD = isMac
    ? "zsh -lic 'command -v codex' 2>/dev/null"
    : 'where codex 2>nul';
const CODEX_PATH = process.env.CODEX_CLI_PATH && fs.existsSync(process.env.CODEX_CLI_PATH)
    ? process.env.CODEX_CLI_PATH
    : findNewestCodex(CODEX_CANDIDATES, CODEX_VERIFY_CMD);

// Augmented environment for spawning the CLI. On macOS the launchd PATH is
// stripped down to /usr/bin:/bin:/usr/sbin:/sbin — prepend the resolved
// CLI's own bin dir plus the common Homebrew/Node locations so `claude`
// (a `#!/usr/bin/env node` script) and anything it shells out to resolve.
function buildEnv() {
    if (!isMac) return process.env;
    const cliDirs = [path.dirname(CLAUDE_PATH), path.dirname(CODEX_PATH)];
    const prepend = [
        ...cliDirs.filter(dir => dir && dir !== '.'),
        '/usr/local/bin',
        '/opt/homebrew/bin'
    ].filter(Boolean);
    const merged = [];
    for (const dir of [...prepend, ...(process.env.PATH || '').split(':')]) {
        if (dir && !merged.includes(dir)) merged.push(dir);
    }
    return { ...process.env, PATH: merged.join(':') };
}
const ENV = buildEnv();

// FFmpeg executable candidates
const FFMPEG_CANDIDATES = isMac
    ? [
        '/opt/homebrew/bin/ffmpeg',
        '/usr/local/bin/ffmpeg',
        'ffmpeg'
    ]
    : [
        path.join(process.env.PROGRAMFILES || '', 'FFmpeg', 'ffmpeg.exe'),
        path.join(process.env.PROGRAMFILES || '', 'FFmpeg', 'bin', 'ffmpeg.exe'),
        // ProgramW6432 = native Program Files even from a 32-bit process.
        path.join(process.env.ProgramW6432 || '', 'FFmpeg', 'bin', 'ffmpeg.exe'),
        // winget shim + scoop shim (choco/PATH installs are caught by `where`).
        path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe'),
        path.join(os.homedir(), 'scoop', 'shims', 'ffmpeg.exe'),
        'ffmpeg'
    ];

// macOS: a login+interactive shell sees Homebrew/nvm PATHs that launchd's
// stripped PATH (and a plain `which`) would miss — match the claude probe.
const FFMPEG_VERIFY_CMD = isMac
    ? "zsh -lic 'command -v ffmpeg' 2>/dev/null"
    : 'where ffmpeg';

// Playwright browser cache. Pin it so install-time and run-time resolve the
// SAME per-user location (these values match Playwright's per-OS default).
const PLAYWRIGHT_BROWSERS_PATH = isMac
    ? path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright')
    : path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'ms-playwright');

module.exports = {
    isMac,
    findExecutable,
    CLAUDE_PATH,
    CODEX_PATH,
    ENV,
    RENDER_DIR,
    THUMBNAIL_DIR,
    CONFIG_DIR,
    STYLES_DIR,
    FFMPEG_CANDIDATES,
    FFMPEG_VERIFY_CMD,
    PLAYWRIGHT_BROWSERS_PATH,
    parseCliVersion,
    compareCliVersions
};
