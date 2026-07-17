import React, { useState, useRef, useEffect } from 'react';
import TitleBar from './TitleBar';
import Chat from './Chat';
import ChatInput from './ChatInput';
import Sidebar from './Sidebar';
import WelcomeScreen from './WelcomeScreen';

function tryParseStandardHTML(text) {
    const htmlMatch = text.match(/```html\s*\n(?:(?:\/\/|<!--)\s*FILE:\s*(\S+\.html)(?:\s*-->)?\s*\n)?([\s\S]*?)```/);
    if (!htmlMatch) return null;
    const html = htmlMatch[2].trim();
    if (!html.includes('getAnimationDuration')) return null;
    const hasFrame = html.includes('renderFrame');
    const hasReact = html.includes('ReactDOM.createRoot');
    if (!hasFrame && !hasReact) return null;
    const mode = hasFrame ? 'frame' : 'realtime';
    const name = htmlMatch[1]?.replace('.html', '') || 'Overlay';
    return { type: 'html', name, html, mode };
}

export default function App() {
    const [authState, setAuthState] = useState('checking');
    const [welcomed, setWelcomed] = useState(true);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [config, setConfig] = useState({
        provider: 'codex',
        providers: {
            codex: { model: 'gpt-5.6-sol', effort: 'medium' },
            claude: { model: 'sonnet', effort: 'auto' }
        },
        styleId: 'subtitle-systems',
        fps: 25,
        width: 1920,
        height: 1080
    });
    const [capabilities, setCapabilities] = useState({ provider: 'codex', models: [] });
    const [messages, setMessages] = useState([]);
    const [isProcessing, setIsProcessing] = useState(false);
    const [activeTool, setActiveTool] = useState(null);
    const [tokenCount, setTokenCount] = useState(0);
    const [updateAvailable, setUpdateAvailable] = useState(false);
    const [timelineContext, setTimelineContext] = useState(null);
    const [timelineContextPending, setTimelineContextPending] = useState(false);
    const [timelineContextError, setTimelineContextError] = useState('');
    const [isAttachingContext, setIsAttachingContext] = useState(false);
    const [styles, setStyles] = useState([]);
    const [stylesDirectory, setStylesDirectory] = useState('');
    const [stylesError, setStylesError] = useState('');
    const [isRefreshingStyles, setIsRefreshingStyles] = useState(false);
    const nextId = useRef(0);
    const lastSentStyleRef = useRef(null);

    async function refreshStyles() {
        setIsRefreshingStyles(true);
        try {
            const result = await window.styleAPI.list();
            setStyles(result.styles || []);
            setStylesDirectory(result.directory || '');
            setStylesError((result.warnings || []).join(' · '));
        } catch (error) {
            setStylesError(String(error?.message || error || 'Could not scan style packs.'));
        } finally {
            setIsRefreshingStyles(false);
        }
    }

    useEffect(() => {
        function appendToLast(data) {
            setMessages(prev => {
                const last = prev[prev.length - 1];
                if (!last || last.type !== 'assistant') return prev;
                const updated = [...prev];
                const msg = { ...last };
                if (msg.isThinking) {
                    msg.isThinking = false;
                    msg.text = '';
                }
                msg.text += data;
                updated[updated.length - 1] = msg;
                return updated;
            });
        }

        window.agentAPI.onOutput((data) => {
            setActiveTool(null);
            appendToLast(data);
        });
        window.agentAPI.onError(appendToLast);

        window.agentAPI.onStatus((data) => {
            if (data.type === 'tool') {
                setActiveTool({ name: data.name, file: data.file });
            } else if (data.type === 'tokens') {
                setTokenCount(data.output);
            }
        });

        window.agentAPI.onDone((code) => {
            setMessages(prev => {
                const last = prev[prev.length - 1];
                if (!last || last.type !== 'assistant') return prev;
                const updated = [...prev];
                const msg = { ...last };
                if (msg.isThinking) {
                    msg.isThinking = false;
                    msg.text = code === 2 ? '(Stopped)' : '(No response)';
                } else if (code === 2) {
                    msg.text += '\n(Stopped)';
                }
                if (code === 1) msg.isError = true;
                if (code === 0) msg.parsed = tryParseStandardHTML(msg.text);
                updated[updated.length - 1] = msg;
                return updated;
            });
            setActiveTool(null);
            setIsProcessing(false);
        });

        window.overlayAPI.syncToMediaPool().catch(() => {});
        refreshStyles();
        const unsubscribeStyles = window.styleAPI.onChanged(refreshStyles);
        window.configAPI.get().then(async storedConfig => {
            setConfig(storedConfig);
            const [auth, catalog] = await Promise.all([
                window.agentAPI.checkAuth(storedConfig.provider),
                window.agentAPI.listModels(storedConfig.provider)
            ]);
            setAuthState(auth.status);
            setCapabilities(catalog);
        });

        window.updatesAPI.check()
            .then(r => setUpdateAvailable(!!(r && r.hasUpdate)))
            .catch(() => {});

        function handleUnload() {
            window.resolveAPI.cleanup();
        }
        window.addEventListener('beforeunload', handleUnload);
        return () => {
            unsubscribeStyles?.();
            window.removeEventListener('beforeunload', handleUnload);
        };
    }, []);

    function handleSend(text) {
        setWelcomed(false);
        const contextForTurn = timelineContextPending ? timelineContext : null;
        const selectedStyle = styles.find(style => style.id === config.styleId) || null;
        const styleKey = selectedStyle ? `${selectedStyle.id}:${selectedStyle.revision}` : null;
        const includeStyleContext = Boolean(styleKey && styleKey !== lastSentStyleRef.current);
        const userId = nextId.current++;
        const assistantId = nextId.current++;
        setMessages(prev => [
            ...prev,
            {
                id: userId,
                type: 'user',
                text,
                timelineContext,
                contextAttached: !!contextForTurn,
                style: selectedStyle ? { id: selectedStyle.id, name: selectedStyle.name } : null,
                styleContextAttached: includeStyleContext
            },
            {
                id: assistantId,
                type: 'assistant',
                text: 'Thinking...',
                isThinking: true,
                isError: false,
                parsed: null,
                timelineContext,
                styleId: selectedStyle?.id || null
            }
        ]);
        setTimelineContextPending(false);
        setTimelineContextError('');
        setIsProcessing(true);
        setActiveTool(null);
        setTokenCount(0);
        lastSentStyleRef.current = styleKey;
        window.agentAPI.sendPrompt({
            text,
            timelineContext: contextForTurn,
            styleId: selectedStyle?.id || null,
            includeStyleContext
        });
    }

    function handleStop() {
        window.agentAPI.abort();
    }

    async function handleAttachTimelineContext() {
        setIsAttachingContext(true);
        setTimelineContextError('');
        try {
            const context = await window.resolveAPI.getTimelineContext();
            setTimelineContext(context);
            setTimelineContextPending(true);
        } catch (error) {
            const message = String(error?.message || error || 'Could not read timeline context.')
                .replace(/^Error invoking remote method '[^']+':\s*/i, '');
            setTimelineContextError(message);
        } finally {
            setIsAttachingContext(false);
        }
    }

    function handleClearTimelineContext() {
        setTimelineContext(null);
        setTimelineContextPending(false);
        setTimelineContextError('');
    }

    async function handleConfigChange(partial) {
        const updated = await window.configAPI.set(partial);
        const previousProvider = config.provider;
        const nextProvider = updated.provider;
        const previousAgentConfig = config.providers?.[previousProvider] || {};
        const nextAgentConfig = updated.providers?.[nextProvider] || {};
        const needsRestart = previousProvider !== nextProvider ||
            previousAgentConfig.model !== nextAgentConfig.model ||
            previousAgentConfig.effort !== nextAgentConfig.effort;
        setConfig(updated);
        if (previousProvider !== nextProvider) {
            setAuthState('checking');
            const [auth, catalog] = await Promise.all([
                window.agentAPI.checkAuth(nextProvider),
                window.agentAPI.listModels(nextProvider)
            ]);
            setAuthState(auth.status);
            setCapabilities(catalog);
        }
        if (needsRestart && !welcomed) {
            setMessages([]);
            setIsProcessing(false);
            setActiveTool(null);
            window.agentAPI.restart();
        }
        if (needsRestart) lastSentStyleRef.current = null;
        if (needsRestart) handleClearTimelineContext();
    }

    async function handleStyleChange(styleId) {
        lastSentStyleRef.current = null;
        setStylesError('');
        const updated = await window.configAPI.set({ styleId });
        setConfig(updated);
    }

    async function handleOpenStylesFolder() {
        const result = await window.styleAPI.openFolder();
        if (!result?.success) setStylesError(result?.error || 'Could not open the style folder.');
    }

    // Sidebar closed → narrow window; open → wide window.
    function applySidebar(next) {
        setSidebarOpen(next);
        window.windowAPI.resize({ width: next ? 720 : 500, height: 700 }).catch(() => {});
    }

    const showWelcome = authState !== 'ready' || welcomed;

    return (
        <>
            <div className="accent-strip" />
            <TitleBar />
            <div className={'body' + (sidebarOpen ? ' sidebar-open' : '')}>
                {sidebarOpen && (
                    <Sidebar
                        config={config}
                        capabilities={capabilities}
                        onConfigChange={handleConfigChange}
                    />
                )}
                <div className="main">
                    {showWelcome ? (
                        <WelcomeScreen
                            authState={authState}
                            provider={config.provider}
                            onAuthStateChange={setAuthState}
                            onStart={() => setAuthState('ready')}
                            onPrompt={handleSend}
                            onDismiss={() => setWelcomed(false)}
                        />
                    ) : (
                        <Chat
                            messages={messages}
                            activeTool={activeTool}
                            tokenCount={tokenCount}
                            model={config.providers?.[config.provider]?.model}
                            config={config}
                        />
                    )}
                    <ChatInput
                        onSend={handleSend}
                        onStop={handleStop}
                        isProcessing={isProcessing}
                        sidebarOpen={sidebarOpen}
                        onToggleSidebar={() => applySidebar(!sidebarOpen)}
                        updateAvailable={updateAvailable}
                        provider={config.provider}
                        timelineContext={timelineContext}
                        timelineContextPending={timelineContextPending}
                        timelineContextError={timelineContextError}
                        isAttachingContext={isAttachingContext}
                        onAttachContext={handleAttachTimelineContext}
                        onClearContext={handleClearTimelineContext}
                        styles={styles}
                        selectedStyleId={config.styleId || ''}
                        stylesDirectory={stylesDirectory}
                        stylesError={stylesError}
                        isRefreshingStyles={isRefreshingStyles}
                        onStyleChange={handleStyleChange}
                        onRefreshStyles={refreshStyles}
                        onOpenStylesFolder={handleOpenStylesFolder}
                    />
                </div>
            </div>
        </>
    );
}
