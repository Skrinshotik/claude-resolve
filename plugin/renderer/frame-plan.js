// Match the timeline-context ceiling. Long clips are intentional for narrated
// explanations, while this still protects against accidentally rendering a
// whole timeline as a frame-by-frame PNG sequence.
const MAX_DURATION_SEC = 120;

function resolveFramePlan({ fps, pageDuration, durationFrames }) {
    const frameRate = Number(fps);
    if (!Number.isFinite(frameRate) || frameRate <= 0) {
        throw new Error(`Invalid frame rate: ${fps}`);
    }

    if (durationFrames != null) {
        const frames = Number(durationFrames);
        if (!Number.isInteger(frames) || frames <= 0) {
            throw new Error(`Invalid duration frame count: ${durationFrames}`);
        }
        const duration = frames / frameRate;
        if (duration > MAX_DURATION_SEC + 1e-6) {
            throw new Error(`Requested duration exceeds ${MAX_DURATION_SEC}s`);
        }
        return { duration, totalFrames: frames, clamped: false, overridden: true };
    }

    let duration = Number(pageDuration);
    if (!Number.isFinite(duration) || duration <= 0) {
        throw new Error(`getAnimationDuration returned invalid value: ${JSON.stringify(pageDuration)}`);
    }
    const clamped = duration > MAX_DURATION_SEC;
    if (clamped) duration = MAX_DURATION_SEC;
    const totalFrames = Math.floor(duration * frameRate);
    if (totalFrames <= 0) {
        throw new Error(`Computed 0 frames (duration=${duration}, fps=${frameRate})`);
    }
    return { duration, totalFrames, clamped, overridden: false };
}

module.exports = { MAX_DURATION_SEC, resolveFramePlan };
