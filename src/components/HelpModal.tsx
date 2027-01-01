import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  OctagonX,
  Play,
  Plug,
  Wrench,
  X,
} from 'lucide-react';
import { testByokConnection, type RoboBenchDebugContext } from '../ai/byokClient';
import type { ByokSettings } from '../ai/providers';
import { useI18n } from '../i18n';
import { ARDUINO_BRIDGE_INO_SKETCH } from '../serial/arduinoBridgeTransport';
import type { ClassifiedSerialError } from '../serial/webSerialTransport';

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
  onRecordAiError: (msg: string | null) => void;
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
  onRecordAiError,
  onClose,
}) => {
  const { locale, t } = useI18n();
  const isDe = locale === 'de';
  const [platformTab, setPlatformTab] = useState<'pico' | 'esp' | 'arduino'>('pico');
  const [replPing, setReplPing] = useState<string | null>(null);
  const [apiPing, setApiPing] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleDownloadBridge = () => {
    const blob = new Blob([ARDUINO_BRIDGE_INO_SKETCH], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'RoboBench_Bridge.ino';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePing = async () => {
    setReplPing('...');
    try {
      const r = await onPingRepl();
      setReplPing(r.ok ? `OK · ${r.latencyMs} ms` : 'No reply');
    } catch (err) {
      setReplPing(`ERR: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleApiTest = async () => {
    setApiPing('...');
    try {
      const r = await testByokConnection(byokSettings);
      onRecordAiError(null);
      setApiPing(`OK · ${byokSettings.model} (${r.latencyMs} ms)`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onRecordAiError(msg);
      setApiPing(`ERR: ${msg}`);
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
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal-box" style={{ maxWidth: 740 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="flex-row">
            <Wrench size={15} color="#60A5FA" />
            <strong>{isDe ? 'Hilfe & Diagnose' : 'Help & Diagnostics'}</strong>
          </div>
          <button className="btn btn-icon-sm btn-ghost" onClick={onClose} aria-label="Close">
            <X size={14} />
          </button>
        </div>

        <div className="modal-body">
          {lastSerialError && (
            <div className="notice-box warn" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div className="flex-row" style={{ fontWeight: 600 }}>
                <AlertTriangle size={14} />
                <span>
                  {lastSerialError.code === 'port_busy'
                    ? t.troubleshoot.errPortBusy
                    : lastSerialError.code === 'repl_timeout'
                      ? t.troubleshoot.errTimeout
                      : t.troubleshoot.errUnknown}
                </span>
              </div>
              <div className="mono" style={{ fontSize: 11 }}>{lastSerialError.rawMessage}</div>
            </div>
          )}

          {/* Live Diagnostic Status & 1-Click Checks */}
          <div className="diag-grid">
            <div className="diag-cell">
              <span className="field-label">Web Serial</span>
              <span className={`status-tag ${webSerialAllowed ? 'confirmed' : 'unknown'}`}>
                <span className="status-tag-dot" />
                <span>{webSerialAllowed ? 'OK' : 'UNAVAILABLE'}</span>
              </span>
            </div>
            <div className="diag-cell">
              <span className="field-label">Board</span>
              <span className="mono" style={{ fontSize: 11 }}>{debugContext.board.id}</span>
            </div>
            <div className="diag-cell">
              <span className="field-label">BYOK AI</span>
              <span className={`status-tag ${hasByokKey ? 'confirmed' : 'unverified'}`}>
                <span className="status-tag-dot" />
                <span>{hasByokKey ? byokSettings.provider : 'NO KEY'}</span>
              </span>
            </div>
            <div className="diag-cell">
              <span className="field-label">Connection</span>
              <span className="mono" style={{ fontSize: 11 }}>{debugContext.connectionState.toUpperCase()}</span>
            </div>
          </div>

          <div className="flex-row" style={{ flexWrap: 'wrap', gap: 6 }}>
            <button className="btn btn-sm" disabled={!isActive} onClick={handlePing}>
              <Activity size={12} />
              <span>{isDe ? 'Device Ping' : 'Ping Device'}</span>
            </button>
            <button className="btn btn-sm" disabled={!hasByokKey} onClick={handleApiTest}>
              <KeyRound size={12} />
              <span>{isDe ? 'BYOK API testen' : 'Test BYOK API'}</span>
            </button>
            <button className="btn btn-sm btn-danger" disabled={!isActive} onClick={onForceInterrupt}>
              <OctagonX size={12} />
              <span>E-STOP / Ctrl-C</span>
            </button>
            <button className="btn btn-sm btn-ghost" onClick={handleCopyReport}>
              {copied ? <Check size={12} /> : <Copy size={12} />}
              <span>{copied ? (isDe ? 'Kopiert' : 'Copied') : (isDe ? 'Debug-Report' : 'Copy Report')}</span>
            </button>
          </div>

          {replPing && <div className="notice-box info mono" style={{ fontSize: 11.5 }}>Ping: {replPing}</div>}
          {apiPing && (
            <div className={`notice-box ${apiPing.startsWith('OK') ? 'info' : 'warn'} mono`} style={{ fontSize: 11.5 }}>
              BYOK: {apiPing}
            </div>
          )}

          {/* Platform-Specific Guides */}
          <div className="flex-between" style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
            <span className="section-title">{isDe ? 'Board-Anleitungen' : 'Board Guides'}</span>
            <div className="seg-toggle seg-toggle-sm">
              <button type="button" className={platformTab === 'pico' ? 'active' : ''} onClick={() => setPlatformTab('pico')}>
                Pico / RP2040
              </button>
              <button type="button" className={platformTab === 'esp' ? 'active' : ''} onClick={() => setPlatformTab('esp')}>
                ESP32 / ESP8266
              </button>
              <button type="button" className={platformTab === 'arduino' ? 'active' : ''} onClick={() => setPlatformTab('arduino')}>
                Arduino
              </button>
            </div>
          </div>

          {platformTab === 'pico' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {t.troubleshoot.steps.map((s, i) => (
                <div key={i}>
                  <div style={{ fontWeight: 600, fontSize: 12 }}>{s.heading}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{s.body}</div>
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
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12, color: 'var(--text-secondary)' }}>
              <div>
                <strong style={{ color: 'var(--text-primary)' }}>
                  {isDe ? '1. MicroPython auf ESP32 / ESP32-S3 / ESP8266' : '1. MicroPython on ESP32 / ESP32-S3 / ESP8266'}
                </strong>
                <div>
                  {isDe
                    ? 'Wähle oben im Board-Menü ESP32 DevKit, ESP32-S3 oder ESP8266 NodeMCU. RoboBench nutzt direkt Web Serial (115200 Baud) ohne Reset-Puls und passt PWM (16-Bit / 10-Bit) sowie ESP32-ADC (ATTN_11DB) automatisch an.'
                    : 'Select ESP32 DevKit, ESP32-S3, or ESP8266 NodeMCU in the board selector. RoboBench connects at 115200 baud without triggering bootloader reset and automatically adapts PWM (16-bit / 10-bit) and ESP32 ADC (ATTN_11DB).'}
                </div>
              </div>
              <div>
                <strong style={{ color: 'var(--text-primary)' }}>
                  {isDe ? '2. USB-Treiber (CP2102 / CH340)' : '2. USB-UART Drivers (CP2102 / CH340)'}
                </strong>
                <div>
                  {isDe
                    ? 'Falls kein COM-Port erscheint, installiere den CP210x- oder CH340-Treiber und schliesse Arduino IDE / Thonny / PlatformIO.'
                    : 'If no COM port appears, install CP210x or CH340 drivers and close Arduino IDE / Thonny / PlatformIO.'}
                </div>
              </div>
            </div>
          )}

          {platformTab === 'arduino' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12, color: 'var(--text-secondary)' }}>
              <div>
                <strong style={{ color: 'var(--text-primary)' }}>
                  {isDe ? '1. Serieller Monitor & C++ (.ino) Export aus Blöcken' : '1. Serial Monitor & C++ (.ino) Export from Blocks'}
                </strong>
                <div>
                  {isDe
                    ? 'Wähle „Arduino Uno / Nano“ im Board-Menü. Blöcke (Scratch) und Regeln erzeugen automatisch fertigen Arduino-C++-Code (.ino) zum Herunterladen und Flashen via Arduino IDE.'
                    : 'Select "Arduino Uno / Nano" in the board selector. Scratch Blocks and Rules automatically compile to ready-to-flash Arduino C++ (.ino) code.'}
                </div>
              </div>
              <div>
                <strong style={{ color: 'var(--text-primary)' }}>
                  {isDe ? '2. Live-Steuerung über RoboBench_Bridge.ino' : '2. Live Pin/Motor/Servo Control via RoboBench_Bridge.ino'}
                </strong>
                <div>
                  {isDe
                    ? 'Für Live-Motor-, Servo-, I2C- und Sensor-Steuerung im Browser lade einmalig den kleinen Bridge-Sketch über die Arduino IDE auf deinen Arduino:'
                    : 'For live motor, servo, I2C, and sensor control directly in the browser, flash the lightweight bridge sketch once via Arduino IDE:'}
                </div>
              </div>
              <button className="btn btn-sm btn-primary" style={{ alignSelf: 'flex-start' }} onClick={handleDownloadBridge}>
                <Download size={12} />
                <span>Download RoboBench_Bridge.ino</span>
              </button>
            </div>
          )}
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <button
            className="btn btn-ghost"
            onClick={() => {
              onClose();
              onStartSimulate();
            }}
          >
            <Play size={12} />
            <span>{t.troubleshoot.useSimulator}</span>
          </button>

          <div className="flex-row">
            <button className="btn" onClick={onClose}>
              {t.boards.close}
            </button>
            {webSerialAllowed && (
              <button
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
