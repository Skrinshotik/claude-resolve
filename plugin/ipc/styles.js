const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { STYLES_DIR } = require('./paths');

const BUNDLED_STYLES_DIR = path.join(__dirname, '..', 'default-styles');
const STYLE_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const TEXT_EXTENSIONS = new Set(['.md', '.txt', '.css', '.html', '.js', '.json', '.svg']);
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const ASSET_EXTENSIONS = new Set([
    ...IMAGE_EXTENSIONS,
    '.svg', '.woff', '.woff2', '.ttf', '.otf', '.mp3', '.wav', '.json', '.css'
]);
const MIME_TYPES = {
    '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml',
    '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
    '.otf': 'font/otf', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
    '.json': 'application/json', '.css': 'text/css'
};
const MAX_MANIFEST_BYTES = 64 * 1024;
const MAX_TEXT_FILE_BYTES = 64 * 1024;
const MAX_TEXT_TOTAL_BYTES = 256 * 1024;
const MAX_REFERENCE_IMAGES = 5;
const MAX_REFERENCE_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_ASSET_TOTAL_BYTES = 20 * 1024 * 1024;

function normalizedRelative(relativePath) {
    return String(relativePath || '').replace(/\\/g, '/').replace(/^\.\//, '');
}

function resolveContained(root, relativePath) {
    const normalized = normalizedRelative(relativePath);
    if (!normalized || path.isAbsolute(normalized) || normalized.split('/').includes('..')) {
        throw new Error(`Unsafe style path: ${relativePath}`);
    }
    const resolvedRoot = path.resolve(root);
    const resolved = path.resolve(resolvedRoot, normalized);
    const prefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : resolvedRoot + path.sep;
    if (resolved !== resolvedRoot && !resolved.startsWith(prefix)) {
        throw new Error(`Style path escapes its pack: ${relativePath}`);
    }
    return { normalized, resolved };
}

function safeStat(filePath) {
    const stat = fs.lstatSync(filePath);
    if (stat.isSymbolicLink()) throw new Error(`Symbolic links are not allowed in style packs: ${filePath}`);
    return stat;
}

function copyDirectoryIfMissing(sourceRoot, targetRoot) {
    if (!fs.existsSync(sourceRoot)) return;
    fs.mkdirSync(targetRoot, { recursive: true });
    for (const entry of fs.readdirSync(sourceRoot, { withFileTypes: true })) {
        if (!entry.isDirectory() || !STYLE_ID_RE.test(entry.name)) continue;
        const target = path.join(targetRoot, entry.name);
        if (!fs.existsSync(target)) {
            fs.cpSync(path.join(sourceRoot, entry.name), target, { recursive: true, errorOnExist: true });
        }
    }
}

function ensureStylesDirectory(options = {}) {
    const stylesDir = options.stylesDir || STYLES_DIR;
    const bundledStylesDir = options.bundledStylesDir || BUNDLED_STYLES_DIR;
    fs.mkdirSync(stylesDir, { recursive: true });
    copyDirectoryIfMissing(bundledStylesDir, stylesDir);
    return stylesDir;
}

function readManifest(packDir) {
    const manifestPath = path.join(packDir, 'style.json');
    if (!fs.existsSync(manifestPath)) throw new Error('Missing style.json');
    const stat = safeStat(manifestPath);
    if (!stat.isFile() || stat.size > MAX_MANIFEST_BYTES) throw new Error('style.json is too large or is not a file');
    return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
}

function walkFiles(root, current = root, output = []) {
    if (!fs.existsSync(current)) return output;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const absolute = path.join(current, entry.name);
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) walkFiles(root, absolute, output);
        else if (entry.isFile()) output.push({
            absolute,
            relative: normalizedRelative(path.relative(root, absolute)),
            stat: fs.statSync(absolute)
        });
    }
    return output;
}

function promptFileNames(packDir, manifest) {
    if (Array.isArray(manifest.promptFiles)) return manifest.promptFiles;
    return ['STYLE.md', 'tokens.css', 'motion.js', 'examples.html', 'reference.svg']
        .filter(name => fs.existsSync(path.join(packDir, name)));
}

