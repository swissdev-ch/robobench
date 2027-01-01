import React, { useEffect } from 'react';
import { ArrowLeft, Smartphone, X } from 'lucide-react';
import { useI18n } from '../i18n';

interface MobileNoticeModalProps {
  open: boolean;
  onBackToStart: () => void;
  onContinue: () => void;
}

export const MobileNoticeModal: React.FC<MobileNoticeModalProps> = ({
  open,
  onBackToStart,
  onContinue,
}) => {
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onContinue();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onContinue]);

  if (!open) return null;

  return (
    <div className="overlay" onClick={onContinue}>
      <div
        className="modal-box"
        style={{ maxWidth: 440 }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="mobile-notice-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="flex-row">
            <Smartphone size={16} color="#F59E0B" />
            <strong id="mobile-notice-title">{t.mobile.title}</strong>
          </div>
          <button
            type="button"
            className="btn btn-icon-sm btn-ghost"
            onClick={onContinue}
            aria-label={t.boards.close}
          >
            <X size={14} />
          </button>
        </div>

        <div className="modal-body">
          <p className="welcome-copy" style={{ color: 'var(--text-primary)' }}>
            {t.mobile.body}
          </p>
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" onClick={onBackToStart}>
            <ArrowLeft size={13} />
            <span>{t.mobile.backToStart}</span>
          </button>
          <button type="button" className="btn btn-ghost" onClick={onContinue}>
            {t.mobile.continueAnyway}
          </button>
        </div>
      </div>
    </div>
  );
};
