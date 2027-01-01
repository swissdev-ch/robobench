import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bug,
  Check,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Info,
  KeyRound,
  Loader2,
  OctagonX,
  Play,
  Plug,
  Wrench,
  X,
} from 'lucide-react';
import { testByokConnection, type RoboBenchDebugContext } from '../ai/byokClient';
import type { ByokSettings } from '../ai/providers';
import { APP_CONFIG } from '../config/constants';
import { useI18n } from '../i18n';
import { ARDUINO_BRIDGE_INO_SKETCH } from '../serial/arduinoBridgeTransport';
import type { ClassifiedSerialError } from '../serial/webSerialTransport';
import { ErrorNotice } from './ErrorNotice';

interface HelpModalProps {
  open: boolean;
  debugContext: RoboBenchDebugContext;
  byokSettings: ByokSettings;
  hasByokKey: boolean;
  webSerialAllowed: boolean;
  isActive: boolean;
  lastSerialError: ClassifiedSerialError | null;
  onPingRepl: () => Promise<{ ok: boolean; latencyMs: number }>;
  onForceInterrupt: () => void;
  onRetryConnect: () => void;
  onStartSimulate: () => void;
  onOpenWelcome: () => void;
  onStartTour: () => void;
  onRecordAiError: (msg: string | null) => void;
  onNotify: (text: string, tone?: 'ok' | 'info' | 'warn' | 'err') => void;
  onClose: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({
  open,
  debugContext,
  byokSettings,
  hasByokKey,
  webSerialAllowed,
  isActive,
  lastSerialError,
  onPingRepl,
  onForceInterrupt,
  onRetryConnect,
  onStartSimulate,
  onOpenWelcome,
  onStartTour,
  onRecordAiError,
  onNotify,
  onClose,
}) => {
  const { locale, t } = useI18n();
  const isDe = locale === 'de';
  const [sectionTab, setSectionTab] = useState<'diag' | 'guides' | 'about'>('diag');
  const [platformTab, setPlatformTab] = useState<'pico' | 'esp' | 'arduino'>('pico');
  const [pingBusy, setPingBusy] = useState(false);
  const [apiBusy, setApiBusy] = useState(false);
  const [replPing, setReplPing] = useState<{ ok: boolean; summary: string; details?: string } | null>(null);
  const [apiPing, setApiPing] = useState<{ ok: boolean; summary: string; details?: string } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleDownloadBridge = () => {
    const blob = new Blob([ARDUINO_BRIDGE_INO_SKETCH], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'RoboBench_Bridge.ino';
    a.click();
    URL.revokeObjectURL(url);
    onNotify(t.feedback.downloaded, 'ok');
  };

  const handlePing = async () => {
    setPingBusy(true);
    setReplPing(null);
    try {
      const r = await onPingRepl();
      setReplPing({
        ok: r.ok,
        summary: r.ok
          ? isDe
            ? `Board antwortet (${r.latencyMs} ms)`
            : `Board responded (${r.latencyMs} ms)`
          : isDe
            ? 'Keine Antwort vom Board'
            : 'No reply from board',
      });
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      setReplPing({
        ok: false,
        summary: isDe ? 'Device-Ping fehlgeschlagen.' : 'Device ping failed.',
        details: raw,
      });
    } finally {
      setPingBusy(false);
    }
  };

  const handleApiTest = async () => {
    setApiBusy(true);
    setApiPing(null);
    try {
      const r = await testByokConnection(byokSettings);
      onRecordAiError(null);
      setApiPing({
        ok: true,
        summary: `${byokSettings.model} — ${isDe ? 'Verbindung ok' : 'Connected'} (${r.latencyMs} ms)`,
      });
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      onRecordAiError(raw);
      setApiPing({
        ok: false,
        summary: isDe ? 'KI API-Verbindung fehlgeschlagen.' : 'AI API connection failed.',
        details: raw,
      });
    } finally {
      setApiBusy(false);
    }
  };

  const handleCopyReport = async () => {
    const report = {
      board: debugContext.board.id,
      runtime: debugContext.board.runtime ?? 'micropython',
      connectionState: debugContext.connectionState,
      webSerialAllowed,
      systemInfo: debugContext.systemInfo,
      i2cCount: debugContext.i2cDevices.length,
      sensors: debugContext.detectedSensorIds,
      lastSerialError: lastSerialError?.rawMessage ?? null,
      lastAiError: debugContext.lastAiError,
      recentConsole: debugContext.recentConsole.slice(-12),
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      setCopied(true);
      onNotify(t.feedback.copied, 'ok');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  const connLabel =
    debugContext.connectionState === 'connected'
      ? t.connection.connected
      : debugContext.connectionState === 'simulated'
        ? t.connection.simulated
        : debugContext.connectionState === 'connecting'
          ? t.connection.connecting
          : t.connection.disconnected;

  const serialErrorSummary = lastSerialError
    ? lastSerialError.code === 'port_busy'
      ? t.troubleshoot.errPortBusy
      : lastSerialError.code === 'repl_timeout'
        ? t.troubleshoot.errTimeout
        : t.troubleshoot.errUnknown
    : null;

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="modal-box"
        style={{ maxWidth: 720 }}
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="flex-row">
            <Wrench size={15} color="#60A5FA" />
            <strong>{t.app.tabHelp}</strong>
          </div>
          <div className="flex-row" style={{ gap: 8 }}>
            <div className="seg-toggle seg-toggle-sm" role="tablist">
              <button
                type="button"
                className={sectionTab === 'diag' ? 'active' : ''}
                onClick={() => setSectionTab('diag')}
              >
                {isDe ? 'Diagnose' : 'Diagnostics'}
              </button>
              <button
                type="button"
                className={sectionTab === 'guides' ? 'active' : ''}
                onClick={() => setSectionTab('guides')}
              >
                {isDe ? 'Anleitungen' : 'Guides'}
              </button>
              <button
                type="button"
                className={sectionTab === 'about' ? 'active' : ''}
                onClick={() => setSectionTab('about')}
              >
                {isDe ? 'Info & Tour' : 'About & Tour'}
              </button>
            </div>
            <button
              type="button"
              className="btn btn-icon-sm btn-ghost"
              onClick={onClose}
              aria-label={t.boards.close}
            >
              <X size={14} />
            </button>
          </div>
        </div>

        <div className="modal-body">
          {sectionTab === 'diag' && (
            <>
              {lastSerialError && serialErrorSummary && (
                <ErrorNotice
                  summary={serialErrorSummary}
                  details={lastSerialError.rawMessage}
                  tone="warn"
                />
              )}

              <div className="diag-grid">
                <div className="diag-cell">
                  <span className="field-label">Web Serial</span>
                  <span className={`status-tag ${webSerialAllowed ? 'confirmed' : 'unknown'}`}>
                    <span className="status-tag-dot" />
                    <span>
                      {webSerialAllowed
                        ? isDe
                          ? 'Verfügbar'
                          : 'Available'
                        : isDe
                          ? 'Nicht verfügbar'
                          : 'Unavailable'}
                    </span>
                  </span>
                </div>
                <div className="diag-cell">
                  <span className="field-label">Board</span>
                  <span className="mono" style={{ fontSize: 11.5 }}>
                    {debugContext.board.name}
                  </span>
                </div>
                <div className="diag-cell">
                  <span className="field-label">{t.app.byokSettings}</span>
                  <span className={`status-tag ${hasByokKey ? 'confirmed' : 'unverified'}`}>
                    <span className="status-tag-dot" />
                    <span>
                      {hasByokKey
                        ? byokSettings.provider
                        : isDe
                          ? 'Nicht konfiguriert'
                          : 'Not set'}
                    </span>
                  </span>
                </div>
                <div className="diag-cell">
                  <span className="field-label">{isDe ? 'Status' : 'Status'}</span>
                  <span style={{ fontSize: 12, fontWeight: 500 }}>{connLabel}</span>
                </div>
              </div>

              <div className="flex-row" style={{ flexWrap: 'wrap', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={!isActive || pingBusy}
                  onClick={() => void handlePing()}
                >
                  {pingBusy ? <Loader2 size={12} className="icon-spin" /> : <Activity size={12} />}
                  <span>{isDe ? 'Board anpingen' : 'Ping Board'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={!hasByokKey || apiBusy}
                  onClick={() => void handleApiTest()}
                >
                  {apiBusy ? <Loader2 size={12} className="icon-spin" /> : <KeyRound size={12} />}
                  <span>{isDe ? 'KI API testen' : 'Test AI API'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  disabled={!isActive}
                  onClick={onForceInterrupt}
                >
                  <OctagonX size={12} />
                  <span>{t.connection.estop} / Ctrl-C</span>
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => void handleCopyReport()}
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  <span>
                    {copied
                      ? t.feedback.copied
                      : isDe
                        ? 'Debug-Report kopieren'
                        : 'Copy Debug Report'}
                  </span>
                </button>
              </div>

              {replPing &&
                (replPing.ok ? (
                  <div className="notice-box info">{replPing.summary}</div>
                ) : (
                  <ErrorNotice summary={replPing.summary} details={replPing.details} />
                ))}

              {apiPing &&
                (apiPing.ok ? (
                  <div className="notice-box info">{apiPing.summary}</div>
                ) : (
                  <ErrorNotice summary={apiPing.summary} details={apiPing.details} />
                ))}
            </>
          )}

          {sectionTab === 'guides' && (
            <>
              <div className="flex-between">
                <span className="section-title">
                  {isDe ? 'Verbindungs- & Board-Anleitungen' : 'Connection & Board Guides'}
                </span>
                <div className="seg-toggle seg-toggle-sm">
                  <button
                    type="button"
                    className={platformTab === 'pico' ? 'active' : ''}
                    onClick={() => setPlatformTab('pico')}
                  >
                    Pico / RP2040
                  </button>
                  <button
                    type="button"
                    className={platformTab === 'esp' ? 'active' : ''}
                    onClick={() => setPlatformTab('esp')}
                  >
                    ESP32 / ESP8266
                  </button>
                  <button
                    type="button"
                    className={platformTab === 'arduino' ? 'active' : ''}
                    onClick={() => setPlatformTab('arduino')}
                  >
                    Arduino
                  </button>
                </div>
              </div>

              {platformTab === 'pico' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {t.troubleshoot.steps.map((s, i) => (
                    <div key={i}>
                      <div style={{ fontWeight: 600, fontSize: 12.5 }}>{s.heading}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                        {s.body}
                      </div>
                    </div>
                  ))}
                  <a
                    className="btn btn-sm"
                    style={{ alignSelf: 'flex-start' }}
                    href="https://micropython.org/download/RPI_PICO/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink size={12} />
                    <span>{t.troubleshoot.downloadFirmware}</span>
                  </a>
                </div>
              )}

              {platformTab === 'esp' && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    fontSize: 12.5,
                    color: 'var(--text-secondary)',
                  }}
                >
                  <div>
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {isDe
                        ? '1. MicroPython auf ESP32 / ESP32-S3 / ESP8266'
                        : '1. MicroPython on ESP32 / ESP32-S3 / ESP8266'}
                    </strong>
                    <div style={{ marginTop: 2 }}>
                      {isDe
                        ? 'Wähle oben im Board-Menü ESP32 DevKit, ESP32-S3 oder ESP8266 NodeMCU. RoboBench nutzt direkt Web Serial (115200 Baud) und passt PWM sowie ESP32-ADC automatisch an.'
                        : 'Select ESP32 DevKit, ESP32-S3, or ESP8266 NodeMCU in the board menu. RoboBench connects at 115200 baud and adapts PWM and ESP32 ADC settings automatically.'}
                    </div>
                  </div>
                  <div>
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {isDe ? '2. USB-Treiber (CP2102 / CH340)' : '2. USB-UART Drivers (CP2102 / CH340)'}
                    </strong>
                    <div style={{ marginTop: 2 }}>
                      {isDe
                        ? 'Falls kein COM-Port erscheint, installiere den CP210x- oder CH340-Treiber und schliesse Arduino IDE / Thonny / PlatformIO.'
                        : 'If no COM port appears, install CP210x or CH340 drivers and close Arduino IDE, Thonny, or PlatformIO.'}
                    </div>
                  </div>
                </div>
              )}

              {platformTab === 'arduino' && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    fontSize: 12.5,
                    color: 'var(--text-secondary)',
                  }}
                >
                  <div>
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {isDe
                        ? '1. Serieller Monitor & C++ (.ino) Export aus Blöcken'
                        : '1. Serial Monitor & C++ (.ino) Export from Blocks'}
                    </strong>
                    <div style={{ marginTop: 2 }}>
                      {isDe
                        ? 'Wähle „Arduino Uno / Nano“ im Board-Menü. Blöcke und Regeln erzeugen automatisch fertigen Arduino-C++-Code (.ino) zum Flashen über die Arduino IDE.'
                        : 'Select "Arduino Uno / Nano" in the board menu. Blocks and Rules automatically generate Arduino C++ (.ino) code ready for Arduino IDE.'}
                    </div>
                  </div>
                  <div>
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {isDe
                        ? '2. Live-Steuerung über RoboBench_Bridge.ino'
                        : '2. Live Control via RoboBench_Bridge.ino'}
                    </strong>
                    <div style={{ marginTop: 2 }}>
                      {isDe
                        ? 'Für Live-Motor-, Servo-, I2C- und Sensor-Steuerung im Browser lade einmalig den kleinen Bridge-Sketch über die Arduino IDE auf deinen Arduino:'
                        : 'For live motor, servo, I2C, and sensor control directly in the browser, flash the lightweight bridge sketch once via Arduino IDE:'}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    style={{ alignSelf: 'flex-start' }}
                    onClick={handleDownloadBridge}
                  >
                    <Download size={12} />
                    <span>RoboBench_Bridge.ino</span>
                  </button>
                </div>
              )}
            </>
          )}

