import React from 'react';
import { ArrowRight, Cpu, Github, Play, Shield } from 'lucide-react';
import { APP_CONFIG } from '../config/constants';
import { useI18n } from '../i18n';
import type { LegalModalKind } from './LegalModal';
import { OverviewContent } from './OverviewContent';

interface EntryGateProps {
  onOpenWorkbench: (startSimulated?: boolean) => void;
  onOpenLegal: (kind: LegalModalKind) => void;
}

export const EntryGate: React.FC<EntryGateProps> = ({ onOpenWorkbench, onOpenLegal }) => {
  const { locale, setLocale, t } = useI18n();

  return (
    <div className="entry-gate-shell">
      <header className="topbar">
        <div className="topbar-group">
          <div className="brand-mark">
            <Cpu size={15} color="#3B82F6" />
            <span>{APP_CONFIG.appName}</span>
          </div>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            v{APP_CONFIG.version}
          </span>
        </div>

        <div className="topbar-group">
          <div className="seg-toggle seg-toggle-sm" role="group" aria-label="Language">
            <button
              type="button"
              className={locale === 'de' ? 'active' : ''}
              onClick={() => setLocale('de')}
            >
              DE
            </button>
            <button
              type="button"
              className={locale === 'en' ? 'active' : ''}
              onClick={() => setLocale('en')}
            >
              EN
            </button>
          </div>
          <a
            className="btn btn-sm btn-ghost"
            href={APP_CONFIG.repoUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Github size={13} />
            <span>{t.app.starOnGithub}</span>
          </a>
        </div>
      </header>

      <main className="entry-gate-main">
        <div className="entry-gate-inner">
          <div className="entry-header">
            <div>
              <h1 className="entry-title">{APP_CONFIG.appName}</h1>
              <p className="entry-subtitle">{t.app.entryTagline}</p>
            </div>
            <div className="flex-row" style={{ gap: 10 }}>
              <button className="btn btn-lg btn-primary" onClick={() => onOpenWorkbench(false)}>
                <span>{t.app.openWorkbench}</span>
                <ArrowRight size={15} />
              </button>
            </div>
          </div>

          <OverviewContent />

          <div className="entry-cta-row">
            <button className="btn btn-ghost" onClick={() => onOpenWorkbench(true)}>
              <Play size={13} />
              <span>{t.app.openSimulated}</span>
            </button>

            <div className="footer-links">
              <button className="footer-link" onClick={() => onOpenLegal('privacy')}>
                <Shield size={11} />
                <span>{t.legal.privacyLink}</span>
              </button>
              <button className="footer-link" onClick={() => onOpenLegal('imprint')}>
                <span>{t.legal.imprintLink}</span>
              </button>
              <a
                className="footer-link"
                href={APP_CONFIG.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Github size={11} />
                <span>{t.app.starOnGithub}</span>
              </a>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
