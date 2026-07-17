# Contour — Flow

Use this variant for request/response paths, backend/database explanations, queues, branches, feedback loops and other relationships.

## Simplify before drawing

Translate the spoken explanation into the smallest truthful graph: three nodes by default, normally 2–5 nodes and 1–6 connections. Each node gets a 1–3 word label taken from the user or transcript. Omit implementation detail that is not needed to understand the point. Never invent services, protocols or API names.

Choose the clearest topology: left-to-right for sequences, top-to-bottom for stages, two separated lanes for request/response, and a single branch only when the speech contains a real decision. Avoid symmetric three-card grids unless the logic is genuinely three equal peers.

## Visual grammar

- Nodes are compact near-black rounded islands, typically 230–320 by 92–128 px at 1080p.
- Connectors are the core two-pass paths: 14–16 px dark underlay and 7–8 px visible shaft.
- Arrowheads are only 16–18 px long and 13–16 px wide with `markerUnits="userSpaceOnUse"`, plus their own larger dark under-marker; they never dwarf a label or node.
- Use coral for the currently explained path and mint for a returned/confirmed path. Position, direction and labels must still carry meaning without color.
- For a busy diagram, group the graph inside one rounded panel around 1500 by 520–650 px at 1080p. For 2–3 nodes, keep the page transparent and use local surfaces. Route branches below the main lane and avoid crossings.

## Motion and readability

Reveal nodes in reading order, then trace each connector after both endpoints exist. A request and response may build sequentially, but the complete diagram must hold together for at least 2.2 seconds. No dashing loop, particle stream, giant double-headed arrow or half-second slide replacement.
