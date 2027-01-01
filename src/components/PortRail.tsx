import React, { useState } from 'react';
import { Plus, Radio, RefreshCw } from 'lucide-react';
import type { AiCustomPart } from '../ai/byokClient';
import type { BoardProfile, DraftPinAssignment, ProbedI2CDevice, VerificationState } from '../boards/types';
import { useI18n } from '../i18n';
import type { ConnectionState, LiveTelemetry } from '../serial/types';

export type BuiltinSensorId = 'sensor-ultra' | 'sensor-color' | 'sensor-reflect';

interface PortRailProps {
  board: BoardProfile;
  connectionState: ConnectionState;
  telemetry: LiveTelemetry;
  detectedSensorIds: BuiltinSensorId[];
  i2cDevices: ProbedI2CDevice[];
  customAiParts: AiCustomPart[];
  selectedPartId: string;
  verificationMap: Record<string, VerificationState>;
  appliedDraftItems: DraftPinAssignment[];
  sensorPolling: boolean;
  onSelectPart: (id: string) => void;
  onToggleManualSensor: (id: BuiltinSensorId) => void;
  onReadSensorsNow: () => void;
  onToggleSensorPolling: () => void;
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
  connectionState,
  telemetry,
  detectedSensorIds,
  i2cDevices,
  customAiParts,
  selectedPartId,
  verificationMap,
  appliedDraftItems,
  sensorPolling,
  onSelectPart,
  onToggleManualSensor,
  onReadSensorsNow,
  onToggleSensorPolling,
}) => {
  const { locale, t } = useI18n();
  const [addMenuOpen, setAddMenuOpen] = useState(false);

  const statusOf = (id: string, fallback: VerificationState): 'confirmed' | 'unverified' | 'unknown' | 'idle' =>
    verificationMap[id] ?? fallback;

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

  // ONLY show sensors that are actually present:
  // - In Simulated Mode: all 3 virtual bench sensors
  // - On Real Hardware / Disconnected: ONLY detected (via Scan/Files) or user-added passive sensors!
  const visibleSensorIds: BuiltinSensorId[] =
    connectionState === 'simulated'
      ? ['sensor-ultra', 'sensor-color', 'sensor-reflect']
      : detectedSensorIds;

  const sensorRows: RailEntry[] = [];
  if (visibleSensorIds.includes('sensor-ultra')) {
    sensorRows.push({
      id: 'sensor-ultra',
      label: 'Ultrasonic',
      pin: 'GP3/GP2',
      value: Number.isFinite(telemetry.ultrasonicCm) && telemetry.ultrasonicCm >= 0
        ? `${telemetry.ultrasonicCm.toFixed(0)} cm`
        : '—',
      dot: statusOf('sensor-ultra', 'unverified'),
    });
  }
  if (visibleSensorIds.includes('sensor-color')) {
    const colorMap: Record<string, string> = {
      blue: t.hardware.colorBlue,
      red: t.hardware.colorRed,
      green: t.hardware.colorGreen,
      neutral: t.hardware.colorNeutral,
    };
    sensorRows.push({
      id: 'sensor-color',
      label: 'Color I2C',
      pin: '0x10 · GP6/26',
      value: colorMap[telemetry.colorLabel] ?? telemetry.colorLabel,
      dot: statusOf('sensor-color', 'unverified'),
    });
  }
  if (visibleSensorIds.includes('sensor-reflect')) {
    sensorRows.push({
      id: 'sensor-reflect',
      label: 'IR ADC',
      pin: 'GP27',
      value:
        telemetry.reflectanceAdc >= 0
          ? telemetry.reflectanceIsBlack
            ? t.sim.blackDetected
            : t.sim.whiteDetected
          : '—',
      dot: statusOf('sensor-reflect', 'unverified'),
    });
  }

  // Also list any other I2C devices discovered by Stage 1 scan (e.g. unknown @ 0x42 or MPU6050)
  for (const dev of i2cDevices) {
    if (dev.address === 0x10 && visibleSensorIds.includes('sensor-color')) continue;
    sensorRows.push({
      id: `i2c-${dev.busId}-${dev.address}`,
      label: dev.knownName ? dev.knownName.split(' ')[0] ?? dev.hexAddress : `I2C ${dev.hexAddress}`,
      pin: `GP${dev.sda}/${dev.scl}`,
      value: dev.hexAddress,
      dot: dev.verification,
    });
  }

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
      value: telemetry.buttons[b.id] ? t.hardware.buttonPressed : t.hardware.buttonIdle,
      dot: statusOf(b.id, 'confirmed'),
    })),
    ...(board.buzzer
      ? [
          {
            id: 'BUZZER',
            label: 'Buzzer',
            pin: `GP${board.buzzer.pin}`,
            value: telemetry.buzzerActive ? `${telemetry.buzzerFreq} Hz` : t.hardware.buttonIdle,
            dot: statusOf('BUZZER', 'confirmed'),
          },
        ]
      : []),
  ];

  const extraPorts: RailEntry[] = [
    ...customAiParts.map((p) => ({
      id: p.id,
      label: p.name.slice(0, 16),
      pin: p.pins.slice(0, 14),
      value: 'AI',
      dot: statusOf(p.id, 'unverified'),
    })),
    ...board.grovePorts.map((g) => ({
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

  const renderGroup = (title: string, rows: RailEntry[], headerExtra?: React.ReactNode, emptyNode?: React.ReactNode) => (
    <div className="rail-group">
      <div className="flex-between" style={{ padding: '0 10px 6px 14px' }}>
        <span className="rail-group-label" style={{ padding: 0 }}>
          {title}
        </span>
        {headerExtra}
      </div>
      {rows.length > 0
        ? rows.map((row) => (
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
          ))
        : emptyNode}
    </div>
  );

  const sensorHeaderExtra =
    connectionState === 'connected' ? (
      <div className="flex-row" style={{ gap: 2 }}>
        {sensorRows.length > 0 && (
          <>
            <button
              type="button"
              className="btn btn-icon-sm btn-ghost"
              onClick={onReadSensorsNow}
              title={locale === 'de' ? 'Sensoren jetzt lesen' : 'Read sensors now'}
            >
              <RefreshCw size={11} />
            </button>
            <button
              type="button"
              className={`btn btn-icon-sm ${sensorPolling ? 'btn-active' : 'btn-ghost'}`}
              onClick={onToggleSensorPolling}
              title={locale === 'de' ? 'Live-Polling (1 Hz) umschalten' : 'Toggle live polling (1 Hz)'}
            >
              <Radio size={11} />
            </button>
          </>
        )}
        <button
          type="button"
          className={`btn btn-icon-sm ${addMenuOpen ? 'btn-active' : 'btn-ghost'}`}
          onClick={() => setAddMenuOpen((v) => !v)}
          title={locale === 'de' ? 'Passiven Sensor hinzufügen / entfernen' : 'Add / toggle passive sensor'}
        >
          <Plus size={11} />
        </button>
      </div>
    ) : null;

  const sensorEmptyHint = (
    <div style={{ padding: '4px 14px 8px 14px', fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.45 }}>
      {connectionState === 'connected'
        ? locale === 'de'
          ? 'Keine Sensoren erkannt. Klicke „Hardware scannen“ oder „+“ für passive Sensoren.'
          : 'No sensors detected. Click "Scan Hardware" or "+" to bind passive sensors.'
        : locale === 'de'
          ? 'Verbinde den Pico oder starte Simulieren.'
          : 'Connect Pico or start Simulate.'}
    </div>
  );

  return (
    <aside className="port-rail" aria-label="Ports" data-tour="port-rail">
      {renderGroup(t.app.railActuators, actuatorRows)}

      {renderGroup(
        t.app.railSensors,
        sensorRows,
        sensorHeaderExtra,
        sensorEmptyHint
      )}

      {addMenuOpen && connectionState === 'connected' && (
        <div
          style={{
            margin: '0 10px 8px 10px',
            padding: 8,
            background: 'var(--bg-canvas)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          <span className="field-label" style={{ fontSize: 9.5 }}>
            {locale === 'de' ? 'Sensor aktivieren (passiv)' : 'Enable passive sensor'}
          </span>
          {(
            [
              { id: 'sensor-ultra', label: 'Ultrasonic (GP3/GP2)' },
              { id: 'sensor-color', label: 'Color VEML6040 (0x10)' },
              { id: 'sensor-reflect', label: 'IR Reflect (GP27)' },
            ] as const
          ).map((opt) => {
            const active = detectedSensorIds.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                className={`btn btn-sm ${active ? 'btn-active' : 'btn-ghost'}`}
                style={{ justifyContent: 'flex-start', fontSize: 11 }}
                onClick={() => onToggleManualSensor(opt.id)}
              >
                <span>{active ? '✓' : '+'}</span>
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {renderGroup(t.app.railOnboard, onboardRows)}
      {renderGroup(t.app.railPorts, extraPorts)}
    </aside>
  );
};
