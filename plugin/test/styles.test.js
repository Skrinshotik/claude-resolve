const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const {
    BUNDLED_STYLES_DIR,
    ensureStylesDirectory,
    loadStylePack,
    listStylePacks,
    formatStyleContext,
    materializeHtmlAssets
} = require('../ipc/styles');
const { buildCodexInput } = require('../ipc/providers/codex');
const { buildClaudeContent } = require('../ipc/claude');

function temporaryRoot(t) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-resolve-styles-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    return root;
}

function writePack(root, id = 'test-style') {
    const pack = path.join(root, id);
    fs.mkdirSync(path.join(pack, 'references'), { recursive: true });
    fs.mkdirSync(path.join(pack, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(pack, 'style.json'), JSON.stringify({
        id,
        name: 'Test Style',
        version: '1.2.3',
        description: 'Repeatable test identity',
        promptFiles: ['STYLE.md', '../escape.md']
    }));
    fs.writeFileSync(path.join(pack, 'STYLE.md'), 'Use <strong>mint</strong> and coral.');
    fs.writeFileSync(path.join(pack, 'references', 'look.png'), Buffer.from('fake-png'));
    fs.writeFileSync(path.join(pack, 'assets', 'mark.svg'), '<svg></svg>');
    return pack;
}

test('style packs scan safely and serialize prompt, references, assets and warnings', t => {
    const stylesDir = temporaryRoot(t);
    writePack(stylesDir);
    const result = listStylePacks({ stylesDir, seed: false });
    assert.equal(result.styles.length, 1);
    assert.equal(result.styles[0].id, 'test-style');
    assert.equal(result.styles[0].referenceCount, 1);
    assert.equal(result.styles[0].assetCount, 1);
    assert.ok(result.styles[0].warnings.some(warning => warning.includes('Unsafe style path')));

    const pack = loadStylePack('test-style', { stylesDir });
    const prompt = formatStyleContext(pack, 'full');
    assert.match(prompt, /style-asset:\/\/test-style\/assets\/mark\.svg/);
    assert.match(prompt, /&lt;strong&gt;mint&lt;\/strong&gt;/);
    assert.match(prompt, /attached as a visual reference/);
    const continuation = formatStyleContext(pack, 'continue');
    assert.match(continuation, /mode="continue"/);
    assert.doesNotMatch(continuation, /mint/);
});

test('bundled styles are seeded once without overwriting user edits', t => {
    const root = temporaryRoot(t);
    const bundledStylesDir = path.join(root, 'bundled');
    const stylesDir = path.join(root, 'user');
    const bundledPack = writePack(bundledStylesDir, 'seeded');
    fs.writeFileSync(path.join(bundledPack, 'STYLE.md'), 'bundled');
    ensureStylesDirectory({ stylesDir, bundledStylesDir });
    fs.writeFileSync(path.join(stylesDir, 'seeded', 'STYLE.md'), 'user edit');
    ensureStylesDirectory({ stylesDir, bundledStylesDir });
    assert.equal(fs.readFileSync(path.join(stylesDir, 'seeded', 'STYLE.md'), 'utf8'), 'user edit');
});

test('visible presets inherit a hidden core and revisions follow core changes', t => {
    const stylesDir = temporaryRoot(t);
    const core = path.join(stylesDir, 'contour-core');
    const preset = path.join(stylesDir, 'contour-flow');
    fs.mkdirSync(path.join(core, 'references'), { recursive: true });
    fs.mkdirSync(path.join(core, 'assets'), { recursive: true });
    fs.mkdirSync(preset, { recursive: true });
    fs.writeFileSync(path.join(core, 'style.json'), JSON.stringify({
        id: 'contour-core', name: 'Contour Core', version: '2.0.0', hidden: true,
        promptFiles: ['SYSTEM.md']
    }));
    fs.writeFileSync(path.join(core, 'SYSTEM.md'), 'shared visual language');
    fs.writeFileSync(path.join(core, 'references', 'look.png'), Buffer.from('reference'));
    fs.writeFileSync(path.join(core, 'assets', 'mark.svg'), '<svg></svg>');
    fs.writeFileSync(path.join(preset, 'style.json'), JSON.stringify({
        id: 'contour-flow', name: 'Contour — Flow', version: '2.0.0',
        extends: 'contour-core', promptFiles: ['VARIANT.md']
    }));
    fs.writeFileSync(path.join(preset, 'VARIANT.md'), 'flow-specific grammar');

    const listed = listStylePacks({ stylesDir, seed: false });
    assert.deepEqual(listed.styles.map(style => style.id), ['contour-flow']);
    assert.equal(listed.styles[0].extends, 'contour-core');

    const first = loadStylePack('contour-flow', { stylesDir });
    assert.deepEqual(first.promptFiles.map(file => file.sourceStyleId), ['contour-core', 'contour-flow']);
    assert.deepEqual(first.referenceImages.map(file => file.sourceStyleId), ['contour-core']);
    assert.deepEqual(first.assets.map(file => file.sourceStyleId), ['contour-core']);
    assert.match(formatStyleContext(first, 'full'), /contour-core\/SYSTEM\.md/);
    assert.match(formatStyleContext(first, 'full'), /contour-core\/references\/look\.png/);
    assert.match(formatStyleContext(first, 'full'), /flow-specific grammar/);
    const inheritedAssetHtml = materializeHtmlAssets(
        '<img src="style-asset://contour-core/assets/mark.svg">',
        'contour-flow',
        { stylesDir }
    );
    assert.match(inheritedAssetHtml, /data:image\/svg\+xml;base64,/);

    fs.writeFileSync(path.join(core, 'style.json'), JSON.stringify({
        id: 'contour-core', name: 'Contour Core', version: '2.0.1', hidden: true,
        promptFiles: ['SYSTEM.md']
    }));
    const second = loadStylePack('contour-flow', { stylesDir });
    assert.notEqual(second.revision, first.revision);
});

test('inherited reference images are capped parent-first with a warning', t => {
    const stylesDir = temporaryRoot(t);
    const core = path.join(stylesDir, 'core-style');
    const child = path.join(stylesDir, 'child-style');
    fs.mkdirSync(path.join(core, 'references'), { recursive: true });
    fs.mkdirSync(path.join(child, 'references'), { recursive: true });
    fs.writeFileSync(path.join(core, 'style.json'), JSON.stringify({
        id: 'core-style', name: 'Core', version: '1.0.0', hidden: true, promptFiles: []
    }));
    fs.writeFileSync(path.join(child, 'style.json'), JSON.stringify({
        id: 'child-style', name: 'Child', version: '1.0.0', extends: 'core-style', promptFiles: []
    }));
    for (let index = 0; index < 5; index += 1) {
        fs.writeFileSync(path.join(core, 'references', `core-${index}.png`), Buffer.from(`core-${index}`));
    }
    fs.writeFileSync(path.join(child, 'references', 'child.png'), Buffer.from('child'));

    const pack = loadStylePack('child-style', { stylesDir });
    assert.equal(pack.referenceImages.length, 5);
    assert.ok(pack.referenceImages.every(image => image.sourceStyleId === 'core-style'));
    assert.ok(pack.warnings.some(warning => warning.includes('using the first 5')));
});

test('style inheritance cycles are rejected', t => {
    const stylesDir = temporaryRoot(t);
    for (const [id, parent] of [['style-a', 'style-b'], ['style-b', 'style-a']]) {
        const dir = path.join(stylesDir, id);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'style.json'), JSON.stringify({
            id, name: id, version: '1.0.0', extends: parent, promptFiles: []
        }));
    }
    assert.throws(
        () => loadStylePack('style-a', { stylesDir }),
        /Style inheritance cycle: style-a -> style-b -> style-a/
    );
});

