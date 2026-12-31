import React from 'react';
import { useI18n } from '../i18n';

interface OverviewContentProps {
  onSelectFeature?: (target: 'hardware' | 'scan' | 'code') => void;
}

export const OverviewContent: React.FC<OverviewContentProps> = ({ onSelectFeature }) => {
  const { t } = useI18n();

  return (
    <div className="overview-grid">
      {/* 1. Auto-Scan & Live Telemetry */}
      <div
        className="overview-cell"
        style={onSelectFeature ? { cursor: 'pointer' } : undefined}
        onClick={() => onSelectFeature?.('scan')}
      >
        <div className="overview-cell-head">
          <span className="overview-cell-title">{t.app.capScanTitle}</span>
          <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
            RAW REPL · I2C · ADC
          </span>
        </div>

        <svg viewBox="0 0 380 92" className="overview-svg" role="img" aria-label={t.app.capScanTitle}>
          {/* Animated bus scan pulse */}
          <line x1="16" y1="26" x2="210" y2="26" stroke="#1E2530" strokeWidth="1" />
          <rect
            x="16"
            y="22"
            width="24"
            height="8"
            fill="rgba(59, 130, 246, 0.25)"
            stroke="#3B82F6"
            strokeWidth="1"
            style={{ animation: 'scanSweep 3.2s ease-in-out infinite' }}
          />
          <text x="16" y="16" fill="#5C6777" fontSize="8.5" fontFamily="var(--font-mono)">
            SOFTI2C SCAN · GP6/GP26
          </text>
          <text x="16" y="50" fill="#86EFAC" fontSize="9.5" fontFamily="var(--font-mono)">
            0x10 VEML6040 · CONFIRMED
          </text>
          <text x="16" y="68" fill="#FCD34D" fontSize="9.5" fontFamily="var(--font-mono)">
            0x42 UNKNOWN  · PROBE REGS
          </text>

          {/* ADC Delta bars */}
          <line x1="234" y1="12" x2="234" y2="80" stroke="#1E2530" />
          <text x="248" y="20" fill="#5C6777" fontSize="8.5" fontFamily="var(--font-mono)">
            GPIO/ADC DELTA
          </text>
          {[
            { pin: 'GP27', w: 74, col: '#22C55E', y: 32, pulse: true },
            { pin: 'GP26', w: 32, col: '#3B82F6', y: 50, pulse: false },
            { pin: 'GP28', w: 14, col: '#2C3545', y: 68, pulse: false },
          ].map((b) => (
            <g key={b.pin}>
              <text x="248" y={b.y + 7} fill="#929FAE" fontSize="8.5" fontFamily="var(--font-mono)">
                {b.pin}
              </text>
              <rect x="282" y={b.y} width="82" height="7" fill="#0A0D12" stroke="#1E2530" />
              <rect
                x="282"
                y={b.y}
                width={b.w}
                height="7"
                fill={b.col}
                className={b.pulse ? 'pulse-active' : undefined}
              />
            </g>
          ))}
        </svg>

        <p className="overview-cell-desc">{t.app.capScanDesc}</p>
      </div>

      {/* 2. Realistic Parts & Motion */}
      <div
        className="overview-cell"
        style={onSelectFeature ? { cursor: 'pointer' } : undefined}
        onClick={() => onSelectFeature?.('hardware')}
      >
        <div className="overview-cell-head">
          <span className="overview-cell-title">{t.app.capPartsTitle}</span>
          <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
            M1 · S4 · HC-SR04 · RGB
          </span>
        </div>

        <svg viewBox="0 0 380 92" className="overview-svg" role="img" aria-label={t.app.capPartsTitle}>
          {/* Mini Gearmotor + Spinning Hub */}
          <rect x="18" y="34" width="38" height="24" rx="1" fill="#12171F" stroke="#2C3545" />
          <rect x="56" y="36" width="14" height="20" fill="#1A222E" stroke="#3B4758" />
          <line x1="70" y1="46" x2="82" y2="46" stroke="#929FAE" strokeWidth="3" />
          <g style={{ transformOrigin: '96px 46px', animation: 'rotorSpinCw 2.6s linear infinite' }}>
            <circle cx="96" cy="46" r="16" fill="#0A0D12" stroke="#3B82F6" strokeWidth="1.5" />
            <line x1="96" y1="30" x2="96" y2="62" stroke="#60A5FA" strokeWidth="1.4" />
            <line x1="80" y1="46" x2="112" y2="46" stroke="#60A5FA" strokeWidth="1.4" />
            <circle cx="96" cy="46" r="3" fill="#E6EBF2" />
          </g>
          <text x="58" y="80" textAnchor="middle" fill="#5C6777" fontSize="8" fontFamily="var(--font-mono)">
            M1 +65%
          </text>

          {/* Divider */}
          <line x1="134" y1="14" x2="134" y2="78" stroke="#1E2530" />

          {/* Mini Sweeping Servo Horn */}
          <rect x="166" y="54" width="44" height="22" rx="1" fill="#12171F" stroke="#2C3545" />
          <path d="M 156 54 A 32 32 0 0 1 220 54" fill="none" stroke="#1E2530" strokeWidth="1" />
          <g style={{ transformOrigin: '188px 54px', animation: 'servoDemoSweep 3.4s ease-in-out infinite' }}>
            <path d="M 184 54 L 186 24 L 190 24 L 192 54 Z" fill="#12171F" stroke="#60A5FA" strokeWidth="1.3" />
            <circle cx="188" cy="54" r="4" fill="#0A0D12" stroke="#E6EBF2" />
          </g>
          <text x="188" y="86" textAnchor="middle" fill="#5C6777" fontSize="8" fontFamily="var(--font-mono)">
            S4 0°–180°
          </text>

          {/* Divider */}
          <line x1="242" y1="14" x2="242" y2="78" stroke="#1E2530" />

          {/* Mini Ultrasonic Beam */}
          <rect x="256" y="24" width="16" height="44" rx="1" fill="#12171F" stroke="#2C3545" />
          <circle cx="264" cy="36" r="4.5" fill="#000" stroke="#647080" />
          <circle cx="264" cy="56" r="4.5" fill="#000" stroke="#647080" />
          <polygon points="272,38 352,20 352,72 272,54" fill="rgba(59,130,246,0.1)" stroke="#3B82F6" strokeWidth="1" />
          <line x1="352" y1="18" x2="352" y2="74" stroke="#E6EBF2" strokeWidth="2" />
          <text x="314" y="84" textAnchor="middle" fill="#5C6777" fontSize="8" fontFamily="var(--font-mono)">
            18.4 cm
          </text>
        </svg>

        <p className="overview-cell-desc">{t.app.capPartsDesc}</p>
      </div>

      {/* 3. Visual Rules & MicroPython */}
      <div
        className="overview-cell"
        style={onSelectFeature ? { cursor: 'pointer' } : undefined}
        onClick={() => onSelectFeature?.('code')}
      >
        <div className="overview-cell-head">
          <span className="overview-cell-title">{t.app.capRulesTitle}</span>
          <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
            RULES → MAIN.PY
          </span>
        </div>

        <svg viewBox="0 0 380 92" className="overview-svg" role="img" aria-label={t.app.capRulesTitle}>
          {/* Rule strip */}
          <rect x="14" y="16" width="154" height="60" fill="#0A0D12" stroke="#1E2530" />
          <rect x="14" y="16" width="2" height="60" fill="#3B82F6" />
          <text x="24" y="34" fill="#60A5FA" fontSize="8.5" fontFamily="var(--font-mono)" fontWeight="600">
            IF   dist_cm &lt; 20
          </text>
          <text x="24" y="50" fill="#E6EBF2" fontSize="8.5" fontFamily="var(--font-mono)">
            THEN M1 = +65%
          </text>
          <text x="24" y="66" fill="#5C6777" fontSize="8.5" fontFamily="var(--font-mono)">
            ELSE M1 = 0%
          </text>

          {/* Arrow */}
          <line x1="174" y1="46" x2="198" y2="46" stroke="#3B82F6" strokeWidth="1.2" />
          <polyline points="193,42 199,46 193,50" fill="none" stroke="#3B82F6" strokeWidth="1.2" />

          {/* MicroPython output */}
          <rect x="206" y="16" width="160" height="60" fill="#0A0D12" stroke="#1E2530" />
          <text x="216" y="33" fill="#929FAE" fontSize="8.5" fontFamily="var(--font-mono)">
            if dist_cm &lt; 20:
          </text>
          <text x="216" y="48" fill="#86EFAC" fontSize="8.5" fontFamily="var(--font-mono)">
            {'  '}set_motor(m1, 65)
          </text>
          <text x="216" y="64" fill="#5C6777" fontSize="8.5" fontFamily="var(--font-mono)">
            else: set_motor(m1, 0)
          </text>
        </svg>

        <p className="overview-cell-desc">{t.app.capRulesDesc}</p>
      </div>

      {/* 4. Photo + BYOK AI Fallback */}
      <div
        className="overview-cell"
        style={onSelectFeature ? { cursor: 'pointer' } : undefined}
        onClick={() => onSelectFeature?.('scan')}
      >
        <div className="overview-cell-head">
          <span className="overview-cell-title">{t.app.capAiTitle}</span>
          <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
            BYOK · SESSIONSTORAGE
          </span>
        </div>

        <svg viewBox="0 0 380 92" className="overview-svg" role="img" aria-label={t.app.capAiTitle}>
          {/* Photo Frame */}
          <rect x="16" y="16" width="96" height="60" fill="#0A0D12" stroke="#1E2530" />
          <rect x="26" y="26" width="44" height="30" fill="#12171F" stroke="#2C3545" />
          <path d="M 70 36 C 84 36 84 52 98 52" fill="none" stroke="#F59E0B" strokeWidth="1.2" />
          <path d="M 70 46 C 84 46 86 30 98 30" fill="none" stroke="#3B82F6" strokeWidth="1.2" />
          <text x="64" y="69" textAnchor="middle" fill="#5C6777" fontSize="7.5" fontFamily="var(--font-mono)">
            WIRING.JPG
          </text>

          <line x1="118" y1="46" x2="140" y2="46" stroke="#2C3545" strokeWidth="1.2" />
          <polyline points="135,42 141,46 135,50" fill="none" stroke="#2C3545" strokeWidth="1.2" />

          {/* Unverified Draft Rows */}
          <rect x="148" y="16" width="218" height="60" fill="#0A0D12" stroke="#1E2530" />
          <circle cx="160" cy="33" r="3" fill="#F59E0B" />
          <text x="170" y="36" fill="#E6EBF2" fontSize="8.5" fontFamily="var(--font-mono)">
            GP6/26 · VEML6040
          </text>
          <text x="356" y="36" textAnchor="end" fill="#FCD34D" fontSize="8" fontFamily="var(--font-mono)">
            UNVERIFIED
          </text>

          <circle cx="160" cy="56" r="3" fill="#F59E0B" />
          <text x="170" y="59" fill="#E6EBF2" fontSize="8.5" fontFamily="var(--font-mono)">
            GP15   · Servo S4
          </text>
          <text x="356" y="59" textAnchor="end" fill="#FCD34D" fontSize="8" fontFamily="var(--font-mono)">
            UNVERIFIED
          </text>
        </svg>

        <p className="overview-cell-desc">{t.app.capAiDesc}</p>
      </div>
    </div>
  );
};
