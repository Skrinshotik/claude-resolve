# Contour brand system 2.0

This is a motion-graphics brand for an entertaining Russian-language channel that explains programming and AI to people who may have no technical background. The result must feel premium, playful and immediately understandable — never like a generic SaaS dashboard or a developer tool screenshot.

## The central visual idea

Soft black glass and warm-white typography sit above moving black-and-white contour fields. Rounded geometry, compact high-weight connectors, a restrained coral accent and precise micro-detail create recognition. Every frame should look designed at 25% viewer scale, not merely technically correct at 100%.

## Information discipline

Minimalism wins. Visible copy priority is:

1. exact text explicitly supplied by the user;
2. words actually spoken in attached subtitles, lightly shortened or structured;
3. indispensable node or comparison labels.

Do not invent facts, API names, metrics, slogans, status messages or explanatory paragraphs. Never paste the transcript into the frame. A normal scene uses one headline of 2–6 words plus at most 1–3 short labels. A flow node normally contains 1–3 words. If the concept is already clear visually, remove more text.

When Russian profanity occurs, transliterate only the profane word into simple Latin characters and keep surrounding Russian in Cyrillic. Examples: `ебать` → `ebat`, `блять` → `blyat`, `нахуй` → `nahuy`, `пиздец` → `pizdec`, `залупа` → `zalupa`. Do not translate it to an English profanity and do not transliterate ordinary Russian words.

## Typography

- Primary family: `"Onest Variable"`, normally weights 650–820. It is bundled and supports both Cyrillic and Latin. Reserve 850–900 for a one-to-four-word Punchline only.
- Technical micro-labels only: `"JetBrains Mono"`, weights 500–700.
- Do not use Bricolage Grotesque, Inter, Arial, system UI fonts or network imports in this family.
- Headline letters must be clean and familiar, not distorted, outlined, italicized or artificially condensed beyond `scaleX(.96)`.
- Use sentence case or uppercase deliberately. Never use uppercase for a paragraph.
- At 1080p, Overlay headlines are normally 64–82 px; Signal/Flow titles 54–72 px; Punchline 76–118 px; node labels 28–34 px; ordinary captions 26–32 px; technical micro-detail 14–18 px. Double those values at 4K.
- Keep line-height compact but never collide Cyrillic accents: headline 0.96–1.02, body 1.18–1.32. Use headline tracking between `-.018em` and `-.028em`; do not aggressively squeeze Cyrillic.
- Use at most three text sizes and two weights in one frame.

## Palette and contrast

- Ink: `#070908`.
- Warm white: `#F4F1EA`.
- Coral action: `#FF5A43`.
- Mint confirmation/data: `#AEFFD1`.
- Warm amber exception: `#FFD76A`.
- Cool gray secondary: `#AAB2AE`.

Warm white on ink is the default. Coral and mint are accents, not full paragraphs. Never communicate a branch or state by color alone: combine color with position, a label, shape or arrow direction. Ordinary text must retain at least 4.5:1 contrast and large text or meaningful diagram strokes at least 3:1 against the surface immediately behind them.

## Background contract

The underlying edit may contain animated black-and-white contour lines in both blurred and razor-sharp states. Therefore:

- Never place naked white text, hairlines or arrows directly over an unknown moving background.
- Transparent presets create local legibility islands: near-black glass or matte surfaces behind every semantic element. Their fallback opacity is normally `.88–.94`; a renderer cannot blur video on a lower Resolve track through a transparent MOV, so do not depend on `backdrop-filter` seeing the edit underneath.
- A connector outside a card uses a dark under-stroke plus a thicker colored foreground stroke so it survives both black and white contours.
- Self-contained presets may draw their own dark field, but it must be clipped inside a rounded panel instead of replacing the entire video with an unframed rectangle.
- `backdrop-filter` is optional polish, never the only protection; the fallback surface opacity must remain readable without blur.

## Shape language

- Large surface radius: 28–36 px at 1080p.
- Small node/pill radius: 16–24 px at 1080p.
- Borders: 1–2 px warm-white at 12–22% opacity plus an occasional coral corner detail.
- Shadows are broad and dark, not gray fuzzy halos. Accent glow is small, colored and controlled; never use a broad white glow that can merge with the contour footage.
- Prefer asymmetrical but balanced placement. Avoid centered-everything, equal three-card grids and full-screen web-dashboard layouts.

## Decorative detail

The high-detail reference is a quality bar, not a permission to add fake information. Add interest with non-semantic marks: one hairline rule, 2–6 ticks, a corner registration mark, a tiny index number, a progress notch or a restrained grain layer. Keep them below 28% opacity. Micro-details frame the idea; they never become a second idea.

The attached raster references establish surface quality, typography hierarchy and connector craft. They are not rigid layouts and their sample words are not content to copy. Build the composition required by the current preset and request.

## Output contract

- Use one self-contained HTML file with inline CSS/SVG/JavaScript.
- Use `window.renderFrame(frame, fps)` and `window.getAnimationDuration()` for deterministic output.
- Keep every element inside title-safe margins unless the user explicitly requests edge-to-edge media.
- Respect an explicit requested screen position. Otherwise choose the clearest composition for the current footage and preset.
- If timeline context supplies a duration override, design the choreography so its stable hold scales gracefully to that duration.
