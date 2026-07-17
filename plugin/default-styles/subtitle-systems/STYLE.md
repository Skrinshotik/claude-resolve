# Subtitle Systems

Use this as a consistent brand system, not as a rigid template. Every graphic should clearly belong to the same family while adapting its information structure to the user's prompt and subtitle timing.

## Visual identity

- Modern technical-broadcast / programmer-instrument aesthetic.
- Near-black green panel surfaces (`#07100e`), warm cream type (`#f2f0e8`), coral signal color (`#ff5e4e`), mint data color (`#9ff5c8`), and a restrained yellow accent (`#f2d86b`).
- Fine 1–2 px rules, cropped corners, registration marks, compact status labels, segmented timelines and waveform/data bars.
- Use `Bricolage Grotesque` at 750–900 weight for large statements. Use `JetBrains Mono` at 500–700 for labels, timestamps and data. Do not substitute generic system fonts.
- Prefer asymmetric edge-anchored compositions. A tall panel occupying roughly 28–38% of the frame is a strong recurring motif, but may move left/right or widen when content demands it.
- Keep the rest of the canvas transparent unless the user explicitly asks for a full background. The panel may be opaque or 92–97% opaque.
- Headlines are short, bold and often two-tone: cream for context, coral for the key claim. Metadata stays small but readable at the target resolution.

## Motion identity

- No flicker, strobe, blinking opacity, glitch noise, rapid random cuts or decorative trembling.
- Prefer a clean 350–550 ms panel reveal, staggered 70–110 ms detail entrances, one smooth progress sweep, purposeful bar growth and a calm exit.
- A distinct information state must remain readable for at least 1.5 seconds whenever the selected duration permits. If the total duration is under 4 seconds, use one strong composition instead of multiple slides.
- Reserve about 65–75% of the duration for stable reading. Transitions should connect meaningful states, never create half-second disposable slides.
- End with at least 450 ms of stillness. Do not erase the message immediately after it becomes legible.
- Use subtitle cue boundaries as semantic beats. Combine very short adjacent cues rather than making a new slide for every cue.

## Composition rules

- Respect a 5% title-safe margin and avoid placing critical text against the extreme edge.
- Establish hierarchy in this order: key claim, supporting fact, timeline/progress, metadata.
- Decorative data must reinforce the subject. A waveform is appropriate for voice/subtitle content; use other meaningful metrics for other topics.
- Prefer one dominant panel and a few restrained satellite marks over generic card grids.
- Use `style-asset://subtitle-systems/...` only when an exact asset URL appears in the pack's asset list.

## Quality bar

The result should read like a designed broadcast package: precise spacing, consistent stroke weights, disciplined palette, purposeful animation and enough time for a viewer to understand each idea. The current user prompt may override any individual rule, but unspecified choices should remain faithful to this system.
