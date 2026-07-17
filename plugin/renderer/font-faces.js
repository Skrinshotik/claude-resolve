const path = require('path');

const RENDERER_DIR = __dirname;
const FONTS_DIR = path.join(RENDERER_DIR, 'fonts');
const ONEST_FILES_DIR = path.join(
    RENDERER_DIR,
    'node_modules',
    '@fontsource-variable',
    'onest',
    'files'
);

// Shared by the sandboxed in-app preview and the deterministic .mov renderer.
// Fontsource splits Onest by Unicode range; all four faces are required for
// Russian copy that also contains code, acronyms or Latin transliteration.
const FONT_FACES = [
    {
        family: 'Onest Variable',
        file: path.join(ONEST_FILES_DIR, 'onest-cyrillic-ext-wght-normal.woff2'),
        mime: 'font/woff2', format: 'woff2-variations', style: 'normal', weightRange: '100 900',
        unicodeRange: 'U+0460-052F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F'
    },
    {
        family: 'Onest Variable',
        file: path.join(ONEST_FILES_DIR, 'onest-cyrillic-wght-normal.woff2'),
        mime: 'font/woff2', format: 'woff2-variations', style: 'normal', weightRange: '100 900',
        unicodeRange: 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116'
    },
    {
        family: 'Onest Variable',
        file: path.join(ONEST_FILES_DIR, 'onest-latin-ext-wght-normal.woff2'),
        mime: 'font/woff2', format: 'woff2-variations', style: 'normal', weightRange: '100 900',
        unicodeRange: 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'
    },
    {
        family: 'Onest Variable',
        file: path.join(ONEST_FILES_DIR, 'onest-latin-wght-normal.woff2'),
        mime: 'font/woff2', format: 'woff2-variations', style: 'normal', weightRange: '100 900',
        unicodeRange: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'
    },
    {
        family: 'Bricolage Grotesque',
        file: path.join(FONTS_DIR, 'BricolageGrotesque-VF.ttf'),
        mime: 'font/ttf', format: 'truetype', style: 'normal', weightRange: '200 800'
    },
    {
        family: 'Fraunces',
        file: path.join(FONTS_DIR, 'Fraunces-VF.woff2'),
        mime: 'font/woff2', format: 'woff2', style: 'normal', weightRange: '100 900'
    },
    {
        family: 'JetBrains Mono',
        file: path.join(FONTS_DIR, 'JetBrainsMono-VF.woff2'),
        mime: 'font/woff2', format: 'woff2', style: 'normal', weightRange: '100 800'
    }
];

function buildFontFaceRule(face, sourceUrl) {
    return `@font-face {`
        + ` font-family: "${face.family}";`
        + ` src: url("${sourceUrl}") format("${face.format}");`
        + ` font-style: ${face.style};`
        + ` font-weight: ${face.weightRange};`
        + ` font-display: block;`
        + (face.unicodeRange ? ` unicode-range: ${face.unicodeRange};` : '')
        + ` }`;
}

module.exports = { FONT_FACES, buildFontFaceRule };
