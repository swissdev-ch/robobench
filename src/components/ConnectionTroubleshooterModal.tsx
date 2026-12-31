import React from 'react';
import { AlertTriangle, ExternalLink, Play, Plug, Wrench, X } from 'lucide-react';
import { useI18n } from '../i18n';
import type { ClassifiedSerialError } from '../serial/webSerialTransport';

interface ConnectionTroubleshooterModalProps {
  open: boolean;
  lastError: ClassifiedSerialError | null;
  webSerialAllowed: boolean;
  onRetryConnect: () => void;
  onStartSimulate: () => void;
  onClose: () => void;
}

export const ConnectionTroubleshooterModal: React.FC<ConnectionTroubleshooterModalProps> = ({
  open,
  lastError,
  webSerialAllowed,
  onRetryConnect,
  onStartSimulate,
  onClose,
}) => {
  const { t } = useI18n();
  if (!open) return null;

  const diagnosisText =
    lastError?.code === 'port_busy'
      ? t.troubleshoot.errPortBusy
      : lastError?.code === 'repl_timeout'
        ? t.troubleshoot.errTimeout
        : lastError?.code === 'unsupported' || !webSerialAllowed
          ? t.troubleshoot.errUnsupported
          : lastError
            ? t.troubleshoot.errUnknown
            : null;

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="flex-row">
            <Wrench size={15} color="#60A5FA" />
            <strong>{t.troubleshoot.title}</strong>
          </div>
          <button className="btn btn-icon-sm btn-ghost" onClick={onClose} aria-label="Close">
            <X size={14} />
          </button>
        </div>

        <div className="modal-body">
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 12.5 }}>
            {t.troubleshoot.subtitle}
          </p>

          {diagnosisText && (
            <div className="notice-box warn" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div className="flex-row" style={{ fontWeight: 600 }}>
                <AlertTriangle size={14} style={{ flexShrink: 0 }} />
                <span>{diagnosisText}</span>
              </div>
              {lastError?.rawMessage && (
                <div className="mono" style={{ fontSize: 11, opacity: 0.85 }}>
                  {lastError.rawMessage}
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {t.troubleshoot.steps.map((step, idx) => (
              <div
                key={idx}
                style={{
                  paddingBottom: 10,
                  borderBottom: idx < t.troubleshoot.steps.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                }}
              >
                <div style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 3, color: 'var(--text-primary)' }}>
                  {step.heading}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {step.body}
                </div>
              </div>
            ))}
          </div>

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
