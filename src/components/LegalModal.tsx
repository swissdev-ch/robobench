import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { APP_CONFIG } from '../config/constants';
import { useI18n } from '../i18n';

export type LegalModalKind = 'privacy' | 'imprint' | null;

interface LegalModalProps {
  kind: LegalModalKind;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({ kind, onClose }) => {
  const { t } = useI18n();

  useEffect(() => {
    if (!kind) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [kind, onClose]);

  if (!kind) return null;

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="modal-box"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <strong>{kind === 'privacy' ? t.legal.privacyTitle : t.legal.imprintTitle}</strong>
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
          {kind === 'privacy' ? (
            t.legal.privacySections.map((sec, idx) => (
              <div key={idx}>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>{sec.heading}</div>
                <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 12.5 }}>
                  {sec.body}
                </p>
              </div>
            ))
          ) : (
            <>
              <table className="data-table">
                <tbody>
                  <tr>
                    <td style={{ width: 170, color: 'var(--text-muted)' }}>
                      {t.legal.imprintOperator}
                    </td>
                    <td>{APP_CONFIG.contactBrand}</td>
                  </tr>
                  <tr>
                    <td style={{ color: 'var(--text-muted)' }}>{t.legal.imprintContact}</td>
                    <td className="mono">
                      <a
                        href={`mailto:${APP_CONFIG.contactEmail}`}
                        style={{ color: 'var(--accent-bright)' }}
                      >
                        {APP_CONFIG.contactEmail}
                      </a>
                    </td>
                  </tr>
                  <tr>
                    <td style={{ color: 'var(--text-muted)' }}>{t.legal.imprintRepo}</td>
                    <td className="mono">
                      <a
                        href={APP_CONFIG.repoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: 'var(--accent-bright)' }}
                      >
                        {APP_CONFIG.repoUrl}
                      </a>
                    </td>
                  </tr>
                </tbody>
              </table>

              <div>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>
                  {t.legal.imprintLicenseHeading}
                </div>
                <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 12.5 }}>
                  {t.legal.imprintLicenseBody}
                </p>
              </div>

              <div className="notice-box warn">
                <div style={{ fontWeight: 600, marginBottom: 4 }}>
                  {t.legal.imprintDisclaimerHeading}
                </div>
                <div>{t.legal.imprintDisclaimerBody}</div>
              </div>
            </>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            {t.boards.close}
          </button>
        </div>
      </div>
    </div>
  );
};
