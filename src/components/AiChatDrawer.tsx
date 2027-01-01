import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ImagePlus,
  KeyRound,
  Loader2,
  MessageSquareCode,
  Play,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import {
  chatWithRoboBenchAi,
  parseAiMessageActions,
  READONLY_AI_ACTIONS,
  type AiChatMessage,
  type RoboBenchAiAction,
  type RoboBenchDebugContext,
} from '../ai/byokClient';
import type { ByokSettings } from '../ai/providers';
import { useI18n } from '../i18n';
import { ErrorNotice } from './ErrorNotice';
import { MarkdownRenderer } from './MarkdownRenderer';

interface AiChatDrawerProps {
  open: boolean;
  messages: AiChatMessage[];
  onChangeMessages: React.Dispatch<React.SetStateAction<AiChatMessage[]>>;
  debugContext: RoboBenchDebugContext;
  byokSettings: ByokSettings;
  hasByokKey: boolean;
  isActive: boolean;
  onExecuteAction: (action: RoboBenchAiAction) => Promise<string>;
  onOpenByok: () => void;
  onRecordAiError: (msg: string | null) => void;
  onClose: () => void;
}

export const AiChatDrawer: React.FC<AiChatDrawerProps> = ({
  open,
  messages,
  onChangeMessages,
  debugContext,
  byokSettings,
  hasByokKey,
  isActive,
  onExecuteAction,
  onOpenByok,
  onRecordAiError,
  onClose,
}) => {
  const { locale, t } = useI18n();
  const isDe = locale === 'de';

  const [input, setInput] = useState('');
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoRunReadOnly, setAutoRunReadOnly] = useState(true);
  const [actionStatus, setActionStatus] = useState<
    Record<string, { state: 'running' | 'done' | 'err'; note?: string }>
  >({});
  const endRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, busy, open]);

  // Auto-resize textarea height as the user types
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(148, Math.max(36, el.scrollHeight))}px`;
  }, [input, open]);

  if (!open) return null;

  const quickPrompts = isDe
    ? [
        'Scanne mein Board & prüfe Sensoren',
        'Erkläre den letzten Konsolenfehler',
        'Schreibe ein kurzes Test-Skript für mein Board',
      ]
    : [
        'Scan my board & check sensors',
        'Explain the latest console error',
        'Write a short hardware test script for my board',
      ];

  const loadImageFile = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachedImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadImageFile(file);
    e.target.value = '';
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          loadImageFile(file);
          break;
        }
      }
    }
  };

  const runAction = async (key: string, act: RoboBenchAiAction) => {
    setActionStatus((prev) => ({ ...prev, [key]: { state: 'running' } }));
    try {
      const note = await onExecuteAction(act);
      setActionStatus((prev) => ({ ...prev, [key]: { state: 'done', note } }));
    } catch (err) {
      setActionStatus((prev) => ({
        ...prev,
        [key]: { state: 'err', note: err instanceof Error ? err.message : String(err) },
      }));
    }
  };

  const sendMessage = async (textToSend: string, imageToSend?: string | null) => {
    const trimmed = textToSend.trim();
    const img = imageToSend ?? undefined;
    if ((!trimmed && !img) || busy) return;
    setError(null);

    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed || (isDe ? '(Bild gesendet)' : '(Image attached)'),
      imageDataUrl: img,
      ts: new Date().toTimeString().slice(0, 8),
    };
    const nextHistory = [...messages, userMsg];
    onChangeMessages(nextHistory);
    setInput('');
    setAttachedImage(null);
    setBusy(true);

    try {
      const rawReply = await chatWithRoboBenchAi(
        byokSettings,
        messages,
        trimmed,
        debugContext,
        img
      );
      onRecordAiError(null);
      const { cleanText, actions } = parseAiMessageActions(rawReply);
      const msgId = `a-${Date.now()}`;
      onChangeMessages([
        ...nextHistory,
        {
          id: msgId,
          role: 'assistant',
          text: cleanText,
          actions,
          ts: new Date().toTimeString().slice(0, 8),
        },
      ]);

      if (autoRunReadOnly && isActive && actions.length > 0) {
        actions.forEach((act, idx) => {
          if (READONLY_AI_ACTIONS.has(act.action)) {
            void runAction(`${msgId}-${idx}`, act);
          }
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      onRecordAiError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input, attachedImage);
    }
  };

  return (
    <aside className="ai-chat-drawer" aria-label={t.app.aiChatDrawer}>
      <div className="rules-drawer-header">
        <span className="section-title">
          <MessageSquareCode size={14} color="#60A5FA" />
          <span>{isDe ? 'KI Assistent' : 'AI Assistant'}</span>
        </span>
        <div className="flex-row" style={{ gap: 4 }}>
          {messages.length > 0 && (
            <button
              type="button"
              className="btn btn-icon-sm btn-ghost"
              onClick={() => {
                onChangeMessages([]);
                setError(null);
              }}
              title={isDe ? 'Chat leeren' : 'Clear chat'}
              aria-label={isDe ? 'Chat leeren' : 'Clear chat'}
            >
              <RotateCcw size={12} />
            </button>
          )}
          <button
            type="button"
            className="btn btn-icon-sm btn-ghost"
            onClick={onClose}
            aria-label={t.boards.close}
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Live Context + Auto-Run Safe Toggle */}
      <div className="ai-drawer-subbar">
        <label
          className="flex-row"
          style={{ fontSize: 12, color: 'var(--text-secondary)', cursor: 'pointer' }}
        >
          <input
            type="checkbox"
            checked={autoRunReadOnly}
            onChange={(e) => setAutoRunReadOnly(e.target.checked)}
          />
          <span>
            {isDe
              ? 'Lese-/Scan-Aktionen automatisch ausführen'
              : 'Auto-run safe read/scan actions'}
          </span>
        </label>
      </div>

      <div className="ai-drawer-messages">
        {!hasByokKey && (
          <div
            className="notice-box info"
            style={{ display: 'flex', flexDirection: 'column', gap: 9 }}
          >
            <span style={{ fontSize: 12 }}>
              {isDe
                ? 'Hinterlege einen kostenlosen Google Gemini API-Key (Anleitung direkt in den Einstellungen), damit die KI Fotos analysieren, Logs prüfen und Aktionen vorschlagen kann.'
                : 'Add a free Google Gemini API key (step-by-step guide inside settings) so the assistant can inspect photos, logs, and suggest actions.'}
            </span>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              style={{ alignSelf: 'flex-start' }}
              onClick={onOpenByok}
            >
              <KeyRound size={12} />
              <span>{isDe ? 'Gratis API-Key Anleitung & Setup' : 'Free API Key Guide & Setup'}</span>
            </button>
          </div>
        )}

        {messages.length === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              {isDe
                ? `Kontext: ${debugContext.board.name} (${debugContext.connectionState}). Du kannst auch Fotos deiner Verkabelung hochladen oder mit Strg+V einfügen.`
                : `Context: ${debugContext.board.name} (${debugContext.connectionState}). You can also upload wiring photos or paste images with Ctrl+V.`}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {quickPrompts.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="btn btn-sm"
                  style={{
                    justifyContent: 'flex-start',
                    textAlign: 'left',
                    height: 'auto',
                    padding: '7px 10px',
                  }}
                  disabled={!hasByokKey || busy}
                  onClick={() => void sendMessage(q)}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={`chat-entry ${m.role}`}>
            <div className="chat-entry-meta">
              <span>{m.role === 'user' ? (isDe ? 'Du' : 'You') : byokSettings.model}</span>
              <span className="mono">{m.ts}</span>
            </div>
            {m.imageDataUrl && (
              <img
                src={m.imageDataUrl}
                alt="Uploaded attachment"
                className="chat-attached-img"
              />
            )}
            <div className="chat-entry-body">
              {m.role === 'assistant' ? (
                <MarkdownRenderer
                  content={m.text}
                  canRunCode={isActive}
                  onRunCode={async (code) => {
                    await onExecuteAction({
                      action: 'run_snippet',
                      label: isDe ? 'Test-Skript ausführen' : 'Run test script',
                      code,
                    });
                  }}
                  onInsertCode={(code) => {
                    void onExecuteAction({
                      action: 'insert_code',
                      label: isDe ? 'In Code-Editor laden' : 'Load into Code Editor',
                      code,
                    });
                  }}
                />
              ) : (
                <span style={{ whiteSpace: 'pre-wrap' }}>{m.text}</span>
              )}
            </div>

            {m.actions && m.actions.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                {m.actions.map((act, idx) => {
                  const key = `${m.id}-${idx}`;
                  const st = actionStatus[key];
                  const isSafe = READONLY_AI_ACTIONS.has(act.action);
                  const needsBoard =
                    act.action !== 'insert_code' && act.action !== 'create_custom_part';
                  return (
                    <div key={key} className="ai-action-card">
                      <div className="flex-between">
                        <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-primary)' }}>
                          {act.label || act.action}
                        </span>
                        <button
                          type="button"
                          className={`btn btn-sm ${
                            st?.state === 'done'
                              ? 'btn-ok'
                              : isSafe
                                ? 'btn-active'
                                : 'btn-primary'
                          }`}
                          style={{ height: 24, padding: '0 8px', fontSize: 11.5 }}
                          disabled={st?.state === 'running' || (needsBoard && !isActive)}
                          onClick={() => void runAction(key, act)}
                        >
                          {st?.state === 'running' ? (
                            <Loader2 size={11} className="icon-spin" />
                          ) : st?.state === 'done' ? (
                            <Check size={11} />
                          ) : (
                            <Play size={10} />
                          )}
                          <span>
                            {st?.state === 'running'
                              ? isDe
                                ? 'Läuft...'
                                : 'Running...'
                              : st?.state === 'done'
                                ? isDe
                                  ? 'Erledigt'
                                  : 'Done'
                                : isDe
                                  ? 'Ausführen'
                                  : 'Run'}
                          </span>
                        </button>
                      </div>
                      {(act.action === 'run_snippet' || act.action === 'upload_main') && (
                        <details style={{ marginTop: 6 }}>
                          <summary
                            style={{
                              cursor: 'pointer',
                              fontSize: 11,
                              color: 'var(--text-secondary)',
                              userSelect: 'none',
                            }}
                          >
                            {isDe ? 'Code vor Ausführung prüfen' : 'Inspect code before running'}
                          </summary>
                          <pre
                            className="error-notice-details"
                            style={{ marginTop: 5, maxHeight: 140 }}
                          >
                            {act.code}
                          </pre>
                        </details>
                      )}
                      {st?.note && (
                        <div
                          className="mono"
                          style={{
                            fontSize: 11,
                            marginTop: 5,
                            color: st.state === 'err' ? 'var(--status-danger-text)' : 'var(--text-muted)',
                          }}
                        >
                          {st.note}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}

        {busy && (
          <div className="chat-entry assistant">
            <div className="flex-row" style={{ fontSize: 12, color: 'var(--accent-bright)' }}>
              <Loader2 size={13} className="icon-spin" />
              <span>{isDe ? 'Antwort wird erstellt...' : 'Generating reply...'}</span>
            </div>
          </div>
        )}

        {error && (
          <ErrorNotice
            summary={
              isDe
                ? 'KI-Anfrage fehlgeschlagen. Prüfe API-Key, Modell-ID (unter „Modelle laden“) oder Verbindung.'
                : 'AI request failed. Check your API key, model ID (via "Fetch Models"), or connection.'
            }
            details={error}
            onDismiss={() => setError(null)}
          />
        )}
        <div ref={endRef} />
      </div>

      <form
        className="ai-drawer-composer"
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input, attachedImage);
        }}
      >
        {attachedImage && (
          <div className="ai-composer-preview">
            <img src={attachedImage} alt="Preview" />
            <button
              type="button"
              className="btn btn-icon-sm btn-danger"
              onClick={() => setAttachedImage(null)}
              aria-label={isDe ? 'Bild entfernen' : 'Remove image'}
            >
              <X size={11} />
            </button>
          </div>
        )}

        <div className="ai-drawer-input">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={handleFileChange}
          />
          <button
            type="button"
            className="btn btn-icon btn-ghost"
            disabled={!hasByokKey || busy}
            onClick={() => fileInputRef.current?.click()}
            title={isDe ? 'Bild hochladen (oder Strg+V)' : 'Upload image (or Ctrl+V)'}
            aria-label={isDe ? 'Bild hochladen' : 'Upload image'}
          >
            <ImagePlus size={15} />
          </button>

          <textarea
            ref={textareaRef}
            rows={1}
            className="textarea ai-chat-textarea"
            disabled={!hasByokKey || busy}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={
              isDe ? 'Frage eingeben...' : 'Enter your question...'
            }
          />

          <button
            className="btn btn-icon btn-primary"
            type="submit"
            disabled={!hasByokKey || busy || (!input.trim() && !attachedImage)}
            title={t.programming.send}
            aria-label={t.programming.send}
          >
            <Send size={13} />
          </button>
        </div>
      </form>
    </aside>
  );
};
