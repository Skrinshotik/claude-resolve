# Contour motion grammar

Motion explains hierarchy and gives polish. It never tries to rescue a weak composition.

## Timing

- Default duration: 4.8–6.2 seconds unless timeline context overrides it.
- Entrance phase: 0.45–0.75 seconds.
- Semantic build: 0.6–1.5 seconds after entrance.
- Stable readable hold: at least 50% of the clip and never less than 2.2 seconds when duration permits.
- Optional exit: 0.25–0.4 seconds, only if it does not steal reading time.

## Easing

- Enter with `cubic-bezier(.16,1,.3,1)` — fast acquisition, soft landing.
- Reposition/resize with `cubic-bezier(.4,0,.2,1)`.
- Do not use linear motion for semantic elements.
- Overshoot is allowed only on a tiny accent and must stay below 3% scale or 10 px displacement.

## Choreography

1. At 0–280 ms establish the legibility surface with opacity plus about 14 px movement. Avoid a noticeable scale-pop.
2. At 180–620 ms reveal the headline as a whole or by meaningful phrase using a clip mask; do not animate every character separately.
3. At 520–1050 ms reveal supporting labels/nodes in reading order with 80–100 ms staggering.
4. At 850–1350 ms trace connectors after both endpoint nodes are legible. Keep the arrowhead hidden until roughly 75% of the trace.
5. Run one accent event lasting no more than 300 ms: a light sweep, progress notch, data bar settle or single signal pulse.
6. Stop all semantic motion by about 1.4 seconds and hold the complete idea without ongoing movement. Exit is absent by default.

Text should be readable only once it is close to its final position. Avoid long fly-ins, typewriter effects for ordinary sentences, glitch, flicker, endless scanning lines, breathing scale loops and perpetual pulses. The moving contour footage already supplies ambient motion.

For a clip shorter than three seconds, reduce the number of elements and keep a meaningful hold. Do not compress the full choreography until every transition becomes too fast to understand.

## Diagram motion

Nodes enter with opacity and 10–18 px translation; avoid scale unless it stays within 98–100%. Connector shafts trace in 350–550 ms. Arrowheads appear only near the end of the trace, or travel with the revealed path. A response path may use a single mint/coral highlight that travels once, then all paths settle at full continuity.

## Deterministic implementation

Drive every property from `t = frame / fps`. Clamp and ease numeric progress values. Do not depend on CSS animation clocks, `setTimeout`, random values or perpetual requestAnimationFrame loops inside `renderFrame` mode. `renderFrame` must show a valid settled frame at all times after the build phase.

Prefer transform, opacity and clip-path for reveals. Avoid animating layout properties such as width, height, margin or padding on complex groups. The deterministic frame renderer remains the source of truth; CSS transitions may support interactive preview polish but must not replace frame-based state.