test('style inheritance enforces its maximum depth', t => {
    const stylesDir = temporaryRoot(t);
    for (let index = 0; index < 9; index += 1) {
        const id = `depth-${index}`;
        const dir = path.join(stylesDir, id);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'style.json'), JSON.stringify({
            id,
            name: id,
            version: '1.0.0',
            ...(index < 8 ? { extends: `depth-${index + 1}` } : {}),
            promptFiles: []
        }));
    }
    assert.throws(
        () => loadStylePack('depth-0', { stylesDir }),
        /Style inheritance exceeds 8 levels/
    );
});

test('an untouched bundled preset upgrades while a customized copy is preserved', t => {
    const root = temporaryRoot(t);
    const bundledStylesDir = path.join(root, 'bundled');
    const stylesDir = path.join(root, 'user');
    const source = path.join(bundledStylesDir, 'managed');
    const target = path.join(stylesDir, 'managed');
    fs.mkdirSync(source, { recursive: true });
    fs.mkdirSync(target, { recursive: true });
    const oldStyle = 'original release';
    const checksum = crypto.createHash('sha256').update(oldStyle).digest('hex');
    const oldManifest = JSON.stringify({ id: 'managed', name: 'Managed', version: '1.0.0', promptFiles: ['STYLE.md'] });
    fs.writeFileSync(path.join(source, 'style.json'), JSON.stringify({ id: 'managed', name: 'Managed', version: '2.0.0', promptFiles: ['STYLE.md'] }));
    fs.writeFileSync(path.join(source, 'STYLE.md'), 'new release');
    fs.writeFileSync(path.join(source, '.bundled-update.json'), JSON.stringify({
        upgrades: [{
            fromVersion: '1.0.0',
            checksums: {
                'style.json': crypto.createHash('sha256').update(oldManifest).digest('hex'),
                'STYLE.md': checksum
            },
            copyFiles: ['style.json', 'STYLE.md']
        }]
    }));
    fs.writeFileSync(path.join(target, 'style.json'), oldManifest);
    fs.writeFileSync(path.join(target, 'STYLE.md'), oldStyle);
    ensureStylesDirectory({ stylesDir, bundledStylesDir });
    assert.equal(fs.readFileSync(path.join(target, 'STYLE.md'), 'utf8'), 'new release');

    fs.writeFileSync(path.join(target, 'style.json'), oldManifest);
    fs.writeFileSync(path.join(target, 'STYLE.md'), 'my custom edit');
    ensureStylesDirectory({ stylesDir, bundledStylesDir });
    assert.equal(fs.readFileSync(path.join(target, 'STYLE.md'), 'utf8'), 'my custom edit');
});

