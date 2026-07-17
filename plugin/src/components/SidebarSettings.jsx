import React, { useState, useEffect } from 'react';

const PROVIDERS = [
    { value: 'codex', label: 'Codex' },
    { value: 'claude', label: 'Claude Code' }
];

export default function SidebarSettings({ config, capabilities, onConfigChange }) {
    const [update, setUpdate] = useState(null);
    const [checking, setChecking] = useState(false);

    useEffect(() => { runCheck(false); }, []);

    async function runCheck(force) {
        if (!window.updatesAPI) {
            setUpdate({ error: 'unavailable' });
            return;
        }
        setChecking(true);
        const minDelay = new Promise(resolve => setTimeout(resolve, 400));
        try {
            const [result] = await Promise.all([
                window.updatesAPI.check(force ? { force: true } : undefined),
                minDelay
            ]);
            setUpdate(result);
        } catch {
            setUpdate({ error: 'offline' });
        }
        setChecking(false);
    }

    function renderUpdateLink() {
        if (checking) return <button className="meta-link" disabled>Checking…</button>;
        if (update?.error) {
            return <button className="meta-link error" onClick={() => runCheck(true)}>Retry</button>;
        }
        if (update?.hasUpdate) {
            return (
                <button className="meta-link" onClick={() => window.windowAPI.openExternal(update.downloadUrl)}>
                    Update v{String(update.latest).replace(/^v/, '')}
                </button>
            );
        }
        if (update) {
            return <button className="meta-link" onClick={() => runCheck(true)} title="Check again">Up to date</button>;
        }
        return <button className="meta-link" onClick={() => runCheck(true)}>Check for updates</button>;
    }

    const versionText = update?.current ? `v${update.current}` : 'Claude Resolve';
    const providerConfig = config.providers?.[config.provider] || {};
    const models = capabilities?.provider === config.provider ? capabilities.models || [] : [];
    const selectedModel = models.find(model => model.id === providerConfig.model) || models[0];
    const efforts = selectedModel?.efforts || [];

    function updateProviderConfig(partial) {
        onConfigChange({
            providers: {
                [config.provider]: {
                    ...providerConfig,
                    ...partial
                }
            }
        });
    }

    return (
        <div className="settings">
            <div className="sb-title"><span>Settings</span></div>

            <div className="set-row">
                <label>Provider</label>
                <select
                    className="select"
                    value={config.provider}
                    onChange={event => onConfigChange({ provider: event.target.value })}
                >
                    {PROVIDERS.map(provider => (
                        <option key={provider.value} value={provider.value}>{provider.label}</option>
                    ))}
                </select>
            </div>

            <div className="set-row">
                <label>Model</label>
                <select
                    className="select"
                    value={providerConfig.model || selectedModel?.id || ''}
                    disabled={!models.length}
                    onChange={event => {
                        const model = models.find(item => item.id === event.target.value);
                        const effortValues = model?.efforts?.map(item => item.value) || [];
                        updateProviderConfig({
                            model: event.target.value,
                            effort: effortValues.includes(providerConfig.effort)
                                ? providerConfig.effort
                                : (model?.efforts?.find(item => item.value === 'medium')?.value || model?.efforts?.[0]?.value || 'auto')
                        });
                    }}
                >
                    {models.map(model => (
                        <option key={model.id} value={model.id}>
                            {model.label}{model.description ? ` · ${model.description}` : ''}
                        </option>
                    ))}
                </select>
            </div>

            <div className="set-row">
                <label>Effort</label>
                <select
                    className="select"
                    value={efforts.some(effort => effort.value === providerConfig.effort)
                        ? providerConfig.effort
                        : (efforts[0]?.value || 'auto')}
                    disabled={!efforts.length}
                    onChange={event => updateProviderConfig({ effort: event.target.value })}
                >
                    {efforts.map(effort => (
                        <option key={effort.value} value={effort.value}>{effort.label}</option>
                    ))}
                </select>
            </div>

            <div className="set-row">
                <label>FPS</label>
                <select
                    className="select"
                    value={config.fps}
                    onChange={event => onConfigChange({ fps: Number(event.target.value) })}
                >
                    <option value={24}>24</option>
                    <option value={25}>25</option>
                    <option value={30}>30</option>
                    <option value={60}>60</option>
                </select>
            </div>

            <div className="set-row">
                <label>Resolution</label>
                <select
                    className="select"
                    value={`${config.width}x${config.height}`}
                    onChange={event => {
                        const [width, height] = event.target.value.split('x').map(Number);
                        onConfigChange({ width, height });
                    }}
                >
                    <option value="1920x1080">1920 × 1080</option>
                    <option value="3840x2160">3840 × 2160</option>
                    <option value="1080x1920">1080 × 1920 (vertical)</option>
                </select>
            </div>

            <div className="meta-line">
                <span>{versionText}</span>
                {renderUpdateLink()}
            </div>
        </div>
    );
}
