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

const COLOR_SWATCHES: Array<{
  labelKey: 'blue' | 'red' | 'green' | 'neutral';
  rgb: [number, number, number];
  hex: string;
}> = [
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
    <div className="sim-inline-bar">
      <div className="sim-inline-controls">
        <span className="sim-inline-item" style={{ color: '#7dd3fc' }}>
          <Activity size={13} />
          <select
            className="select-quiet"
            aria-label={t.sim.scenarioLabel}
            value={scenario}
            onChange={(e) => onChangeScenario(e.target.value as SimScenarioId)}
          >
            <option value="robo-pico-wro">{t.sim.scenarioRoboPico}</option>
            <option value="generic-rp2040">{t.sim.scenarioGeneric}</option>
          </select>
        </span>

        <span className="sim-inline-item">
          <span className="field-label">Ultra</span>
          <input
            className="range-input"
            style={{ width: 84 }}
            type="range"
            min={2}
            max={120}
            step={1}
            value={telemetry.ultrasonicCm}
            onChange={(e) => onUpdateSensor({ ultrasonicCm: Number(e.target.value) })}
          />
          <span className="mono" style={{ minWidth: 46 }}>
            {telemetry.ultrasonicCm.toFixed(0)}cm
          </span>
        </span>

        <span className="sim-inline-item">
          <span className="field-label">RGB</span>
          {COLOR_SWATCHES.map((sw) => (
            <button
              key={sw.labelKey}
              type="button"
              className={`btn btn-icon-sm ${telemetry.colorLabel === sw.labelKey ? 'btn-active' : 'btn-ghost'}`}
              onClick={() => onUpdateSensor({ colorRgb: sw.rgb })}
              title={sw.labelKey}
            >
              <span
                style={{
                  width: 9,
                  height: 9,
                  background: sw.hex,
                  border: '1px solid var(--border-strong)',
                  display: 'inline-block',
                }}
              />
            </button>
          ))}
        </span>

        <span className="sim-inline-item">
          <span className="field-label">IR</span>
          <input
            className="range-input"
            style={{ width: 84 }}
            type="range"
            min={0}
            max={65535}
            step={1024}
            value={telemetry.reflectanceAdc}
            onChange={(e) => onUpdateSensor({ reflectanceAdc: Number(e.target.value) })}
          />
          <span
            className="mono"
            style={{ minWidth: 46, color: telemetry.reflectanceIsBlack ? '#F59E0B' : 'var(--text-secondary)' }}
          >
            {telemetry.reflectanceIsBlack ? t.sim.blackDetected : t.sim.whiteDetected}
          </span>
        </span>

        <span className="sim-inline-item">
          {(['BTN1', 'BTN2'] as const).map((btnId) => {
            const pressed = Boolean(telemetry.buttons[btnId]);
            return (
              <button
                key={btnId}
                type="button"
                className={`btn btn-sm mono ${pressed ? 'btn-active' : 'btn-ghost'}`}
                onClick={() => onUpdateSensor({ buttonId: btnId, buttonPressed: !pressed })}
              >
                {btnId}
              </button>
            );
          })}
        </span>
      </div>

      <button
        className={`btn btn-sm ${simRulesRunning ? 'btn-ok' : 'btn-primary'}`}
        onClick={onToggleSimRules}
      >
        {simRulesRunning ? <Square size={10} /> : <Play size={10} />}
        <span>{simRulesRunning ? t.sim.stopRuleLoop : t.sim.liveRuleLoop}</span>
      </button>
    </div>
  );
};