          {sectionTab === 'about' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="welcome-honest-box">
                <p className="welcome-lead" style={{ fontSize: 14 }}>
                  {t.welcome.greeting}
                </p>
                <p className="welcome-copy">{t.welcome.soloDevNote}</p>
                <div className="flex-row" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => {
                      onClose();
                      onStartTour();
                    }}
                  >
                    <Compass size={13} />
                    <span>{t.welcome.startTour}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      onClose();
                      onOpenWelcome();
                    }}
                  >
                    <Info size={13} />
                    <span>{t.app.welcomeMenuLabel}</span>
                  </button>
                  <a
                    className="btn btn-sm btn-ghost"
                    href={`${APP_CONFIG.repoUrl}/issues`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Bug size={13} />
                    <span>{t.welcome.reportIssue}</span>
                    <ExternalLink size={11} />
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          {debugContext.connectionState !== 'simulated' ? (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                onClose();
                onStartSimulate();
              }}
            >
              <Play size={12} />
              <span>{t.troubleshoot.useSimulator}</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex-row">
            <button type="button" className="btn" onClick={onClose}>
              {t.boards.close}
            </button>
            {webSerialAllowed && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  onClose();
                  onRetryConnect();
                }}
              >
                <Plug size={12} />
                <span>{t.troubleshoot.retryConnect}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
