import React, { useEffect } from 'react';
import { Bug, Compass, Cpu, ExternalLink, X } from 'lucide-react';
import { APP_CONFIG } from '../config/constants';
import { useI18n } from '../i18n';

interface WelcomeModalProps {
  open: boolean;
  onStartTour: () => void;
  onClose: () => void;
}

export const WelcomeModal: React.FC<WelcomeModalProps> = ({ open, onStartTour, onClose }) => {
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const issuesUrl = `${APP_CONFIG.repoUrl}/issues`;

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="modal-box welcome-modal-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="flex-row">
            <Cpu size={16} color="#60A5FA" />
            <strong id="welcome-modal-title">{APP_CONFIG.appName}</strong>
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

        <div className="modal-body">
          <p className="welcome-lead">{t.welcome.greeting}</p>
          <p className="welcome-copy">{t.welcome.intro}</p>

          <div className="welcome-honest-box">
            <p className="welcome-copy" style={{ color: 'var(--text-primary)' }}>
              {t.welcome.soloDevNote}
            </p>
            <a
              className="btn btn-sm"
              style={{ alignSelf: 'flex-start' }}
              href={issuesUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Bug size={13} />
              <span>{t.welcome.reportIssue}</span>
              <ExternalLink size={11} />
            </a>
          </div>
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {t.welcome.continueWithoutTour}
          </button>
          <button type="button" className="btn btn-primary" onClick={onStartTour}>
            <Compass size={14} />
            <span>{t.welcome.startTour}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
