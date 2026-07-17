/* Timing reference for generated frame-mode or realtime animations. */
const SubtitleSystemsMotion = Object.freeze({
  enterSeconds: 0.45,
  detailStaggerSeconds: 0.09,
  minimumReadableHoldSeconds: 1.5,
  finalStillnessSeconds: 0.45,
  stableReadingRatio: 0.7,
  easeOut: [0.23, 1, 0.32, 1],
  easeInOut: [0.77, 0, 0.175, 1],
  clamp01(value) { return Math.max(0, Math.min(1, value)); },
  smoothstep(value) {
    const t = this.clamp01(value);
    return t * t * (3 - 2 * t);
  },
  stateCount(durationSeconds) {
    if (durationSeconds < 4) return 1;
    return Math.max(1, Math.min(3, Math.floor(durationSeconds / 2.4)));
  }
});

// Avoid opacity oscillation, random jitter and flash frames. Animate transform
// and opacity during entrances/exits, then leave the information fully stable.
