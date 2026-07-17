const test = require('node:test');
const assert = require('node:assert/strict');
const {
    createStyleSessionState,
    sendWithStyleSession
} = require('../ipc/agent');

function fakeStyle() {
    return {
        id: 'contour-flow',
        name: 'Contour — Flow',
        version: '2.0.0',
        description: 'Flow diagrams',
        revision: 'revision-1',
        promptFiles: [{ path: 'VARIANT.md', content: 'Use compact arrows.', sourceStyleId: 'contour-flow' }],
        referenceImages: [{ path: 'references/look.png', absolutePath: 'C:/references/look.png', sourceStyleId: 'contour-flow' }],
        assets: [],
        warnings: []
    };
}

test('style state commits only after a provider accepts the turn', async () => {
    const state = createStyleSessionState({ loadStylePack: fakeStyle });
    const payload = { text: 'Show the request path', styleId: 'contour-flow' };
    const failedProvider = {
        async send(_event, buildPayload) {
            const prepared = buildPayload();
            assert.equal(prepared.styleMode, 'full');
            assert.equal(prepared.images.length, 1);
            return { success: false, error: 'turn rejected' };
        }
    };

    const failed = await sendWithStyleSession(failedProvider, null, payload, state);
    assert.equal(failed.success, false);
    assert.equal(state.activeStyleKey, null);
    assert.equal(state.prepare(payload).styleMode, 'full');

    const acceptedProvider = {
        async send(_event, buildPayload) {
            const prepared = buildPayload();
            assert.equal(prepared.styleMode, 'full');
            return { success: true };
        }
    };
    const accepted = await sendWithStyleSession(acceptedProvider, null, payload, state);
    assert.equal(accepted.success, true);
    assert.equal(state.activeStyleKey, 'contour-flow:revision-1');
    const continuation = state.prepare(payload);
    assert.equal(continuation.styleMode, 'continue');
    assert.deepEqual(continuation.images, []);
});

test('a provider session reset during send prevents a stale style commit', async () => {
    const state = createStyleSessionState({ loadStylePack: fakeStyle });
    const payload = { text: 'Show the request path', styleId: 'contour-flow' };
    const resettingProvider = {
        async send(_event, buildPayload) {
            const prepared = buildPayload();
            assert.equal(prepared.styleMode, 'full');
            state.reset();
            return { success: true };
        }
    };

    await sendWithStyleSession(resettingProvider, null, payload, state);
    assert.equal(state.activeStyleKey, null);
    assert.equal(state.prepare(payload).styleMode, 'full');
});
