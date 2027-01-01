import React from 'react';
import {
  ArrowRight,
  Blocks,
  Camera,
  Compass,
  Cpu,
  Radar,
} from 'lucide-react';
import { useI18n } from '../i18n';

interface OverviewContentProps {
  onSelectFeature?: (target: 'hardware' | 'scan' | 'code') => void;
  onStartTour?: () => void;
}

export const OverviewContent: React.FC<OverviewContentProps> = ({
  onSelectFeature,
  onStartTour,
}) => {
  const { locale, t } = useI18n();
  const isDe = locale === 'de';

  const items: Array<{
    key: string;
    target: 'hardware' | 'scan' | 'code';
    icon: React.ReactNode;
    title: string;
    desc: string;
    action: string;
  }> = [
    {
      key: 'parts',
      target: 'hardware',
      icon: <Cpu size={15} />,
      title: t.app.capPartsTitle,
      desc: t.app.capPartsDesc,
      action: isDe ? 'Hardware öffnen' : 'Open Hardware',
    },
    {
      key: 'scan',
      target: 'scan',
      icon: <Radar size={15} />,
      title: t.app.capScanTitle,
      desc: t.app.capScanDesc,
      action: isDe ? 'Auto-Scan öffnen' : 'Open Auto-Scan',
    },
    {
      key: 'code',
      target: 'code',
      icon: <Blocks size={15} />,
      title: t.app.capRulesTitle,
      desc: t.app.capRulesDesc,
      action: isDe ? 'Blöcke & Code öffnen' : 'Open Blocks & Code',
    },
    {
      key: 'ai',
      target: 'scan',
      icon: <Camera size={15} />,
      title: t.app.capAiTitle,
      desc: t.app.capAiDesc,
      action: isDe ? 'Foto-Entwurf öffnen' : 'Open Photo Draft',
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="overview-grid">
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            className="overview-card"
            onClick={() => onSelectFeature?.(item.target)}
          >
            <div className="overview-card-head">
              <div className="flex-row" style={{ gap: 10 }}>
                <span className="overview-card-icon">{item.icon}</span>
                <span className="overview-card-title">{item.title}</span>
              </div>
            </div>
            <p className="overview-card-desc">{item.desc}</p>
            {onSelectFeature && (
              <span className="overview-card-foot">
                <span>{item.action}</span>
                <ArrowRight size={13} />
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="overview-boards-note">
        <div className="flex-between" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: 13 }}>
              {isDe ? 'Neu bei RoboBench?' : 'New to RoboBench?'}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              {isDe
                ? 'Starte die kurze Tour durch die Oberfläche oder probiere oben rechts „Simulieren“ ohne Board.'
                : 'Take a short interactive tour of the workspace, or click "Simulate" in the top bar to test without a board.'}
            </div>
          </div>
          {onStartTour && (
            <button type="button" className="btn btn-sm" onClick={onStartTour}>
              <Compass size={13} />
              <span>{t.welcome.startTour}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
