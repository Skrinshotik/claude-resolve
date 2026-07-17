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
const MAX_STYLE_INHERITANCE_DEPTH = 8;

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
        } else {
            upgradeBundledStyle(path.join(sourceRoot, entry.name), target);
        }
    }
}

function fileSha256(filePath) {
    return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function upgradeBundledStyle(sourceDir, targetDir) {
    const updatePath = path.join(sourceDir, '.bundled-update.json');
    if (!fs.existsSync(updatePath)) return false;
    try {
        // Reject a pack root that is itself a symlink/junction before reading
        // through it. Otherwise an apparently local managed upgrade could
        // follow a reparse point outside the styles directory.
        if (!safeStat(sourceDir).isDirectory() || !safeStat(targetDir).isDirectory()) return false;
        const update = JSON.parse(fs.readFileSync(updatePath, 'utf8'));
        const targetManifest = readManifest(targetDir);
        const rule = (update.upgrades || []).find(candidate => candidate.fromVersion === targetManifest.version);
        if (!rule || !rule.checksums || !Array.isArray(rule.copyFiles)) return false;
        const matchesUnmodifiedRelease = Object.entries(rule.checksums).every(([relativePath, checksum]) => {
            const target = resolveContained(targetDir, relativePath).resolved;
            return fs.existsSync(target) && safeStat(target).isFile() && fileSha256(target) === checksum;
        });
        if (!matchesUnmodifiedRelease) return false;
        const copyPlan = rule.copyFiles.map(relativePath => {
            const source = resolveContained(sourceDir, relativePath).resolved;
            const target = resolveContained(targetDir, relativePath).resolved;
            if (!safeStat(source).isFile()) throw new Error(`Bundled update source is not a file: ${relativePath}`);
            if (fs.existsSync(target) && !Object.prototype.hasOwnProperty.call(rule.checksums, relativePath)) {
                throw new Error(`Bundled update would overwrite an unverified user file: ${relativePath}`);
            }
            return { relativePath, source };
        });

        const parentDir = path.dirname(targetDir);
        const baseName = path.basename(targetDir);
        const nonce = `${process.pid}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
        const stagingDir = path.join(parentDir, `.${baseName}.upgrade-${nonce}`);
        const backupDir = path.join(parentDir, `.${baseName}.backup-${nonce}`);
        try {
            fs.cpSync(targetDir, stagingDir, { recursive: true, errorOnExist: true });
            const manifestEntry = copyPlan.find(entry => normalizedRelative(entry.relativePath) === 'style.json');
            const contentEntries = copyPlan.filter(entry => entry !== manifestEntry);
            for (const entry of [...contentEntries, ...(manifestEntry ? [manifestEntry] : [])]) {
                const stagedTarget = resolveContained(stagingDir, entry.relativePath).resolved;
                fs.mkdirSync(path.dirname(stagedTarget), { recursive: true });
                fs.copyFileSync(entry.source, stagedTarget);
            }
            readManifest(stagingDir);
            fs.renameSync(targetDir, backupDir);
            try {
                fs.renameSync(stagingDir, targetDir);
            } catch (error) {
                fs.renameSync(backupDir, targetDir);
                throw error;
            }
            fs.rmSync(backupDir, { recursive: true, force: true });
        } catch (error) {
            fs.rmSync(stagingDir, { recursive: true, force: true });
            if (fs.existsSync(backupDir) && !fs.existsSync(targetDir)) {
                fs.renameSync(backupDir, targetDir);
            }
            throw error;
        }
        return true;
    } catch {
        // A style pack is user-owned once copied. If upgrade validation fails,
        // preserve it byte-for-byte and let the newer bundled copy remain only
        // inside the plugin installation.
        return false;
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
    const currentStat = safeStat(current);
    if (!currentStat.isDirectory()) return output;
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
    const ancestry = Array.isArray(options._ancestry) ? options._ancestry : [];
    if (ancestry.includes(styleId)) {
        throw new Error(`Style inheritance cycle: ${[...ancestry, styleId].join(' -> ')}`);
    }
    if (ancestry.length >= MAX_STYLE_INHERITANCE_DEPTH) {
        throw new Error(`Style inheritance exceeds ${MAX_STYLE_INHERITANCE_DEPTH} levels`);
    }
    const stylesDir = options.stylesDir || STYLES_DIR;
    const packDir = resolveContained(stylesDir, styleId).resolved;
    const dirStat = safeStat(packDir);
    if (!dirStat.isDirectory()) throw new Error(`Style not found: ${styleId}`);
    const manifest = readManifest(packDir);
    if (manifest.id && manifest.id !== styleId) throw new Error(`style.json id must match folder name: ${styleId}`);
    const warnings = [];
    let parentId = null;
    if (Object.prototype.hasOwnProperty.call(manifest, 'extends')) {
        if (typeof manifest.extends !== 'string' || !STYLE_ID_RE.test(manifest.extends)) {
            throw new Error(`Invalid parent style id: ${manifest.extends}`);
        }
        parentId = manifest.extends;
    }
    let inheritedPromptFiles = [];
    let parentRevision = '';
    let parentStyle = null;
    if (parentId) {
        const parent = loadStylePack(parentId, {
            ...options,
            stylesDir,
            _ancestry: [...ancestry, styleId]
        });
        parentStyle = parent;
        inheritedPromptFiles = parent.promptFiles.map(file => ({
            ...file,
            sourceStyleId: file.sourceStyleId || parent.id
        }));
        parentRevision = parent.revision;
        warnings.push(...parent.warnings.map(warning => `${parentId}: ${warning}`));
    }
    const ownPromptFiles = collectPromptFiles(packDir, manifest, warnings)
        .map(file => ({ ...file, sourceStyleId: styleId }));
    const promptFiles = [...inheritedPromptFiles, ...ownPromptFiles];
    const ownReferenceImages = collectReferenceImages(packDir, warnings)
        .map(file => ({ ...file, sourceStyleId: styleId }));
    const resolvedReferenceImages = [
        ...(parentStyle?.referenceImages || []),
        ...ownReferenceImages
    ];
    if (resolvedReferenceImages.length > MAX_REFERENCE_IMAGES) {
        warnings.push(`Resolved style has more than ${MAX_REFERENCE_IMAGES} reference images; using the first ${MAX_REFERENCE_IMAGES}`);
    }
    const referenceImages = resolvedReferenceImages.slice(0, MAX_REFERENCE_IMAGES);
    const assets = [
        ...(parentStyle?.assets || []),
        ...collectAssets(packDir, styleId, warnings).map(file => ({ ...file, sourceStyleId: styleId }))
    ];
    const promptBytes = promptFiles.reduce((total, file) => total + Buffer.byteLength(file.content, 'utf8'), 0);
    const assetBytes = assets.reduce((total, file) => total + fs.statSync(file.absolutePath).size, 0);
    if (promptBytes > MAX_TEXT_TOTAL_BYTES) {
        throw new Error(`Resolved style prompt exceeds ${Math.round(MAX_TEXT_TOTAL_BYTES / 1024)} KB`);
    }
    if (assetBytes > MAX_ASSET_TOTAL_BYTES) {
        throw new Error(`Resolved style assets exceed ${Math.round(MAX_ASSET_TOTAL_BYTES / 1024 / 1024)} MB`);
    }
    const revision = crypto.createHash('sha256')
        .update(JSON.stringify(manifest))
        .update(parentRevision)
        .update(promptFiles.map(file => `${file.sourceStyleId}\0${file.path}\0${file.content}`).join('\0'))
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
        hidden: manifest.hidden === true,
        extends: parentId,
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
            if (pack.hidden) continue;
            styles.push({
                id: pack.id,
                name: pack.name,
                version: pack.version,
                description: pack.description,
                extends: pack.extends,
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
    const files = style.promptFiles.map(file => {
        const displayPath = file.sourceStyleId && file.sourceStyleId !== style.id
            ? `${file.sourceStyleId}/${file.path}`
            : file.path;
        return `<style_file path="${escapedPromptText(displayPath)}">\n${escapedPromptText(file.content)}\n</style_file>`;
    }
    ).join('\n');
    const assets = style.assets.length
        ? style.assets.map(asset => `- ${asset.url}`).join('\n')
        : '(none)';
    const refs = style.referenceImages.length
        ? style.referenceImages.map(image => {
            const displayPath = image.sourceStyleId && image.sourceStyleId !== style.id
                ? `${image.sourceStyleId}/${image.path}`
                : image.path;
            return `- ${displayPath} (attached as a visual reference)`;
        }).join('\n')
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
    upgradeBundledStyle,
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
