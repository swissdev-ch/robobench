import React, { useState } from 'react';
import { AlertTriangle, Check, ChevronDown, ChevronRight, Copy, X } from 'lucide-react';
import { useI18n } from '../i18n';

interface ErrorNoticeProps {
  summary: string;
  details?: string | null;
  tone?: 'danger' | 'warn';
  onDismiss?: () => void;
}

/**
 * Displays a concise human-readable error message by default and keeps
 * raw tracebacks or verbose API responses collapsed until clicked.
 */
export const ErrorNotice: React.FC<ErrorNoticeProps> = ({
  summary,
  details,
  tone = 'danger',
  onDismiss,
}) => {
  const { locale } = useI18n();
  const isDe = locale === 'de';
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const hasDetails = Boolean(details && details.trim() && details.trim() !== summary.trim());

  const handleCopy = async () => {
    const payload = details ? `${summary}\n\n${details}` : summary;
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore
    }
  };

  return (
    <div className={`error-notice ${tone === 'warn' ? 'warn' : ''}`} role="alert">
      <div className="error-notice-top">
        <div className="error-notice-summary">
          <AlertTriangle
            size={14}
            color={tone === 'warn' ? '#fcd34d' : '#fca5a5'}
            style={{ flexShrink: 0, marginTop: 2 }}
          />
          <span>{summary}</span>
        </div>

        <div className="flex-row" style={{ gap: 4, flexShrink: 0 }}>
          {hasDetails && (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              style={{ height: 24, padding: '0 7px', fontSize: 11.5 }}
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              <span>
                {expanded
                  ? isDe
                    ? 'Details ausblenden'
                    : 'Hide details'
                  : isDe
                    ? 'Details'
                    : 'Details'}
              </span>
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              className="btn btn-icon-sm btn-ghost"
              style={{ width: 24, height: 24 }}
              onClick={onDismiss}
              aria-label={isDe ? 'Schliessen' : 'Close'}
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {hasDetails && expanded && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <pre className="error-notice-details">{details}</pre>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              style={{ height: 23, fontSize: 11 }}
              onClick={() => void handleCopy()}
            >
              {copied ? <Check size={11} /> : <Copy size={11} />}
              <span>{copied ? (isDe ? 'Kopiert' : 'Copied') : isDe ? 'Details kopieren' : 'Copy details'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
