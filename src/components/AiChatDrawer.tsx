import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  KeyRound,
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

interface AiChatDrawerProps {
  open: boolean;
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

  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoRunReadOnly, setAutoRunReadOnly] = useState(true);
  const [actionStatus, setActionStatus] = useState<Record<string, { state: 'running' | 'done' | 'err'; note?: string }>>({});
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, busy, open]);

  if (!open) return null;

  const quickPrompts = isDe
    ? [
        'Scanne mein Board & prüfe Sensoren',
        'Erkläre den letzten Konsolenfehler',
        'Schreibe ein kleines Test-Skript für mein Board',
      ]
    : [
        'Scan my board & check sensors',
        'Explain the latest console error',
        'Write a quick hardware test script for my board',
      ];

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

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || busy) return;
    setError(null);

    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      ts: new Date().toTimeString().slice(0, 8),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setBusy(true);

    try {
      const rawReply = await chatWithRoboBenchAi(byokSettings, messages, trimmed, debugContext);
      onRecordAiError(null);
      const { cleanText, actions } = parseAiMessageActions(rawReply);
      const msgId = `a-${Date.now()}`;
      setMessages([
        ...nextHistory,
        {
          id: msgId,
          role: 'assistant',
          text: cleanText,
          actions,
          ts: new Date().toTimeString().slice(0, 8),
        },
      ]);

      // Auto-run ONLY safe read-only diagnostic actions if user enabled the toggle and board is connected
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

  return (
    <aside className="ai-chat-drawer" aria-label="AI Assistant">
      <div className="rules-drawer-header">
        <span className="section-title">
          <MessageSquareCode size={13} color="#60A5FA" />
          <span>{isDe ? 'KI Assistent' : 'AI Assistant'}</span>
        </span>
        <div className="flex-row" style={{ gap: 4 }}>
          {messages.length > 0 && (
            <button
              className="btn btn-icon-sm btn-ghost"
              onClick={() => {
                setMessages([]);
                setError(null);
              }}
              title={isDe ? 'Chat leeren' : 'Clear chat'}
            >
              <RotateCcw size={12} />
            </button>
          )}
          <button className="btn btn-icon-sm btn-ghost" onClick={onClose} aria-label="Close">
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Live Context + Auto-Run Safe Toggle */}
      <div className="ai-drawer-subbar">
        <label className="flex-row" style={{ fontSize: 11, color: 'var(--text-secondary)', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={autoRunReadOnly}
            onChange={(e) => setAutoRunReadOnly(e.target.checked)}
          />
          <span>
            {isDe ? 'Lese-/Scan-Aktionen automatisch ausführen' : 'Auto-run safe read/scan actions'}
          </span>
        </label>
      </div>

      <div className="ai-drawer-messages">
        {!hasByokKey && (
          <div className="notice-box info" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ fontSize: 11.5 }}>
              {isDe
                ? 'Hinterlege deinen BYOK API-Key (z. B. kostenloser Google Gemini Key), damit die KI direkt in deiner Workbench helfen und Befehle vorschlagen kann.'
                : 'Add your BYOK API key (e.g. free Google Gemini key) so the AI can inspect live logs and run workbench actions.'}
            </span>
            <button className="btn btn-sm btn-primary" style={{ alignSelf: 'flex-start' }} onClick={onOpenByok}>
              <KeyRound size={11} />
              <span>{t.app.byokSettings}</span>
            </button>
          </div>
        )}

        {messages.length === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <p style={{ margin: 0, fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
              {isDe
                ? `Kontext aktiv: ${debugContext.board.name} (${debugContext.connectionState}). Die KI kennt RoboBench, deine Pins und die letzten Konsolen-Logs und kann Aktionen direkt ausführen.`
                : `Live context: ${debugContext.board.name} (${debugContext.connectionState}). The AI knows RoboBench, your pins, and console logs, and can execute actions.`}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {quickPrompts.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="btn btn-sm"
                  style={{ justifyContent: 'flex-start', textAlign: 'left', height: 'auto', padding: '6px 9px' }}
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
              <span className="mono">{m.role === 'user' ? 'YOU' : byokSettings.model}</span>
              <span className="mono">{m.ts}</span>
            </div>
            <div className="chat-entry-body">{m.text}</div>

            {m.actions && m.actions.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 6 }}>
                {m.actions.map((act, idx) => {
                  const key = `${m.id}-${idx}`;
                  const st = actionStatus[key];
                  const isSafe = READONLY_AI_ACTIONS.has(act.action);
                  const needsBoard = act.action !== 'insert_code';
                  return (
                    <div key={key} className="ai-action-card">
                      <div className="flex-between">
                        <span className="mono" style={{ fontSize: 11, color: 'var(--text-primary)' }}>
                          {act.label || act.action}
                        </span>
                        <button
                          type="button"
                          className={`btn btn-sm ${st?.state === 'done' ? 'btn-ok' : isSafe ? 'btn-active' : 'btn-primary'}`}
                          style={{ height: 22, padding: '0 8px', fontSize: 10.5 }}
                          disabled={st?.state === 'running' || (needsBoard && !isActive)}
                          onClick={() => void runAction(key, act)}
                        >
                          {st?.state === 'done' ? <Check size={10} /> : <Play size={10} />}
                          <span>
                            {st?.state === 'running'
                              ? '...'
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
                      {st?.note && (
                        <div
                          className="mono"
                          style={{
                            fontSize: 10,
                            marginTop: 4,
                            color: st.state === 'err' ? '#fca5a5' : 'var(--text-muted)',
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
            <div className="chat-entry-body mono" style={{ fontSize: 11, color: 'var(--accent-bright)' }}>
              {isDe ? 'Denke nach...' : 'Thinking...'}
            </div>
          </div>
        )}

        {error && (
          <div className="notice-box warn mono" style={{ fontSize: 11 }}>
            {error}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="ai-drawer-input"
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input);
        }}
      >
        <input
          className="input-quiet"
          style={{ flex: 1 }}
          disabled={!hasByokKey || busy}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={isDe ? 'Befehl oder Frage an KI...' : 'Ask AI or request an action...'}
        />
        <button
          className="btn btn-icon-sm btn-primary"
          type="submit"
          disabled={!hasByokKey || busy || !input.trim()}
          title={t.programming.send}
        >
          <Send size={11} />
        </button>
      </form>
    </aside>
  );
};
