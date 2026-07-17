# Brand style packs

A style pack is a local, versionable folder that gives every generated infographic the same visual identity. The plugin scans the styles directory at startup, watches it for changes, and also provides a manual refresh button.

## Directory layout

```text
styles/
├── my-brand-core/
│   ├── style.json          hidden shared manifest
│   ├── SYSTEM.md           shared art direction and quality rules
│   ├── tokens.css          palette, typography and shape tokens
│   ├── motion.js           reusable timing/easing guidance
│   ├── references/         PNG/JPEG/WebP/GIF visual references
│   ├── assets/             reusable images, SVG, audio, JSON or CSS
│   └── fonts/              WOFF/WOFF2/TTF/OTF brand fonts
└── my-brand-flow/
    ├── style.json          visible child manifest
    └── VARIANT.md          task-specific rules
```

Only `style.json` is required. Keeping the parts separate is intentional: it makes a brand system easy to edit, diff and reuse, and avoids one monolithic prompt file.

## Manifest

```json
{
  "id": "my-brand",
  "name": "My Brand",
  "version": "1.0.0",
  "extends": "my-brand-core",
  "hidden": false,
  "description": "A concise description shown to the model and UI.",
  "promptFiles": [
    "STYLE.md",
    "tokens.css",
    "motion.js",
    "examples.html",
    "reference.svg"
  ]
}
```

The folder name and `id` must match and use lowercase letters, digits and hyphens. Prompt paths must stay inside the pack. Symbolic links and path traversal are rejected.

- `extends` is optional and names one parent pack. The plugin resolves parents first, then the child, up to eight levels. Cycles and missing parents invalidate the child.
- `hidden: true` keeps a pack out of the dropdown while allowing visible children to inherit it. This is useful for one shared brand core with several scenario presets.
- A child's revision includes its complete parent chain, so editing shared tokens or references refreshes every affected visible preset.

## What reaches the model

On the first prompt after selecting or editing a pack, both providers receive the same structured style context:

- manifest metadata;
- every listed prompt file in parent-to-child order, labelled with its source pack and relative path;
- an exact list of inherited and local output-asset URLs;
- up to five inherited and local raster images from `references/` as native visual inputs.

Follow-up prompts receive only a small continuation marker, so the full pack and images are not duplicated. Switching styles explicitly replaces the earlier style. Selecting **No style** tells the active conversation to stop applying the previous pack.

Codex receives reference images as native `localImage` inputs. Claude receives standard base64 image content blocks through its stream-JSON input.

## Reusable assets and fonts

Generated HTML never receives arbitrary local paths. The model may use only URLs listed by the selected pack, for example:

```css
@font-face {
  font-family: "My Brand Sans";
  src: url("style-asset://my-brand/fonts/MyBrandSans.woff2") format("woff2");
}

.brand-mark {
  background-image: url("style-asset://my-brand/assets/mark.svg");
}
```

The plugin validates those files and turns the exact URLs into embedded data URLs before preview and render. Inherited assets keep the pack ID that owns the file, for example `style-asset://my-brand-core/assets/mark.svg`. Unknown URLs remain unresolved instead of exposing the filesystem.

## Limits

- Manifest: 64 KiB.
- Each prompt file: 64 KiB; the resolved parent-plus-child prompt is 256 KiB total.
- Visual references: first five supported images, 8 MiB each, across the resolved chain.
- Reusable assets and fonts: 20 MiB total across the resolved chain.
- Prompt text: `.md`, `.txt`, `.css`, `.html`, `.js`, `.json`, `.svg`.
- Visual references: `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`.
- Assets: those image types plus SVG, fonts, MP3/WAV, JSON and CSS.

These limits keep provider requests and embedded render files predictable. The dropdown reports skipped or invalid content as warnings.

## Designing a reliable brand system

Write rules at three levels:

1. Invariants: exact fonts, palette, stroke weights, corner language, safe margins, and forbidden effects.
2. Motion grammar: entrance duration, easing, minimum hold time, semantic beats, and exit behavior.
3. Flexible composition: describe recurring motifs without forcing every prompt into one fixed template.

Use `examples.html` to show relationships and implementation patterns, not one layout that must always be copied. Put actual screenshots or mood references in `references/`. Put anything that must appear pixel-for-pixel in `assets/`.

The bundled Contour family demonstrates inheritance in practice. The hidden `contour-core` owns typography, palette, moving-background legibility, protected connectors and motion grammar. Six visible children specialize it:

- `subtitle-systems` — **Contour — Overlay** (the legacy ID is retained for existing configs)
- `contour-card` — **Contour — Signal Card**
- `contour-flow` — **Contour — Flow**
- `contour-punch` — **Contour — Punchline**
- `contour-visual` — **Contour — Visual**
- `contour-compare` — **Contour — Compare**

To add another scenario, copy one visible child, change its folder, `id`, name and `VARIANT.md`, and keep `extends: "contour-core"`. To create an independent brand, copy the core under a new ID and point your visible children at that new parent.
