import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  KeyRound,
  MessageSquareCode,
  OctagonX,
  RotateCcw,
  Send,
  Wrench,
} from 'lucide-react';
import {
  chatWithRoboBenchAi,
  testByokConnection,
  type AiChatMessage,
  type RoboBenchDebugContext,
} from '../ai/byokClient';
import type { ByokSettings } from '../ai/providers';
import { useI18n } from '../i18n';

interface HelpDebugStageProps {
  debugContext: RoboBenchDebugContext;
  byokSettings: ByokSettings;
  hasByokKey: boolean;
  webSerialAllowed: boolean;
  isActive: boolean;
  onPingRepl: () => Promise<{ ok: boolean; latencyMs: number }>;
  onForceInterrupt: () => void;
  onOpenByok: () => void;
  onOpenTroubleshooter: () => void;
  onRecordAiError: (msg: string | null) => void;
}

export const HelpDebugStage: React.FC<HelpDebugStageProps> = ({
  debugContext,
  byokSettings,
  hasByokKey,
  webSerialAllowed,
  isActive,
  onPingRepl,
  onForceInterrupt,
  onOpenByok,
  onOpenTroubleshooter,
  onRecordAiError,
}) => {
  const { locale, t } = useI18n();
  const isDe = locale === 'de';
  const [subTab, setSubTab] = useState<'diag' | 'chat'>('chat');

  // Diagnostics state
  const [replPingResult, setReplPingResult] = useState<string | null>(null);
  const [apiPingResult, setApiPingResult] = useState<string | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);

  // BYOK Debug Chat state
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, chatBusy]);

  const quickPrompts = isDe
    ? [
        'Warum funktioniert mein Hardware-Scan oder Sensor-Auslesen nicht?',
        'Erkläre den letzten Fehler in meiner Seriellen Konsole.',
        'Wie lese ich Ultraschall, VEML6040 Farbsensor und IR-Reflektion am Cytron Robo Pico aus?',
        'Prüfe meine aktuelle Board-Konfiguration und nenne typische Verdrahtungsfehler.',
      ]
    : [
        'Why is my Hardware Scan or sensor readout not working?',
        'Explain the latest error in my Serial REPL console.',
        'How do I read Ultrasonic, VEML6040 color, and IR reflectance on Cytron Robo Pico?',
        'Review my current board state and highlight common wiring pitfalls.',
      ];

  const handleRunReplPing = async () => {
    setReplPingResult('Testing...');
    try {
      const res = await onPingRepl();
      setReplPingResult(res.ok ? `OK · Raw REPL pong (${res.latencyMs} ms)` : 'No pong received');
    } catch (err) {
      setReplPingResult(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleRunApiPing = async () => {
    setApiPingResult('Testing...');
    try {
      const res = await testByokConnection(byokSettings);
      onRecordAiError(null);
      setApiPingResult(`OK · ${byokSettings.provider}/${byokSettings.model} (${res.latencyMs} ms)`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onRecordAiError(msg);
      setApiPingResult(`ERROR: ${msg}`);
    }
  };

  const handleCopyReport = async () => {
    const sanitized = {
      timestamp: new Date().toISOString(),
      board: debugContext.board.id,
      connectionState: debugContext.connectionState,
      webSerialAllowed,
      systemInfo: debugContext.systemInfo,
      i2cDevices: debugContext.i2cDevices.map((d) => ({
        addr: d.hexAddress,
        bus: `${d.soft ? 'SoftI2C' : 'I2C'} GP${d.sda}/GP${d.scl}`,
        known: d.knownName,
        whoAmI: d.whoAmI,
      })),
      detectedSensorIds: debugContext.detectedSensorIds,
      byokProvider: byokSettings.provider,
      byokModel: byokSettings.model,
      lastSerialError: debugContext.lastSerialError,
      lastAiError: debugContext.lastAiError,
      recentConsole: debugContext.recentConsole.slice(-15),
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(sanitized, null, 2));
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || chatBusy) return;
    setChatError(null);
    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      ts: new Date().toTimeString().slice(0, 8),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setChatBusy(true);

    try {
      const replyText = await chatWithRoboBenchAi(byokSettings, messages, trimmed, debugContext);
      onRecordAiError(null);
      setMessages([
        ...nextHistory,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          ts: new Date().toTimeString().slice(0, 8),
        },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setChatError(msg);
      onRecordAiError(msg);
    } finally {
      setChatBusy(false);
    }
  };

  return (
    <div className="stage-scroll">
      <div className="stage-container">
        <div className="part-stage-header">
          <div>
            <div className="part-stage-title">
              {isDe ? 'Hilfe, Debugging & BYOK KI-Assistent' : 'Help, Diagnostics & BYOK AI Assistant'}
            </div>
            <div className="part-stage-sub">
              {isDe
                ? 'Live-Systemprüfung, Hardware-Checklisten und kontextbewusster Debug-Chat (inkl. Live-Konsolenstatus).'
                : 'Live diagnostics, hardware checklists, and context-aware debugging chat (reads live console & board state).'}
            </div>
          </div>

          <div className="seg-toggle" role="group">
            <button
              type="button"
              className={subTab === 'chat' ? 'active' : ''}
              onClick={() => setSubTab('chat')}
            >
              <MessageSquareCode size={12} />
              <span>{isDe ? 'KI Debug-Chat' : 'AI Debug Chat'}</span>
            </button>
            <button
              type="button"
              className={subTab === 'diag' ? 'active' : ''}
              onClick={() => setSubTab('diag')}
            >
              <Wrench size={12} />
              <span>{isDe ? 'Diagnose & Hilfe' : 'Diagnostics & Guides'}</span>
            </button>
          </div>
        </div>

        {subTab === 'chat' ? (
          <div className="debug-chat-wrap">
            {!hasByokKey && (
              <div className="notice-box info flex-between">
                <span>
                  {isDe
                    ? 'Hinterlege deinen eigenen API-Key (z. B. kostenloser Google Gemini Key), um den kontextbewussten Debug-Chat zu nutzen.'
                    : 'Add your own API key (e.g. free Google Gemini key) in BYOK Settings to use the context-aware debug chat.'}
                </span>
                <button className="btn btn-sm btn-primary" onClick={onOpenByok}>
                  <KeyRound size={12} />
                  <span>{t.app.byokSettings}</span>
                </button>
              </div>
            )}

            {/* Context transparency bar */}
            <div className="flex-between" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              <span className="mono">
                {isDe ? 'Live-Kontext aktiv:' : 'Live context attached:'}{' '}
                {debugContext.board.name} · {debugContext.connectionState} ·{' '}
                {debugContext.i2cDevices.length} I2C · {debugContext.recentConsole.slice(-14).length} log lines
              </span>
              {messages.length > 0 && (
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => {
                    setMessages([]);
                    setChatError(null);
                  }}
                >
                  <RotateCcw size={11} />
                  <span>{isDe ? 'Chat leeren' : 'Clear Chat'}</span>
                </button>
              )}
            </div>

            {/* Quick Diagnostic Starter Chips */}
            {messages.length === 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {quickPrompts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="btn btn-sm"
                    disabled={!hasByokKey || chatBusy}
                    onClick={() => void sendMessage(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {/* Chat Log */}
            <div className="chat-messages">
              {messages.length === 0 && (
                <div style={{ color: 'var(--text-muted)', fontSize: 12, padding: '14px 4px' }}>
                  {isDe
                    ? 'Stelle eine Frage zu deinem Pico, einem Konsolen-Fehler, Sensoren, Verdrahtung oder MicroPython-Code. RoboBench sendet im Hintergrund automatisch die App-Beschreibung, Pinbelegung und die letzten Konsolenzeilen (niemals deinen API-Key).'
                    : 'Ask anything about your Pico, console tracebacks, sensors, wiring, or MicroPython code. RoboBench automatically attaches app architecture, pinouts, and recent console logs in the background (never your API key).'}
                </div>
              )}

              {messages.map((m) => (
                <div key={m.id} className={`chat-entry ${m.role}`}>
                  <div className="chat-entry-meta">
                    <span className="mono">{m.role === 'user' ? 'YOU' : `AI · ${byokSettings.model}`}</span>
                    <span className="mono">{m.ts}</span>
                  </div>
                  <div className="chat-entry-body">{m.text}</div>
                </div>
              ))}

              {chatBusy && (
                <div className="chat-entry assistant">
                  <div className="chat-entry-meta">
                    <span className="mono">AI · {byokSettings.model}</span>
                  </div>
                  <div className="chat-entry-body mono" style={{ color: 'var(--accent-bright)' }}>
                    {isDe ? 'Analysiere Live-Diagnose & antworte...' : 'Analyzing live diagnostics...'}
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {chatError && (
              <div className="notice-box warn mono" style={{ fontSize: 11.5 }}>
                {chatError}
              </div>
            )}

            <form
              className="flex-row"
              style={{ gap: 8 }}
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
            >
              <input
                className="input"
                style={{ flex: 1 }}
                disabled={!hasByokKey || chatBusy}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  isDe
                    ? 'Frage an den RoboBench Debug-Assistenten stellen...'
                    : 'Ask the RoboBench Debug Assistant...'
                }
              />
              <button
                className="btn btn-primary"
                type="submit"
                disabled={!hasByokKey || chatBusy || !input.trim()}
              >
                <Send size={13} />
                <span>{t.programming.send}</span>
              </button>
            </form>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Live Health Matrix */}
            <div className="diag-grid">
              <div className="diag-cell">
                <span className="field-label">Web Serial / HTTPS</span>
                <span className={`status-tag ${webSerialAllowed ? 'confirmed' : 'unknown'}`}>
                  <span className="status-tag-dot" />
                  <span>{webSerialAllowed ? 'READY' : 'BLOCKED / UNSUPPORTED'}</span>
                </span>
              </div>
              <div className="diag-cell">
                <span className="field-label">Connection</span>
                <span className={`status-tag ${isActive ? 'confirmed' : 'unverified'}`}>
                  <span className="status-tag-dot" />
                  <span>{debugContext.connectionState.toUpperCase()}</span>
                </span>
              </div>
              <div className="diag-cell">
                <span className="field-label">BYOK AI</span>
                <span className={`status-tag ${hasByokKey ? 'confirmed' : 'unverified'}`}>
                  <span className="status-tag-dot" />
                  <span>
                    {byokSettings.provider} · {hasByokKey ? byokSettings.model : 'NO KEY'}
                  </span>
                </span>
              </div>
              <div className="diag-cell">
                <span className="field-label">Detected Sensors</span>
                <span className="mono" style={{ fontSize: 12 }}>
                  {debugContext.detectedSensorIds.length} active · {debugContext.i2cDevices.length} I2C
                </span>
              </div>
            </div>

            {/* 1-Click Diagnostic Tools */}
            <div className="flex-row" style={{ flexWrap: 'wrap', gap: 8 }}>
              <button className="btn btn-sm" disabled={!isActive} onClick={handleRunReplPing}>
                <Activity size={12} />
                <span>{isDe ? 'Raw REPL Ping testen' : 'Test Raw REPL Ping'}</span>
              </button>
              <button className="btn btn-sm" disabled={!hasByokKey} onClick={handleRunApiPing}>
                <KeyRound size={12} />
                <span>{isDe ? 'BYOK API testen' : 'Test BYOK API'}</span>
              </button>
              <button className="btn btn-sm btn-danger" disabled={!isActive} onClick={onForceInterrupt}>
                <OctagonX size={12} />
                <span>{isDe ? 'Ctrl-C / NOT-AUS senden' : 'Force Ctrl-C / E-STOP'}</span>
              </button>
              <button className="btn btn-sm" onClick={onOpenTroubleshooter}>
                <Wrench size={12} />
                <span>{t.troubleshoot.title}</span>
              </button>
              <button className="btn btn-sm btn-ghost" onClick={handleCopyReport}>
                {copiedReport ? <Check size={12} /> : <Copy size={12} />}
                <span>
                  {copiedReport
                    ? isDe
                      ? 'Kopiert!'
                      : 'Copied!'
                    : isDe
                      ? 'Debug-Report kopieren'
                      : 'Copy Debug Report'}
                </span>
              </button>
            </div>

            {replPingResult && (
              <div className="notice-box info mono" style={{ fontSize: 11.5 }}>
                REPL Ping: {replPingResult}
              </div>
            )}
            {apiPingResult && (
              <div
                className={`notice-box ${apiPingResult.startsWith('OK') ? 'info' : 'warn'} mono`}
                style={{ fontSize: 11.5 }}
              >
                BYOK API: {apiPingResult}
              </div>
            )}

            {/* Structured Debugging Reference */}
            <div className="section-block" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <span className="section-title">
                {isDe ? 'Häufige Probleme & Lösungen' : 'Common Issues & Solutions'}
              </span>

              <div>
                <div style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 3 }}>
                  {isDe
                    ? '1. Motoren laufen, aber Sensoren werden nicht angezeigt / ausgelesen'
                    : '1. Motors work, but sensors are not shown or read'}
                </div>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>
                  {isDe
                    ? 'Passive Sensoren (HC-SR04 Ultraschall, IR-Reflektionssensor) können sich über GPIO nicht selbst melden. Starte zuerst „Hardware scannen“ (erkennt I2C-Module wie VEML6040 @ 0x10 sowie Pin-Hinweise aus deiner config.py) oder klicke links bei „Sensoren“ auf „+“, um passive Sensoren bewusst zu aktivieren, und nutze dann „Jetzt lesen“ bzw. „Live 1Hz“.'
                    : 'Passive sensors (HC-SR04 ultrasonic, IR reflectance) cannot self-identify over GPIO. Run "Scan Hardware" first (detects I2C devices like VEML6040 @ 0x10 plus pin hints in config.py) or click "+" next to Sensors in the left rail to enable passive sensors, then use "Read Now" or "Live 1Hz".'}
                </p>
              </div>

              <div>
                <div style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 3 }}>
                  {isDe
                    ? '2. Cytron Robo Pico Besonderheit: Grove 5 & Grove 6 teilen sich GP26'
                    : '2. Cytron Robo Pico quirk: Grove 5 & Grove 6 share GP26'}
                </div>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>
                  {isDe
                    ? 'Auf dem Robo Pico ist GP26 kein Hardware-SCL-Pin. Ein I2C-Farbsensor (VEML6040) an Grove 5 (GP6/GP26) benötigt SoftI2C. Wird er nicht gefunden, stecke ihn testweise auf Grove 3 (GP4/GP5) um und prüfe, ob Grove 6 nur GP27 (gelbes Kabel) nutzt.'
                    : 'On Robo Pico, GP26 is not a hardware SCL pin — I2C sensors on Grove 5 (GP6/GP26) require SoftI2C. If not detected, test on Grove 3 (GP4/GP5) and ensure Grove 6 only uses GP27 (yellow signal line).'}
                </p>
              </div>

              <div>
                <div style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 3 }}>
                  {isDe
                    ? '3. KI-Fotoanalyse hängt oder bricht ab'
                    : '3. AI Photo Analysis stalls or fails'}
                </div>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>
                  {isDe
                    ? 'Hochgeladene Smartphone-Fotos werden jetzt automatisch auf max. 1280px komprimiert und haben ein klares 45s-Timeout mit genauer Fehlermeldung. Klicke oben auf „BYOK API testen“, um API-Key, Modell-ID (z. B. gemini-2.5-flash) und Free-Tier-Quota sofort zu prüfen.'
                    : 'Uploaded smartphone photos are now automatically resized to <= 1280px JPEG with an explicit 45s timeout and exact error display. Click "Test BYOK API" above to verify your key, model ID (e.g. gemini-2.5-flash), and free-tier quota.'}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
