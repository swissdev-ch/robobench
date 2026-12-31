import React from 'react';
import { Github, Mail } from 'lucide-react';
import { APP_CONFIG } from '../config/constants';
import { useI18n } from '../i18n';
import type { LegalModalKind } from './LegalModal';

interface FooterProps {
  onOpenLegal: (kind: LegalModalKind) => void;
}

export const Footer: React.FC<FooterProps> = ({ onOpenLegal }) => {
  const { t } = useI18n();

  return (
    <footer className="app-footer">
      <div className="footer-links">
        <span className="mono">
          {APP_CONFIG.appName} · {APP_CONFIG.contactBrand}
        </span>
        <span>·</span>
        <span className="mono">{APP_CONFIG.licenseName}</span>
        <span>·</span>
        <a className="footer-link mono" href={`mailto:${APP_CONFIG.contactEmail}`}>
          <Mail size={11} />
          <span>{APP_CONFIG.contactEmail}</span>
        </a>
      </div>

      <div className="footer-links">
        <button className="footer-link" onClick={() => onOpenLegal('privacy')}>
          {t.legal.privacyLink}
        </button>
        <button className="footer-link" onClick={() => onOpenLegal('imprint')}>
          {t.legal.imprintLink}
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
    </footer>
  );
};