test('a failed managed upgrade preserves the complete target pack', t => {
    const root = temporaryRoot(t);
    const bundledStylesDir = path.join(root, 'bundled');
    const stylesDir = path.join(root, 'user');
    const source = path.join(bundledStylesDir, 'managed');
    const target = path.join(stylesDir, 'managed');
    fs.mkdirSync(source, { recursive: true });
    fs.mkdirSync(target, { recursive: true });
    const oldManifest = JSON.stringify({ id: 'managed', name: 'Managed', version: '1.0.0', promptFiles: ['STYLE.md'] });
    const oldStyle = 'original release';
    fs.writeFileSync(path.join(target, 'style.json'), oldManifest);
    fs.writeFileSync(path.join(target, 'STYLE.md'), oldStyle);
    fs.writeFileSync(path.join(source, 'style.json'), JSON.stringify({ id: 'managed', name: 'Managed', version: '2.0.0', promptFiles: ['STYLE.md'] }));
    fs.writeFileSync(path.join(source, 'STYLE.md'), 'new release');
    fs.writeFileSync(path.join(source, '.bundled-update.json'), JSON.stringify({
        upgrades: [{
            fromVersion: '1.0.0',
            checksums: {
                'style.json': crypto.createHash('sha256').update(oldManifest).digest('hex'),
                'STYLE.md': crypto.createHash('sha256').update(oldStyle).digest('hex')
            },
            copyFiles: ['STYLE.md', 'missing.md', 'style.json']
        }]
    }));

    ensureStylesDirectory({ stylesDir, bundledStylesDir });
    assert.equal(fs.readFileSync(path.join(target, 'style.json'), 'utf8'), oldManifest);
    assert.equal(fs.readFileSync(path.join(target, 'STYLE.md'), 'utf8'), oldStyle);
    assert.deepEqual(
        fs.readdirSync(stylesDir).filter(name => name.startsWith('.managed.')),
        []
    );
});

