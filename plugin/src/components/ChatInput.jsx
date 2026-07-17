import React, { useRef, useEffect } from 'react';
import { Captions, Folder, Gear, Send, Stop, Sync } from './Icons';

export default function ChatInput({
    onSend,
    onStop,
    isProcessing,
    sidebarOpen,
    onToggleSidebar,
    updateAvailable,
    provider,
    timelineContext,
    timelineContextPending,
    timelineContextError,
    isAttachingContext,
    onAttachContext,
    onClearContext,
    styles,
    selectedStyleId,
    stylesDirectory,
    stylesError,
    isRefreshingStyles,
    onStyleChange,
    onRefreshStyles,
    onOpenStylesFolder
}) {
    const inputRef = useRef(null);

    useEffect(() => {
        if (!isProcessing && inputRef.current) {
            inputRef.current.focus();
        }
    }, [isProcessing]);

    function resizeInput() {
        const input = inputRef.current;
        if (!input) return;
        input.style.height = 'auto';
        const style = window.getComputedStyle(input);
        const lineHeight = parseFloat(style.lineHeight) || 18;
        const padding = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
        const maxHeight = (lineHeight * 6) + padding;
        const nextHeight = Math.min(input.scrollHeight, maxHeight);
        input.style.height = `${nextHeight}px`;
        input.style.overflowY = input.scrollHeight > maxHeight ? 'auto' : 'hidden';
    }

    function handleSend() {
        const text = inputRef.current.value.trim();
        if (!text || isProcessing) return;
        inputRef.current.value = '';
        resizeInput();
        onSend(text);
    }

    function handleKeyDown(e) {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !e.nativeEvent?.isComposing) {
            e.preventDefault();
            handleSend();
        }
    }

    const contextLabel = timelineContext &&
        `IN–OUT · ${timelineContext.durationSeconds.toFixed(1)}s · ` +
        `${timelineContext.captionCount} caption${timelineContext.captionCount === 1 ? '' : 's'} · ` +
        `${timelineContext.trackName || 'no track'}`;

    return (
        <div className="composer-shell">
            <div className="style-picker" role="group" aria-label="Brand style">
                <label className="style-picker-label" htmlFor="brand-style-select">Brand style</label>
                <select
                    id="brand-style-select"
                    className="style-select"
                    value={selectedStyleId || ''}
                    onChange={event => onStyleChange(event.target.value)}
                    disabled={isProcessing}
                    title={stylesDirectory || 'User style packs'}
                >
                    <option value="">No style</option>
                    {(styles || []).map(style => (
                        <option key={style.id} value={style.id}>{style.name}</option>
                    ))}
                </select>
                <button
                    className={'style-tool' + (isRefreshingStyles ? ' spinning' : '')}
                    onClick={onRefreshStyles}
                    aria-label="Refresh brand styles"
                    title="Refresh brand styles"
                    disabled={isRefreshingStyles}
                ><Sync /></button>
                <button
                    className="style-tool"
                    onClick={onOpenStylesFolder}
                    aria-label="Open brand styles folder"
                    title="Open brand styles folder"
                ><Folder /></button>
            </div>
            {stylesError && <div className="style-error" role="status">{stylesError}</div>}
            {(timelineContext || timelineContextError) && (
                <div className="context-status" role="status">
                    {timelineContext ? (
                        <div className={'context-chip' + (timelineContext.warning ? ' warn' : '')}>
                            <Captions />
                            <span>{contextLabel}</span>
                            <span className="context-mode">
                                {timelineContextPending ? 'attached for next prompt' : 'active range'}
                            </span>
                            <button onClick={onClearContext} aria-label="Clear timeline context" title="Clear timeline context">×</button>
                        </div>
                    ) : null}
                    {timelineContextError && <div className="context-error">{timelineContextError}</div>}
                    {timelineContext?.warning && <div className="context-warning">{timelineContext.warning}</div>}
                </div>
            )}

            <div className="composer">
                <button
                    className={'composer-gear' + (sidebarOpen ? ' on' : '')}
                    onClick={onToggleSidebar}
                    aria-label="Toggle settings and renders"
                    title="Settings & renders"
                >
                    <Gear />
                    {updateAvailable && <span className="gear-badge" />}
                </button>

                <button
                    className={'composer-context' + (timelineContext ? ' on' : '')}
                    onClick={onAttachContext}
                    aria-label="Attach In/Out subtitles"
                    title="Attach the current In/Out range and subtitles"
                    disabled={isProcessing || isAttachingContext}
                >
                    <Captions />
                </button>

                <div className="input-wrap">
                    <textarea
                        ref={inputRef}
                        rows="1"
                        className="composer-input"
                        placeholder={`Ask ${provider === 'codex' ? 'Codex' : 'Claude'} to animate…`}
                        autoFocus
                        disabled={isProcessing}
                        onInput={resizeInput}
                        onKeyDown={handleKeyDown}
                    />
                </div>

                {isProcessing ? (
                    <button className="send stop" onClick={onStop} aria-label="Stop">
                        <Stop />
                    </button>
                ) : (
                    <button className="send" onClick={handleSend} aria-label="Send">
                        <Send />
                    </button>
                )}
            </div>
        </div>
    );
}
