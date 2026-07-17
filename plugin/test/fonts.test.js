const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { FONT_FACES, buildFontFaceRule } = require('../renderer/font-faces');
const { getBundle } = require('../ipc/preview');
const { buildSystemPrompt } = require('../ipc/claude');

test('Onest ships as matched Cyrillic and Latin variable subsets', () => {
    const onest = FONT_FACES.filter(face => face.family === 'Onest Variable');
    assert.equal(onest.length, 4);
    assert.equal(new Set(onest.map(face => face.unicodeRange)).size, 4);
    for (const face of onest) {
        assert.equal(face.style, 'normal');
        assert.equal(face.weightRange, '100 900');
        assert.equal(face.format, 'woff2-variations');
        assert.ok(fs.statSync(face.file).size > 0, `missing or empty font: ${face.file}`);
    }
    assert.ok(onest.some(face => face.unicodeRange.includes('U+0400-045F')));
    assert.ok(onest.some(face => face.unicodeRange.includes('U+0000-00FF')));
});

test('preview embeds every Onest subset and renderer rules keep the same metadata', () => {
    const bundle = getBundle();
    assert.equal((bundle.fonts.match(/font-family: "Onest Variable"/g) || []).length, 4);
    assert.equal((bundle.fonts.match(/data:font\/woff2;base64/g) || []).length >= 4, true);
    assert.doesNotMatch(bundle.fonts, /file:\/\//);

    const sample = FONT_FACES.find(face => face.family === 'Onest Variable');
    const rendererRule = buildFontFaceRule(sample, 'file:///font.woff2');
    assert.match(rendererRule, /font-weight: 100 900/);
    assert.match(rendererRule, /unicode-range: U\+0460-052F/);
    assert.match(rendererRule, /file:\/\/\/font\.woff2/);
});

test('provider prompt advertises the bundled Cyrillic brand face', () => {
    const prompt = buildSystemPrompt('Test', 'edit', 'Timeline', {
        width: 3840, height: 2160, fps: 60
    });
    assert.match(prompt, /"Onest Variable"/);
    assert.match(prompt, /bundled Cyrillic and Latin/);
});
