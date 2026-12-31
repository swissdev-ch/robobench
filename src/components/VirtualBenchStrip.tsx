import React from 'react';
import { Activity, Play, Square } from 'lucide-react';
import { useI18n } from '../i18n';
import type { LiveTelemetry, SimScenarioId } from '../serial/types';

interface VirtualBenchStripProps {
  scenario: SimScenarioId;
  onChangeScenario: (next: SimScenarioId) => void;
  telemetry: LiveTelemetry;
  onUpdateSensor: (patch: {
    ultrasonicCm?: number;
    colorRgb?: [number, number, number];
    reflectanceAdc?: number;
    buttonId?: string;
    buttonPressed?: boolean;
  }) => void;
  simRulesRunning: boolean;
  onToggleSimRules: () => void;
}

const COLOR_SWATCHES: Array<{ labelKey: 'blue' | 'red' | 'green' | 'neutral'; rgb: [number, number, number]; hex: string }> = [
  { labelKey: 'blue', rgb: [40, 68, 210], hex: '#2844D2' },
  { labelKey: 'red', rgb: [215, 42, 42], hex: '#D72A2A' },
  { labelKey: 'green', rgb: [38, 185, 68], hex: '#26B944' },
  { labelKey: 'neutral', rgb: [110, 114, 120], hex: '#6E7278' },
];

export const VirtualBenchStrip: React.FC<VirtualBenchStripProps> = ({
  scenario,
  onChangeScenario,
  telemetry,
  onUpdateSensor,
  simRulesRunning,
  onToggleSimRules,
}) => {
  const { t } = useI18n();

  return (
    <div>
      <div className="banner-strip sim">
        <div className="flex-row">
          <Activity size={14} />
          <strong>{t.sim.bannerTitle}</strong>
          <span style={{ color: 'var(--text-secondary)' }}>|</span>
          <label className="flex-row" style={{ gap: 6 }}>
            <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{t.sim.scenarioLabel}:</span>
            <select
              className="select select-sm"
              value={scenario}
              onChange={(e) => onChangeScenario(e.target.value as SimScenarioId)}
            >
              <option value="robo-pico-wro">{t.sim.scenarioRoboPico}</option>
              <option value="generic-rp2040">{t.sim.scenarioGeneric}</option>
            </select>
          </label>
        </div>

        <button
          className={`btn btn-sm ${simRulesRunning ? 'btn-ok' : 'btn-primary'}`}
          onClick={onToggleSimRules}
        >
          {simRulesRunning ? <Square size={11} /> : <Play size={11} />}
          <span>{simRulesRunning ? t.sim.stopRuleLoop : t.sim.liveRuleLoop}</span>
        </button>
      </div>

      <div className="sim-bench-strip">
        <div className="sim-control-cell">
          <div className="flex-between">
            <span className="field-label">{t.sim.ultrasonicCm}</span>
            <span className="mono" style={{ fontSize: 12, color: 'var(--accent-bright)' }}>
              {telemetry.ultrasonicCm.toFixed(1)} cm
            </span>
          </div>
          <input
            className="range-input"
            type="range"
            min={2}
            max={120}
            step={1}
            value={telemetry.ultrasonicCm}
            onChange={(e) => onUpdateSensor({ ultrasonicCm: Number(e.target.value) })}
          />
        </div>

        <div className="sim-control-cell">
          <div className="flex-between">
            <span className="field-label">{t.sim.colorSensor}</span>
            <span className="mono" style={{ fontSize: 11 }}>
              {telemetry.colorLabel.toUpperCase()}
            </span>
          </div>
          <div className="flex-row" style={{ gap: 4 }}>
            {COLOR_SWATCHES.map((sw) => {
              const active = telemetry.colorLabel === sw.labelKey;
              return (
                <button
                  key={sw.labelKey}
                  type="button"
                  className={`btn btn-sm ${active ? 'btn-active' : ''}`}
                  style={{ flex: 1, padding: '0 4px' }}
                  onClick={() => onUpdateSensor({ colorRgb: sw.rgb })}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      background: sw.hex,
                      border: '1px solid #323C49',
                      display: 'inline-block',
                    }}
                  />
                </button>
              );
            })}
          </div>
        </div>

        <div className="sim-control-cell">
          <div className="flex-between">
            <span className="field-label">{t.sim.reflectanceAdc}</span>
            <span className="mono" style={{ fontSize: 11 }}>
              {telemetry.reflectanceAdc} ({telemetry.reflectanceIsBlack ? t.sim.blackDetected : t.sim.whiteDetected})
            </span>
          </div>
          <input
            className="range-input"
            type="range"
            min={0}
            max={65535}
            step={512}
            value={telemetry.reflectanceAdc}
            onChange={(e) => onUpdateSensor({ reflectanceAdc: Number(e.target.value) })}
          />
        </div>

        <div className="sim-control-cell">
          <div className="flex-between">
            <span className="field-label">{t.sim.buttons}</span>
          </div>
          <div className="flex-row" style={{ gap: 6 }}>
            {(['BTN1', 'BTN2'] as const).map((btnId) => {
              const pressed = Boolean(telemetry.buttons[btnId]);
              return (
                <button
                  key={btnId}
                  type="button"
                  className={`btn btn-sm ${pressed ? 'btn-active' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => onUpdateSensor({ buttonId: btnId, buttonPressed: !pressed })}
                >
                  {btnId}: {pressed ? '0 (ON)' : '1'}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