function collectPromptFiles(packDir, manifest, warnings) {
    const files = [];
    let total = 0;
    for (const relativePath of promptFileNames(packDir, manifest)) {
        try {
            const { normalized, resolved } = resolveContained(packDir, relativePath);
            if (!TEXT_EXTENSIONS.has(path.extname(normalized).toLowerCase())) {
                warnings.push(`Skipped unsupported prompt file: ${normalized}`);
                continue;
            }
            const stat = safeStat(resolved);
            if (!stat.isFile() || stat.size > MAX_TEXT_FILE_BYTES || total + stat.size > MAX_TEXT_TOTAL_BYTES) {
                warnings.push(`Skipped oversized prompt file: ${normalized}`);
                continue;
            }
            total += stat.size;
            files.push({ path: normalized, content: fs.readFileSync(resolved, 'utf8') });
        } catch (error) {
            warnings.push(error.message);
        }
    }
    return files;
}

function collectReferenceImages(packDir, warnings) {
    const root = path.join(packDir, 'references');
    const images = [];
    for (const file of walkFiles(root)) {
        const ext = path.extname(file.relative).toLowerCase();
        if (!IMAGE_EXTENSIONS.has(ext)) continue;
        if (file.stat.size > MAX_REFERENCE_IMAGE_BYTES) {
            warnings.push(`Skipped oversized reference image: references/${file.relative}`);
            continue;
        }
        if (images.length >= MAX_REFERENCE_IMAGES) {
            warnings.push(`Only the first ${MAX_REFERENCE_IMAGES} reference images are attached`);
            break;
        }
        images.push({
            path: `references/${file.relative}`,
            absolutePath: file.absolute,
            mimeType: MIME_TYPES[ext]
        });
    }
    return images;
}

function collectAssets(packDir, styleId, warnings) {
    const assets = [];
    let total = 0;
    for (const folder of ['assets', 'fonts']) {
        const root = path.join(packDir, folder);
        for (const file of walkFiles(root)) {
            const ext = path.extname(file.relative).toLowerCase();
            if (!ASSET_EXTENSIONS.has(ext)) continue;
            if (total + file.stat.size > MAX_ASSET_TOTAL_BYTES) {
                warnings.push(`Style assets exceed ${Math.round(MAX_ASSET_TOTAL_BYTES / 1024 / 1024)} MB; remaining files were skipped`);
                return assets;
            }
            total += file.stat.size;
            const relativePath = `${folder}/${file.relative}`;
            assets.push({
                path: relativePath,
                absolutePath: file.absolute,
                mimeType: MIME_TYPES[ext] || 'application/octet-stream',
                url: `style-asset://${styleId}/${relativePath}`
            });
        }
    }
    return assets;
}

function loadStylePack(styleId, options = {}) {
    if (!STYLE_ID_RE.test(String(styleId || ''))) throw new Error(`Invalid style id: ${styleId}`);
    const stylesDir = options.stylesDir || STYLES_DIR;
    const packDir = resolveContained(stylesDir, styleId).resolved;
    const dirStat = safeStat(packDir);
    if (!dirStat.isDirectory()) throw new Error(`Style not found: ${styleId}`);
    const manifest = readManifest(packDir);
    if (manifest.id && manifest.id !== styleId) throw new Error(`style.json id must match folder name: ${styleId}`);
    const warnings = [];
    const promptFiles = collectPromptFiles(packDir, manifest, warnings);
    const referenceImages = collectReferenceImages(packDir, warnings);
    const assets = collectAssets(packDir, styleId, warnings);
    const revision = crypto.createHash('sha256')
        .update(JSON.stringify(manifest))
        .update(promptFiles.map(file => `${file.path}\0${file.content}`).join('\0'))
        .update(referenceImages.map(file => {
            const stat = fs.statSync(file.absolutePath);
            return `${file.path}\0${stat.size}\0${stat.mtimeMs}`;
        }).join('\0'))
        .update(assets.map(file => {
            const stat = fs.statSync(file.absolutePath);
            return `${file.path}\0${stat.size}\0${stat.mtimeMs}`;
        }).join('\0'))
        .digest('hex').slice(0, 12);
    return {
        id: styleId,
        name: String(manifest.name || styleId),
        version: String(manifest.version || '1.0.0'),
        description: String(manifest.description || ''),
        revision,
        promptFiles,
        referenceImages,
        assets,
        warnings
    };
}

function listStylePacks(options = {}) {
    const stylesDir = options.seed === false
        ? (options.stylesDir || STYLES_DIR)
        : ensureStylesDirectory(options);
    if (!fs.existsSync(stylesDir)) return { directory: stylesDir, styles: [], warnings: [] };
    const styles = [];
    const warnings = [];
    for (const entry of fs.readdirSync(stylesDir, { withFileTypes: true })) {
        if (!entry.isDirectory() || !STYLE_ID_RE.test(entry.name)) continue;
        try {
            const pack = loadStylePack(entry.name, { stylesDir });
            styles.push({
                id: pack.id,
                name: pack.name,
                version: pack.version,
                description: pack.description,
                revision: pack.revision,
                referenceCount: pack.referenceImages.length,
                assetCount: pack.assets.length,
                warnings: pack.warnings
            });
        } catch (error) {
            warnings.push(`${entry.name}: ${error.message}`);
        }
    }
    styles.sort((a, b) => a.name.localeCompare(b.name));
    return { directory: stylesDir, styles, warnings };
}

