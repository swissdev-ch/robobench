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
    <div className="app-shell" style={{ overflowY: 'auto' }}>
      <header className="topbar">
        <div className="topbar-group">
          <div className="brand-mark">
            <Cpu size={16} color="#3B82F6" />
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
            <Github size={14} />
            <span>{t.app.starOnGithub}</span>
          </a>
        </div>
      </header>

      <main className="stage-scroll">
        <div className="stage-container" style={{ paddingTop: 18 }}>
          <div className="part-stage-header">
            <div>
              <h1 className="part-stage-title" style={{ margin: 0, fontSize: 24 }}>
                {APP_CONFIG.appName}
              </h1>
              <p className="part-stage-sub" style={{ maxWidth: 600 }}>
                {t.app.entryTagline}
              </p>
            </div>
            <div className="flex-row" style={{ gap: 10 }}>
              <button
                type="button"
                className="btn"
                onClick={() => onOpenWorkbench(true)}
              >
                <Play size={13} />
                <span>{t.app.openSimulated}</span>
              </button>
              <button
                type="button"
                className="btn btn-lg btn-primary"
                onClick={() => onOpenWorkbench(false)}
              >
                <span>{t.app.openWorkbench}</span>
                <ArrowRight size={15} />
              </button>
            </div>
          </div>

          <OverviewContent />

          <div className="flex-between" style={{ paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {APP_CONFIG.contactBrand} · {APP_CONFIG.licenseName}
            </span>
            <div className="footer-links">
              <button type="button" className="footer-link" onClick={() => onOpenLegal('privacy')}>
                <Shield size={11} />
                <span>{t.legal.privacyLink}</span>
              </button>
              <button type="button" className="footer-link" onClick={() => onOpenLegal('imprint')}>
                <span>{t.legal.imprintLink}</span>
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
