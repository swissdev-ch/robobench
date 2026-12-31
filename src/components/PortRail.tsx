import React from 'react';
import type { BoardProfile, DraftPinAssignment, VerificationState } from '../boards/types';
import { useI18n } from '../i18n';
import type { LiveTelemetry } from '../serial/types';

interface PortRailProps {
  board: BoardProfile;
  telemetry: LiveTelemetry;
  selectedPartId: string;
  verificationMap: Record<string, VerificationState>;
  appliedDraftItems: DraftPinAssignment[];
  onSelectPart: (id: string) => void;
}

interface RailEntry {
  id: string;
  label: string;
  pin: string;
  value: string;
  dot: 'confirmed' | 'unverified' | 'unknown' | 'idle';
}

export const PortRail: React.FC<PortRailProps> = ({
  board,
  telemetry,
  selectedPartId,
  verificationMap,
  appliedDraftItems,
  onSelectPart,
}) => {
  const { t } = useI18n();

  const statusOf = (id: string, fallback: VerificationState): 'confirmed' | 'unverified' | 'unknown' | 'idle' => {
    const s = verificationMap[id] ?? fallback;
    return s;
  };

  const actuatorRows: RailEntry[] = [
    ...board.motors.map((m) => {
      const duty = telemetry.motors[m.id] ?? 0;
      return {
        id: m.id,
        label: m.id,
        pin: `GP${m.pinA}/${m.pinB}`,
        value: duty > 0 ? `+${duty}%` : `${duty}%`,
        dot: statusOf(m.id, m.verification),
      };
    }),
    ...board.servos.map((s) => {
      const ang = telemetry.servos[s.id] ?? s.defaultAngle;
      return {
        id: s.id,
        label: s.id,
        pin: `GP${s.pin}`,
        value: `${ang}°`,
        dot: statusOf(s.id, s.verification),
      };
    }),
  ];

  const sensorRows: RailEntry[] = [
    {
      id: 'sensor-ultra',
      label: 'Ultrasonic',
      pin: 'GP3/GP2',
      value: `${telemetry.ultrasonicCm.toFixed(0)} cm`,
      dot: statusOf('sensor-ultra', 'unverified'),
    },
    {
      id: 'sensor-color',
      label: 'Color I2C',
      pin: '0x10 · GP6/26',
      value: telemetry.colorLabel.toUpperCase(),
      dot: statusOf('sensor-color', 'unverified'),
    },
    {
      id: 'sensor-reflect',
      label: 'IR ADC',
      pin: 'GP27',
      value: telemetry.reflectanceIsBlack ? 'BLK' : 'WHT',
      dot: statusOf('sensor-reflect', 'unverified'),
    },
  ];

  const onboardRows: RailEntry[] = [
    ...(board.neopixel
      ? [
          {
            id: 'NEOPIXEL',
            label: 'RGB',
            pin: `GP${board.neopixel.pin}`,
            value: `${telemetry.neopixel[0]},${telemetry.neopixel[1]},${telemetry.neopixel[2]}`,
            dot: statusOf('NEOPIXEL', 'confirmed'),
          },
        ]
      : []),
    ...board.buttons.map((b) => ({
      id: b.id,
      label: b.id,
      pin: `GP${b.pin}`,
      value: telemetry.buttons[b.id] ? 'LOW' : 'HIGH',
      dot: statusOf(b.id, 'confirmed'),
    })),
    ...(board.buzzer
      ? [
          {
            id: 'BUZZER',
            label: 'BUZ',
            pin: `GP${board.buzzer.pin}`,
            value: telemetry.buzzerActive ? `${telemetry.buzzerFreq}Hz` : 'IDLE',
            dot: statusOf('BUZZER', 'confirmed'),
          },
        ]
      : []),
  ];

  const extraPorts: RailEntry[] = [
    ...board.grovePorts
      .filter((g) => !['Grove2', 'Grove5', 'Grove6'].includes(g.id))
      .map((g) => ({
        id: g.id,
        label: g.id,
        pin: `GP${g.pins[0]}/${g.pins[1]}`,
        value: g.capabilities[1] ?? 'GPIO',
        dot: statusOf(g.id, g.verification),
      })),
    ...appliedDraftItems.map((d) => ({
      id: d.id,
      label: d.deviceName.slice(0, 14),
      pin: d.portOrPins.slice(0, 12),
      value: `${Math.round(d.confidence * 100)}%`,
      dot: statusOf(d.id, d.verification),
    })),
  ];

  const renderGroup = (title: string, rows: RailEntry[]) => {
    if (rows.length === 0) return null;
    return (
      <div className="rail-group">
        <div className="rail-group-label">{title}</div>
        {rows.map((row) => (
          <button
            key={row.id}
            type="button"
            className={`rail-row ${selectedPartId === row.id ? 'selected' : ''}`}
            onClick={() => onSelectPart(row.id)}
          >
            <span className={`rail-dot ${row.dot}`} />
            <span className="rail-main">
              <span className="rail-id">{row.label}</span>
              <span className="rail-pin">{row.pin}</span>
            </span>
            <span className="rail-val">{row.value}</span>
          </button>
        ))}
      </div>
    );
  };

  return (
    <aside className="port-rail" aria-label="Ports">
      {renderGroup(t.app.railActuators, actuatorRows)}
      {renderGroup(t.app.railSensors, sensorRows)}
      {renderGroup(t.app.railOnboard, onboardRows)}
      {renderGroup(t.app.railPorts, extraPorts)}
    </aside>
  );
};
