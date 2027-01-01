import React from 'react';
import { ArrowRight, Bug, Cpu, Download, Github, Play } from 'lucide-react';
import { APP_CONFIG } from '../config/constants';
import { useI18n } from '../i18n';
import { usePwaInstall } from '../pwa/usePwaInstall';
import type { LegalModalKind } from './LegalModal';
import { OverviewContent } from './OverviewContent';

interface EntryGateProps {
  onOpenWorkbench: (startSimulated?: boolean) => void;
  onOpenLegal: (kind: LegalModalKind) => void;
}

export const EntryGate: React.FC<EntryGateProps> = ({ onOpenWorkbench, onOpenLegal }) => {
  const { locale, setLocale, t } = useI18n();
  const { canInstall, promptInstall } = usePwaInstall();
  const isDe = locale === 'de';

  return (
    <div className="start-page-shell">
      <header className="start-page-topbar">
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
            className="btn btn-ghost"
            href={APP_CONFIG.repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            title={t.app.starOnGithub}
            aria-label={t.app.starOnGithub}
          >
            <Github size={14} />
            <span className="start-gh-label">{t.app.starOnGithub}</span>
          </a>
        </div>
      </header>

      <main className="start-page-main">
        <div className="start-page-inner">
          <section className="start-hero">
            <div className="start-hero-copy">
              <h1 className="start-hero-title">{APP_CONFIG.appName}</h1>
              <p className="start-hero-desc">{t.app.entryTagline}</p>
              <div className="start-board-chips">
                <span>Cytron Robo Pico</span>
                <span>Raspberry Pi Pico</span>
                <span>ESP32 / ESP8266</span>
                <span>Arduino</span>
              </div>
            </div>

            <div className="start-hero-actions">
              <button
                type="button"
                className="btn btn-lg btn-primary"
                onClick={() => onOpenWorkbench(false)}
              >
                <span>{t.app.openWorkbench}</span>
                <ArrowRight size={15} />
              </button>
              <button
                type="button"
                className="btn btn-lg"
                onClick={() => onOpenWorkbench(true)}
              >
                <Play size={14} />
                <span>{t.app.openSimulated}</span>
              </button>
              {canInstall && (
                <button
                  type="button"
                  className="btn btn-lg btn-ghost"
                  onClick={() => void promptInstall()}
                >
                  <Download size={14} />
                  <span>{isDe ? 'Als App installieren' : 'Install App'}</span>
                </button>
              )}
            </div>
          </section>

          <OverviewContent />

          <div className="welcome-honest-box">
            <p className="welcome-copy" style={{ color: 'var(--text-primary)' }}>
              {t.welcome.soloDevNote}
            </p>
            <p className="welcome-copy" style={{ fontSize: 12 }}>
              {isDe
                ? 'Tipp: Für die direkte USB-Verbindung (Web Serial) wird ein Desktop-Browser wie Chrome oder Edge empfohlen.'
                : 'Tip: Direct USB hardware connections (Web Serial) require a desktop Chromium browser such as Chrome or Edge.'}
            </p>
          </div>

          <footer className="start-page-footer">
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {APP_CONFIG.appName} v{APP_CONFIG.version} · {APP_CONFIG.contactBrand} · {APP_CONFIG.licenseName}
            </span>
            <div className="footer-links" style={{ flexWrap: 'wrap' }}>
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
      </main>
    </div>
  );
};
