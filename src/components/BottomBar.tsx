import React, { useEffect, useRef, useState } from 'react';
import { Bug, ChevronDown, ChevronUp, Send, Terminal } from 'lucide-react';
import { APP_CONFIG } from '../config/constants';
import { useI18n } from '../i18n';
import type { ConsoleEntry } from '../serial/types';
import type { LegalModalKind } from './LegalModal';

interface BottomBarProps {
  consoleOpen: boolean;
  onToggleConsole: () => void;
  consoleEntries: ConsoleEntry[];
  onClearConsole: () => void;
  isActive: boolean;
  onSendRepl: (line: string) => void;
  onOpenLegal: (kind: LegalModalKind) => void;
}

export const BottomBar: React.FC<BottomBarProps> = ({
  consoleOpen,
  onToggleConsole,
  consoleEntries,
  onClearConsole,
  isActive,
  onSendRepl,
  onOpenLegal,
}) => {
  const { locale, t } = useI18n();
  const [replInput, setReplInput] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);
  const latest = consoleEntries[consoleEntries.length - 1];

  useEffect(() => {
    if (consoleOpen) {
      endRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [consoleEntries, consoleOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replInput.trim() || !isActive) return;
    onSendRepl(replInput.trim());
    setReplInput('');
  };

  return (
    <div>
      {consoleOpen && (
        <div className="console-drawer">
          <div className="console-drawer-header">
            <span className="section-title" style={{ fontSize: 12 }}>
              <Terminal size={13} color="#60A5FA" />
              <span>{t.programming.consoleTitle}</span>
            </span>
            <div className="flex-row" style={{ gap: 6 }}>
              <button type="button" className="btn btn-sm btn-ghost" onClick={onClearConsole}>
                {t.programming.consoleClear}
              </button>
              <button
                type="button"
                className="btn btn-icon-sm btn-ghost"
                onClick={onToggleConsole}
                title={t.app.consoleCollapse}
                aria-label={t.app.consoleCollapse}
              >
                <ChevronDown size={13} />
              </button>
            </div>
          </div>

          <div className="console-log">
            {consoleEntries.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                {locale === 'de' ? 'Konsole ist leer.' : 'Console is empty.'}
              </div>
            ) : (
              consoleEntries.map((entry) => (
                <div key={entry.id} className={`console-line ${entry.kind}`}>
                  <span className="console-ts">{entry.ts}</span>
                  <span>{entry.text}</span>
                </div>
              ))
            )}
            <div ref={endRef} />
          </div>

          <form className="console-input-bar" onSubmit={handleSubmit}>
            <span className="mono" style={{ color: 'var(--accent-bright)', fontSize: 12 }}>
              &gt;&gt;&gt;
            </span>
            <input
              className="input-quiet mono"
              style={{ flex: 1 }}
              disabled={!isActive}
              value={replInput}
              onChange={(e) => setReplInput(e.target.value)}
              placeholder={t.programming.consolePlaceholder}
            />
            <button
              className="btn btn-sm btn-ghost"
              type="submit"
              disabled={!isActive || !replInput.trim()}
            >
              <Send size={11} />
              <span>{t.programming.send}</span>
            </button>
          </form>
        </div>
      )}

      <footer className="bottom-bar">
        <button
          type="button"
          className="repl-toggle-btn"
          data-tour="repl-bar"
          onClick={onToggleConsole}
          title={consoleOpen ? t.app.consoleCollapse : t.app.consoleExpand}
        >
          {consoleOpen ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
          <Terminal size={12} color="#60A5FA" />
          <span>{t.app.consoleCollapsed}</span>
          <span style={{ color: 'var(--border-strong)' }}>·</span>
          <span className="repl-preview-text">
            {latest ? latest.text : locale === 'de' ? 'Bereit' : 'Ready'}
          </span>
        </button>

        {/* Minimal footer: Report Bug + Privacy + Imprint & License (no email, no duplicate Star on GitHub) */}
        <div className="footer-links">
          <a
            className="footer-link"
            href={`${APP_CONFIG.repoUrl}/issues/new/choose`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Bug size={11} />
            <span>{t.legal.reportBugLink}</span>
          </a>
          <button type="button" className="footer-link" onClick={() => onOpenLegal('privacy')}>
            {t.legal.privacyLink}
          </button>
          <button type="button" className="footer-link" onClick={() => onOpenLegal('imprint')}>
            {t.legal.imprintLink}
          </button>
        </div>
      </footer>
    </div>
  );
};
