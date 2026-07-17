const test = require('node:test');
const assert = require('node:assert/strict');
const { mergeConfig } = require('../ipc/config');
const codex = require('../ipc/providers/codex');
const claude = require('../ipc/claude');
const { parseCliVersion, compareCliVersions } = require('../ipc/paths');

test('legacy Claude model settings migrate without changing the Codex defaults', () => {
    const config = mergeConfig({ model: 'opus', effort: 'high', fps: 30 });
    assert.equal(config.provider, 'codex');
    assert.deepEqual(config.providers.claude, { model: 'opus', effort: 'high' });
    assert.deepEqual(config.providers.codex, {
        model: 'gpt-5.6-sol',
        effort: 'medium',
        sandbox: 'read-only'
    });
    assert.equal(config.fps, 30);
});

test('Codex CLI resolver compares semantic versions instead of install-path order', () => {
    assert.deepEqual(parseCliVersion('codex-cli 0.145.0-alpha.18'), [0, 145, 0]);
    assert.ok(compareCliVersions([0, 145, 0], [0, 142, 5]) > 0);
    assert.equal(compareCliVersions([0, 145, 0], [0, 145, 0]), 0);
});

test('Codex catalog always exposes the GPT-5.6 family and merges CLI models', () => {
    const models = codex.mergeCodexCatalog([
        {
            id: 'gpt-5.5',
            displayName: 'GPT-5.5',
            description: 'Previous generation',
            hidden: false,
            supportedReasoningEfforts: [
                { reasoningEffort: 'low', description: 'Fast' },
                { reasoningEffort: 'medium', description: 'Balanced' }
            ]
        }
    ]);
    assert.deepEqual(models.slice(0, 3).map(model => model.id), [
        'gpt-5.6-sol',
        'gpt-5.6-terra',
        'gpt-5.6-luna'
    ]);
    assert.ok(models.find(model => model.id === 'gpt-5.5'));
    assert.ok(models[0].efforts.find(effort => effort.value === 'ultra'));
});

test('hidden Codex catalog entries are not shown', () => {
    const models = codex.mergeCodexCatalog([
        { id: 'internal-model', displayName: 'Internal', hidden: true }
    ]);
    assert.equal(models.some(model => model.id === 'internal-model'), false);
});

test('Codex thread isolation disables configured MCP servers without copying their settings', () => {
    const isolation = codex.makeIsolationConfig({
        mcp_servers: {
            linear: { url: 'https://example.invalid', bearer_token_env_var: 'SECRET' },
            figma: { command: 'figma-mcp', env: { TOKEN: 'do-not-copy' } }
        }
    });
    assert.deepEqual(isolation, {
        mcp_servers: {
            linear: { enabled: false },
            figma: { enabled: false }
        }
    });
});

test('Claude provider exposes the original models and effort choices', () => {
    const catalog = claude.listModels();
    assert.equal(catalog.provider, 'claude');
    assert.deepEqual(catalog.models.map(model => model.id), ['opus', 'sonnet', 'haiku']);
    assert.ok(catalog.models[0].efforts.find(effort => effort.value === 'auto'));
});

test('local Codex authentication and model discovery are usable', { timeout: 45000 }, async t => {
    t.after(() => codex.cleanup());
    assert.equal(codex.checkAuth().status, 'ready');
    const catalog = await codex.listModels();
    assert.equal(catalog.provider, 'codex');
    assert.ok(catalog.models.find(model => model.id === 'gpt-5.6-sol'));
});
