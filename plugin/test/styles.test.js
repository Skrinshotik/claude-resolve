const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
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
