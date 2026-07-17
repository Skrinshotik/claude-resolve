# Contour component grammar

All dimensions below are 1920×1080 reference values. Multiply by two for 3840×2160.

## Legibility island

A semantic group over footage sits inside a near-black surface (`rgba(7,9,8,.88–.94)`) with 20–32 px backdrop blur when available, a 1–2 px translucent warm-white border, 24–36 px radius and a broad black shadow. Internal padding is 32–52 px. Do not put separate little cards behind every word; group related content into one confident silhouette. Treat blur as optional appearance only: alpha video cannot blur a lower Resolve track, so the matte itself must guarantee contrast.

## Headline lockup

Use Onest 800–900 with one meaningful accent treatment:

- one line warm white and one keyword coral;
- one coral side rule and warm-white text;
- a small mint status pill plus warm-white headline.

Do not outline the letters. Do not use five colors, faux 3D extrusion, huge glow or character-by-character rainbow animation.

## Nodes

- Default node width 230–330 px, height 92–132 px.
- Radius 20–26 px, padding 24–34 px.
- Label Onest 650–750 at 28–38 px.
- Use a compact leading icon/dot only if it clarifies role.
- Active node: coral 2 px edge or short coral rail, not a full neon box.
- Storage node may use a subtle stacked/back-card silhouette; decision node may use a softly rounded diamond, but legibility beats convention.

## Connectors and arrowheads

Previous giant arrowheads and thin shafts are forbidden.

- Draw an underlay path first: 14–16 px, near-black at 88–94% opacity.
- Draw the visible path on top: 7–8 px, warm white/mint/coral.
- Arrowhead is compact: 16–18 px long and 13–16 px wide at 1080p, around 2–2.3× the shaft width. Prefer an open rounded chevron to a large filled triangle.
- Give the arrowhead its own dark under-marker 4–6 px larger than the visible marker. A protected shaft with an unprotected head is not acceptable over contour footage.
- Use `markerUnits="userSpaceOnUse"` so scaling does not produce an enormous marker.
- Keep 22–28 px of clear space between the arrowhead and node border.
- Prefer short orthogonal routes with 20–32 px corner radius or one deliberate shallow curve.
- All settled connectors are continuous. For trace animation use `pathLength="1"`, `stroke-dasharray:1`, `stroke-dashoffset:1`, ending at zero.
- Bidirectional traffic uses two separated lanes or two sequential arrows; never a giant double-headed arrow. An ordinary frame uses no more than three arrows unless the explanation truly requires more.

## Image/media frame

Use a 26–38 px radius with `overflow:hidden`, a 1.5 px warm-white border at 18%, and a broad black shadow. Preserve image aspect ratio with `object-fit:cover`. A blurred echo may sit behind the sharp image, but darken it to avoid a bright halo. Never invent an image URL; use an attached/available asset or create a meaningful SVG illustration.

## Self-contained panel

A panel occupies roughly 58–82% of the canvas, leaving footage visible around it. Clip its own contour/grid texture inside a 36–48 px radius. One asymmetric corner cut or corner marker is allowed; do not recreate the sharp chamfered reference literally in every scene.

## Micro-detail kit

Choose at most three:

- a 1 px baseline;
- two corner registration marks;
- 4–8 small progress ticks;
- one two-digit index;
- a muted mono kicker that repeats an actual supplied concept;
- a subtle 1–2% grain/noise overlay.

Never generate fake timestamps, percentages, API names or telemetry. If no real value exists, use unlabeled ticks or geometry.

## Accent budget

Overlay, Punchline and Visual use at most one colored accent in addition to warm white. Flow and Compare may use coral plus mint when the distinction is meaningful. Signal Card may add amber only for a real third state. Never place coral or mint directly over a bright contour without a dark surface or moat.