test('managed upgrades reject a target pack root that is a junction or symlink', t => {
    const root = temporaryRoot(t);
    const bundledStylesDir = path.join(root, 'bundled');
    const stylesDir = path.join(root, 'user');
    const source = path.join(bundledStylesDir, 'managed');
    const outside = path.join(root, 'outside-managed');
    const target = path.join(stylesDir, 'managed');
    fs.mkdirSync(source, { recursive: true });
    fs.mkdirSync(outside, { recursive: true });
    fs.mkdirSync(stylesDir, { recursive: true });
    const oldManifest = JSON.stringify({ id: 'managed', name: 'Managed', version: '1.0.0', promptFiles: ['STYLE.md'] });
    const oldStyle = 'outside original';
    fs.writeFileSync(path.join(outside, 'style.json'), oldManifest);
    fs.writeFileSync(path.join(outside, 'STYLE.md'), oldStyle);
    fs.writeFileSync(path.join(source, 'style.json'), JSON.stringify({ id: 'managed', name: 'Managed', version: '2.0.0', promptFiles: ['STYLE.md'] }));
    fs.writeFileSync(path.join(source, 'STYLE.md'), 'new release');
    fs.writeFileSync(path.join(source, '.bundled-update.json'), JSON.stringify({
        upgrades: [{
            fromVersion: '1.0.0',
            checksums: {
                'style.json': crypto.createHash('sha256').update(oldManifest).digest('hex'),
                'STYLE.md': crypto.createHash('sha256').update(oldStyle).digest('hex')
            },
            copyFiles: ['style.json', 'STYLE.md']
        }]
    }));
    try {
        fs.symlinkSync(outside, target, process.platform === 'win32' ? 'junction' : 'dir');
    } catch (error) {
        if (error.code === 'EPERM') {
            t.skip('Creating a directory link is not permitted on this system');
            return;
        }
        throw error;
    }

    ensureStylesDirectory({ stylesDir, bundledStylesDir });
    assert.equal(fs.readFileSync(path.join(outside, 'style.json'), 'utf8'), oldManifest);
    assert.equal(fs.readFileSync(path.join(outside, 'STYLE.md'), 'utf8'), oldStyle);
    assert.equal(fs.lstatSync(target).isSymbolicLink(), true);
});

test('only declared pack assets are embedded into generated HTML', t => {
    const stylesDir = temporaryRoot(t);
    writePack(stylesDir);
    const html = '<img src="style-asset://test-style/assets/mark.svg"><img src="style-asset://test-style/assets/missing.svg">';
    const result = materializeHtmlAssets(html, 'test-style', { stylesDir });
    assert.match(result, /data:image\/svg\+xml;base64,/);
    assert.match(result, /style-asset:\/\/test-style\/assets\/missing\.svg/);
});

test('Codex and Claude provider inputs attach reference images in their native formats', t => {
    const root = temporaryRoot(t);
    const imagePath = path.join(root, 'reference.png');
    fs.writeFileSync(imagePath, Buffer.from('reference-bytes'));
    assert.deepEqual(buildCodexInput({ text: 'Prompt', images: [imagePath] }), [
        { type: 'text', text: 'Prompt' },
        { type: 'localImage', path: imagePath }
    ]);
    const content = buildClaudeContent({ text: 'Prompt', images: [imagePath] });
    assert.equal(content[0].text, 'Prompt');
    assert.equal(content[1].type, 'image');
    assert.equal(content[1].source.media_type, 'image/png');
    assert.equal(Buffer.from(content[1].source.data, 'base64').toString(), 'reference-bytes');
});

test('bundled Contour family exposes six presets over one hidden core', () => {
    const listed = listStylePacks({ stylesDir: BUNDLED_STYLES_DIR, seed: false });
    assert.deepEqual(listed.warnings, []);
    assert.deepEqual(listed.styles.map(style => style.id), [
        'contour-compare',
        'contour-flow',
        'subtitle-systems',
        'contour-punch',
        'contour-card',
        'contour-visual'
    ]);
    assert.ok(listed.styles.every(style => style.version === '2.0.0'));
    assert.ok(listed.styles.every(style => style.extends === 'contour-core'));
    assert.ok(!listed.styles.some(style => style.id === 'contour-core'));

    const pack = loadStylePack('subtitle-systems', { stylesDir: BUNDLED_STYLES_DIR });
    const source = pack.promptFiles.map(file => file.content).join('\n');
    assert.equal(pack.name, 'Contour — Overlay');
    assert.equal(pack.version, '2.0.0');
    assert.equal(pack.extends, 'contour-core');
    assert.deepEqual(pack.promptFiles.slice(0, 3).map(file => file.path), [
        'SYSTEM.md', 'TOKENS.css', 'COMPONENTS.md'
    ]);
    assert.equal(pack.promptFiles.at(-1).path, 'VARIANT.md');
    assert.equal(pack.referenceImages.length, 2);
    assert.match(source, /Minimalism wins/);
    assert.match(source, /ебать.*ebat/);
    assert.match(source, /Onest Variable/);
    assert.match(source, /4\.5:1 contrast/);
    assert.match(source, /moving black-and-white contour/);
    assert.match(source, /Arrowhead is compact: 16–18 px/);
    assert.match(source, /Never generate fake timestamps/);
    assert.match(source, /fully transparent/);
});