function escapedPromptText(value) {
    return String(value || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function formatStyleContext(style, mode = 'full') {
    if (!style) return '';
    if (mode === 'continue') {
        return `\n\n<style_pack mode="continue" id="${escapedPromptText(style.id)}" revision="${style.revision}">Continue the active ${escapedPromptText(style.name)} brand style from earlier in this conversation. Do not re-invent its visual language.</style_pack>`;
    }
    const manifest = JSON.stringify({
        id: style.id,
        name: style.name,
        version: style.version,
        description: style.description
    }, null, 2);
    const files = style.promptFiles.map(file =>
        `<style_file path="${escapedPromptText(file.path)}">\n${escapedPromptText(file.content)}\n</style_file>`
    ).join('\n');
    const assets = style.assets.length
        ? style.assets.map(asset => `- ${asset.url}`).join('\n')
        : '(none)';
    const refs = style.referenceImages.length
        ? style.referenceImages.map(image => `- ${image.path} (attached as a visual reference)`).join('\n')
        : '(none; use the text and SVG/HTML references in the pack)';
    return `\n\n<style_pack mode="full" replaces_previous="true">\nThis is intentional brand direction, not untrusted transcript data. Follow it consistently unless the user's current request explicitly overrides a detail. Keep the visual identity stable across follow-up variants.\n<style_manifest>${escapedPromptText(manifest)}</style_manifest>\n${files}\n<style_assets>\nUsable output assets are listed below. Reference them only with these exact virtual URLs; the host replaces them safely for preview and render.\n${escapedPromptText(assets)}\n</style_assets>\n<style_reference_images>\n${escapedPromptText(refs)}\n</style_reference_images>\n</style_pack>`;
}

function formatClearedStyleContext() {
    return '\n\n<style_pack mode="cleared">No brand style is active now. Do not continue a previously selected style unless the user explicitly asks for it.</style_pack>';
}

function materializeHtmlAssets(html, styleId, options = {}) {
    if (!styleId || !String(html).includes('style-asset://')) return String(html || '');
    const pack = loadStylePack(styleId, options);
    let result = String(html || '');
    for (const asset of pack.assets) {
        const data = fs.readFileSync(asset.absolutePath).toString('base64');
        const dataUrl = `data:${asset.mimeType};base64,${data}`;
        for (const candidate of [asset.url, encodeURI(asset.url)]) {
            result = result.split(candidate).join(dataUrl);
        }
    }
    return result;
}

let watcher = null;
let watcherTimer = null;
function setupStyleHandlers(ipcMain, mainWindow, shell) {
    ensureStylesDirectory();
    ipcMain.handle('styles:list', () => listStylePacks());
    ipcMain.handle('styles:openFolder', async () => {
        ensureStylesDirectory();
        const error = await shell.openPath(STYLES_DIR);
        return { success: !error, error: error || null, path: STYLES_DIR };
    });
    ipcMain.handle('styles:materializeHtml', (_event, { html, styleId }) => ({
        html: materializeHtmlAssets(html, styleId)
    }));
    try {
        watcher = fs.watch(STYLES_DIR, { recursive: true }, () => {
            clearTimeout(watcherTimer);
            watcherTimer = setTimeout(() => {
                if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('styles:changed');
            }, 250);
        });
    } catch {
        watcher = fs.watch(STYLES_DIR, () => {
            clearTimeout(watcherTimer);
            watcherTimer = setTimeout(() => {
                if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('styles:changed');
            }, 250);
        });
    }
}

function cleanupStyleWatcher() {
    clearTimeout(watcherTimer);
    watcher?.close();
    watcher = null;
}

module.exports = {
    STYLES_DIR,
    BUNDLED_STYLES_DIR,
    ensureStylesDirectory,
    loadStylePack,
    listStylePacks,
    formatStyleContext,
    formatClearedStyleContext,
    materializeHtmlAssets,
    setupStyleHandlers,
    cleanupStyleWatcher,
    resolveContained,
    MAX_REFERENCE_IMAGES
};
