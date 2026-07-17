# Brand style packs

A style pack is a local, versionable folder that gives every generated infographic the same visual identity. The plugin scans the styles directory at startup, watches it for changes, and also provides a manual refresh button.

## Directory layout

```text
styles/
└── my-brand/
    ├── style.json          required manifest
    ├── STYLE.md            art direction and quality rules
    ├── tokens.css          palette, typography and shape tokens
    ├── motion.js           reusable timing/easing guidance
    ├── examples.html       structural examples
    ├── reference.svg       source-readable visual specimen
    ├── references/         PNG/JPEG/WebP/GIF visual references
    ├── assets/             reusable images, SVG, audio, JSON or CSS
    └── fonts/              WOFF/WOFF2/TTF/OTF brand fonts
```

Only `style.json` is required. Keeping the parts separate is intentional: it makes a brand system easy to edit, diff and reuse, and avoids one monolithic prompt file.

## Manifest

```json
{
  "id": "my-brand",
  "name": "My Brand",
  "version": "1.0.0",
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

## What reaches the model

On the first prompt after selecting or editing a pack, both providers receive the same structured style context:

- manifest metadata;
- every listed prompt file, labelled with its relative path;
- an exact list of available output-asset URLs;
- up to five raster images from `references/` as native visual inputs.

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

The plugin validates those files and turns the exact URLs into embedded data URLs before preview and render. Unknown URLs remain unresolved instead of exposing the filesystem.

## Limits

- Manifest: 64 KiB.
- Each prompt file: 64 KiB; all prompt files together: 256 KiB.
- Visual references: first five supported images, 8 MiB each.
- Reusable assets and fonts: 20 MiB per pack in total.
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

The included `subtitle-systems` pack is a complete starting point. Duplicate its folder, change the `id` and name, then adjust each layer independently.
