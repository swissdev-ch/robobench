import React, { useEffect, useLayoutEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import { useI18n } from '../i18n';

export interface TourStepDef {
  selector: string;
  title: string;
  description: string;
}

interface GuidedTourProps {
  open: boolean;
  steps: TourStepDef[];
  onClose: () => void;
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const GuidedTour: React.FC<GuidedTourProps> = ({ open, steps, onClose }) => {
  const { t } = useI18n();
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);

  useEffect(() => {
    if (open) setStepIdx(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setStepIdx((prev) => (prev < steps.length - 1 ? prev + 1 : prev));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setStepIdx((prev) => (prev > 0 ? prev - 1 : prev));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, steps.length, onClose]);

  useLayoutEffect(() => {
    if (!open) return;
    const current = steps[stepIdx];
    if (!current) return;

    const measure = () => {
      const el = document.querySelector(current.selector);
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      const pad = 4;
      setRect({
        top: Math.max(4, r.top - pad),
        left: Math.max(4, r.left - pad),
        width: Math.min(window.innerWidth - 8, r.width + pad * 2),
        height: Math.min(window.innerHeight - 8, r.height + pad * 2),
      });
    };

    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, stepIdx, steps]);

  if (!open || steps.length === 0) return null;

  const step = steps[stepIdx] ?? steps[0]!;
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === steps.length - 1;

  // Compute safe popover card position near spotlight
  const cardWidth = Math.min(360, window.innerWidth - 24);
  const estimatedHeight = 195;
  let cardTop = Math.round((window.innerHeight - estimatedHeight) / 2);
  let cardLeft = Math.round((window.innerWidth - cardWidth) / 2);

  if (rect) {
    const spaceBelow = window.innerHeight - (rect.top + rect.height);
    const spaceAbove = rect.top;
    const spaceRight = window.innerWidth - (rect.left + rect.width);

    if (spaceBelow >= estimatedHeight + 16) {
      cardTop = rect.top + rect.height + 12;
      cardLeft = Math.min(Math.max(12, rect.left), window.innerWidth - cardWidth - 12);
    } else if (spaceAbove >= estimatedHeight + 16) {
      cardTop = Math.max(12, rect.top - estimatedHeight - 12);
      cardLeft = Math.min(Math.max(12, rect.left), window.innerWidth - cardWidth - 12);
    } else if (spaceRight >= cardWidth + 16) {
      cardTop = Math.min(Math.max(12, rect.top), window.innerHeight - estimatedHeight - 12);
      cardLeft = rect.left + rect.width + 12;
    } else {
      cardTop = Math.max(12, Math.min(window.innerHeight - estimatedHeight - 12, rect.top + 16));
      cardLeft = Math.max(12, rect.left - cardWidth - 12);
      if (cardLeft < 12) {
        cardLeft = Math.round((window.innerWidth - cardWidth) / 2);
      }
    }
  }

  return (
    <div className="tour-backdrop" role="dialog" aria-modal="true" aria-label={t.tour.dialogLabel}>
      {rect ? (
        <div
          className="tour-spotlight"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          }}
        />
      ) : (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(6, 8, 12, 0.72)',
            pointerEvents: 'none',
          }}
        />
      )}

      <div
        className="tour-card"
        style={{
          top: cardTop,
          left: cardLeft,
        }}
      >
        <div className="tour-card-header">
          <span className="tour-step-pill">
            {t.tour.stepCounter} {stepIdx + 1} / {steps.length}
          </span>
          <button
            type="button"
            className="btn btn-icon-sm btn-ghost"
            onClick={onClose}
            aria-label={t.tour.cancel}
            title={`${t.tour.cancel} (ESC)`}
          >
            <X size={13} />
          </button>
        </div>

        <div className="tour-card-body">
          <h3 className="tour-card-title">{step.title}</h3>
          <p className="tour-card-desc">{step.description}</p>
        </div>

        <div className="tour-card-footer">
          <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>
            {t.tour.cancel}
          </button>

          <div className="flex-row" style={{ gap: 6 }}>
            {!isFirst && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setStepIdx((prev) => Math.max(0, prev - 1))}
              >
                <ArrowLeft size={12} />
                <span>{t.tour.back}</span>
              </button>
            )}

            {isLast ? (
              <button type="button" className="btn btn-sm btn-primary" onClick={onClose}>
                <Check size={12} />
                <span>{t.tour.finish}</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => setStepIdx((prev) => Math.min(steps.length - 1, prev + 1))}
              >
                <span>{t.tour.next}</span>
                <ArrowRight size={12} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
