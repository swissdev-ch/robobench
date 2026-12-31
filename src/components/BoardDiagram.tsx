import React from 'react';
import { AlertTriangle } from 'lucide-react';
import type { BoardProfile } from '../boards/types';
import { useI18n } from '../i18n';
import type { LiveTelemetry } from '../serial/types';

interface BoardDiagramProps {
  board: BoardProfile;
  telemetry: LiveTelemetry;
  selectedPortId: string | null;
  onSelectPort: (id: string) => void;
}

export const BoardDiagram: React.FC<BoardDiagramProps> = ({
  board,
  telemetry,
  selectedPortId,
  onSelectPort,
}) => {
  const { t } = useI18n();

  if (board.layoutKind !== 'robo-pico') {
    // Dynamic schematic grid for Generic & Custom boards
    return (
      <div className="board-svg-wrap">
        <div className="flex-between">
          <span className="section-title">{t.hardware.genericMapTitle}</span>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {board.mcu}
          </span>
        </div>

        <svg viewBox="0 0 620 195" className="board-svg" role="img" aria-label={board.name}>
          <rect x="4" y="4" width="612" height="187" rx="3" fill="#0B0D10" stroke="#232A33" strokeWidth="1.5" />
          {/* MCU Core Block */}
          <rect x="230" y="34" width="160" height="126" rx="2" fill="#12161B" stroke="#323C49" strokeWidth="1.5" />
          <text x="310" y="64" textAnchor="middle" fill="#E5EAF0" fontSize="11" fontFamily="var(--font-mono)" fontWeight="600">
            {board.name.slice(0, 22)}
          </text>
          <text x="310" y="82" textAnchor="middle" fill="#6C7888" fontSize="9.5" fontFamily="var(--font-mono)">
            {board.mcu.slice(0, 26)}
          </text>
          <text x="310" y="106" textAnchor="middle" fill="#60A5FA" fontSize="9.5" fontFamily="var(--font-mono)">
            ADC: {board.adcPins.map((p) => `GP${p}`).join(', ') || 'None'}
          </text>
          <text x="310" y="124" textAnchor="middle" fill="#9AA6B5" fontSize="9" fontFamily="var(--font-mono)">
            I2C: {board.i2cBuses.length} | SPI: {board.spiBuses.length} | UART: {board.uartBuses.length}
          </text>

          {/* Left side: Ports & I2C */}
          {board.grovePorts.slice(0, 5).map((port, idx) => {
            const y = 18 + idx * 33;
            const active = selectedPortId === port.id;
            return (
              <g key={port.id} className="svg-port-node" onClick={() => onSelectPort(port.id)}>
                <rect
                  className="port-outline"
                  x="16"
                  y={y}
                  width="178"
                  height="26"
                  rx="2"
                  fill={active ? '#16253B' : '#12161B'}
                  stroke={active ? '#3B82F6' : '#2A3340'}
                />
                <line x1="194" y1={y + 13} x2="230" y2={y + 13} stroke="#232A33" strokeDasharray="3 2" />
                <text x="24" y={y + 16} fill="#E5EAF0" fontSize="10" fontFamily="var(--font-mono)">
                  {port.label}
                </text>
                <text x="186" y={y + 16} textAnchor="end" fill="#60A5FA" fontSize="9.5" fontFamily="var(--font-mono)">
                  GP{port.pins[0]}/GP{port.pins[1]}
                </text>
              </g>
            );
          })}

          {/* Right side: Motors & Servos */}
          {board.motors.slice(0, 2).map((m, idx) => {
            const y = 18 + idx * 36;
            const duty = telemetry.motors[m.id] ?? 0;
            const active = selectedPortId === m.id;
            return (
              <g key={m.id} className="svg-port-node" onClick={() => onSelectPort(m.id)}>
                <rect
                  className="port-outline"
                  x="426"
                  y={y}
                  width="178"
                  height="28"
                  rx="2"
                  fill={active ? '#16253B' : '#12161B'}
                  stroke={duty !== 0 ? '#22C55E' : active ? '#3B82F6' : '#2A3340'}
                />
                <line x1="390" y1={y + 14} x2="426" y2={y + 14} stroke="#232A33" strokeDasharray="3 2" />
                <text x="434" y={y + 17} fill="#E5EAF0" fontSize="10" fontFamily="var(--font-mono)">
                  {m.id} (GP{m.pinA}/{m.pinB})
                </text>
                <text x="596" y={y + 17} textAnchor="end" fill={duty !== 0 ? '#86EFAC' : '#6C7888'} fontSize="10" fontFamily="var(--font-mono)">
                  {duty}%
                </text>
              </g>
            );
          })}

          {board.servos.slice(0, 3).map((s, idx) => {
            const y = 96 + idx * 29;
            const ang = telemetry.servos[s.id] ?? s.defaultAngle;
            const active = selectedPortId === s.id;
            return (
              <g key={s.id} className="svg-port-node" onClick={() => onSelectPort(s.id)}>
                <rect
                  className="port-outline"
                  x="426"
                  y={y}
                  width="178"
                  height="24"
                  rx="2"
                  fill={active ? '#16253B' : '#12161B'}
                  stroke={active ? '#3B82F6' : '#2A3340'}
                />
                <line x1="390" y1={y + 12} x2="426" y2={y + 12} stroke="#232A33" strokeDasharray="3 2" />
                <text x="434" y={y + 15} fill="#E5EAF0" fontSize="10" fontFamily="var(--font-mono)">
                  {s.id} (GP{s.pin})
                </text>
                <text x="596" y={y + 15} textAnchor="end" fill="#60A5FA" fontSize="10" fontFamily="var(--font-mono)">
                  {ang}°
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  // Cytron Robo Pico CAD-style top-down SVG board diagram
  const m1Duty = telemetry.motors.M1 ?? 0;
  const m2Duty = telemetry.motors.M2 ?? 0;
  const neoColor = `rgb(${telemetry.neopixel[0]}, ${telemetry.neopixel[1]}, ${telemetry.neopixel[2]})`;
  const leftGroves = board.grovePorts.filter((g) => ['Grove2', 'Grove3', 'Grove4', 'Grove5', 'Grove6', 'Grove7'].includes(g.id));
  const grove1 = board.grovePorts.find((g) => g.id === 'Grove1');
  const selectedGrove = board.grovePorts.find((g) => g.id === selectedPortId);

  return (
    <div className="board-svg-wrap">
      <div className="flex-between">
        <span className="section-title">{t.hardware.boardMapTitle}</span>
        <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          CYTRON ROBO PICO · RP2040
        </span>
      </div>

      <svg viewBox="0 0 640 245" className="board-svg" role="img" aria-label="Cytron Robo Pico Board Map">
        {/* PCB Outline */}
        <rect x="6" y="6" width="628" height="233" rx="4" fill="#0B0D10" stroke="#28313D" strokeWidth="1.5" />
        {/* Mounting holes */}
        <circle cx="18" cy="18" r="4" fill="#000000" stroke="#323C49" />
        <circle cx="622" cy="18" r="4" fill="#000000" stroke="#323C49" />
        <circle cx="18" cy="227" r="4" fill="#000000" stroke="#323C49" />
        <circle cx="622" cy="227" r="4" fill="#000000" stroke="#323C49" />

        {/* Left Column: Grove 2..7 */}
        {leftGroves.map((g, i) => {
          const y = 26 + i * 33;
          const isSelected = selectedPortId === g.id;
          const isShared = Boolean(g.sharedPinNote);
          return (
            <g key={g.id} className="svg-port-node" onClick={() => onSelectPort(g.id)}>
              <rect
                className="port-outline"
                x="22"
                y={y}
                width="166"
                height="27"
                rx="2"
                fill={isSelected ? '#16253B' : '#12161B'}
                stroke={isSelected ? '#3B82F6' : isShared ? '#855A18' : '#28313D'}
              />
              <text x="30" y={y + 17} fill="#E5EAF0" fontSize="10" fontFamily="var(--font-mono)" fontWeight="600">
                {g.id}
              </text>
              <text x="180" y={y + 17} textAnchor="end" fill="#60A5FA" fontSize="9.5" fontFamily="var(--font-mono)">
                GP{g.pins[0]}/GP{g.pins[1]}
              </text>
              {isShared && <circle cx="17" cy={y + 13} r="2.5" fill="#F59E0B" />}
            </g>
          );
        })}

        {/* Top Center: Grove 1 */}
        {grove1 && (
          <g className="svg-port-node" onClick={() => onSelectPort(grove1.id)}>
            <rect
              className="port-outline"
              x="225"
              y="16"
              width="176"
              height="26"
              rx="2"
              fill={selectedPortId === grove1.id ? '#16253B' : '#12161B'}
              stroke={selectedPortId === grove1.id ? '#3B82F6' : '#28313D'}
            />
            <text x="234" y="33" fill="#E5EAF0" fontSize="10" fontFamily="var(--font-mono)" fontWeight="600">
              Grove1
            </text>
            <text x="392" y="33" textAnchor="end" fill="#60A5FA" fontSize="9.5" fontFamily="var(--font-mono)">
              GP0 / GP1 (ENC)
            </text>
          </g>
        )}

        {/* Center Raspberry Pi Pico Socket */}
        <rect x="225" y="54" width="176" height="122" rx="2" fill="#10151C" stroke="#323C49" strokeWidth="1.5" />
        <rect x="291" y="50" width="44" height="10" rx="1" fill="#232A33" stroke="#475569" />
        <text x="313" y="88" textAnchor="middle" fill="#E5EAF0" fontSize="11" fontFamily="var(--font-mono)" fontWeight="600">
          RASPBERRY PI PICO
        </text>
        <text x="313" y="104" textAnchor="middle" fill="#6C7888" fontSize="9.5" fontFamily="var(--font-mono)">
          RP2040 · MicroPython
        </text>
        {/* Onboard NeoPixel LEDs (GP18) */}
        <g className="svg-port-node" onClick={() => onSelectPort('NEOPIXEL')}>
          <rect x="242" y="122" width="142" height="22" rx="2" fill="#0B0D10" stroke="#28313D" />
          <circle cx="256" cy="133" r="4.5" fill={neoColor} stroke="#64748B" />
          <circle cx="270" cy="133" r="4.5" fill={neoColor} stroke="#64748B" />
          <text x="284" y="136.5" fill="#9AA6B5" fontSize="9.5" fontFamily="var(--font-mono)">
            RGB GP18 (x2)
          </text>
        </g>

        {/* Onboard Buttons + Buzzer bottom center */}
        <g className="svg-port-node" onClick={() => onSelectPort('BTN1')}>
          <rect
            x="225"
            y="188"
            width="54"
            height="36"
            rx="2"
            fill={telemetry.buttons.BTN1 ? '#16253B' : '#12161B'}
            stroke={telemetry.buttons.BTN1 ? '#3B82F6' : '#28313D'}
          />
          <text x="252" y="204" textAnchor="middle" fill="#E5EAF0" fontSize="9.5" fontFamily="var(--font-mono)">
            BTN1
          </text>
          <text x="252" y="217" textAnchor="middle" fill="#6C7888" fontSize="8.5" fontFamily="var(--font-mono)">
            GP20
          </text>
        </g>

        <g className="svg-port-node" onClick={() => onSelectPort('BTN2')}>
          <rect
            x="286"
            y="188"
            width="54"
            height="36"
            rx="2"
            fill={telemetry.buttons.BTN2 ? '#16253B' : '#12161B'}
            stroke={telemetry.buttons.BTN2 ? '#3B82F6' : '#28313D'}
          />
          <text x="313" y="204" textAnchor="middle" fill="#E5EAF0" fontSize="9.5" fontFamily="var(--font-mono)">
            BTN2
          </text>
          <text x="313" y="217" textAnchor="middle" fill="#6C7888" fontSize="8.5" fontFamily="var(--font-mono)">
            GP21
          </text>
        </g>

        <g className="svg-port-node" onClick={() => onSelectPort('BUZZER')}>
          <rect
            x="347"
            y="188"
            width="54"
            height="36"
            rx="2"
            fill={telemetry.buzzerActive ? '#2C1B08' : '#12161B'}
            stroke={telemetry.buzzerActive ? '#F59E0B' : '#28313D'}
          />
          <text x="374" y="204" textAnchor="middle" fill="#E5EAF0" fontSize="9.5" fontFamily="var(--font-mono)">
            BUZ
          </text>
          <text x="374" y="217" textAnchor="middle" fill="#6C7888" fontSize="8.5" fontFamily="var(--font-mono)">
            GP22
          </text>
        </g>

        {/* Right Top: Motors M1 & M2 */}
        {[
          { id: 'M1', pins: 'GP8 / GP9', duty: m1Duty, y: 26 },
          { id: 'M2', pins: 'GP10 / GP11', duty: m2Duty, y: 68 },
        ].map((m) => {
          const active = selectedPortId === m.id;
          return (
            <g key={m.id} className="svg-port-node" onClick={() => onSelectPort(m.id)}>
              <rect
                className="port-outline"
                x="436"
                y={m.y}
                width="182"
                height="34"
                rx="2"
                fill={active ? '#16253B' : '#12161B'}
                stroke={m.duty !== 0 ? '#22C55E' : active ? '#3B82F6' : '#28313D'}
              />
              <text x="446" y={m.y + 15} fill="#E5EAF0" fontSize="10.5" fontFamily="var(--font-mono)" fontWeight="600">
                MOTOR {m.id}
              </text>
              <text x="610" y={m.y + 15} textAnchor="end" fill={m.duty !== 0 ? '#86EFAC' : '#6C7888'} fontSize="10" fontFamily="var(--font-mono)">
                {m.duty > 0 ? `+${m.duty}%` : `${m.duty}%`}
              </text>
              <text x="446" y={m.y + 27} fill="#6C7888" fontSize="8.5" fontFamily="var(--font-mono)">
                {m.pins}
              </text>
              {/* Tiny PWM duty fill bar */}
              <rect x="524" y={m.y + 22} width="86" height="4" fill="#0B0D10" stroke="#232A33" />
              <rect
                x="524"
                y={m.y + 22}
                width={Math.round((Math.abs(m.duty) / 100) * 86)}
                height="4"
                fill={m.duty >= 0 ? '#3B82F6' : '#F59E0B'}
              />
            </g>
          );
        })}

        {/* Right Bottom: Servos S1..S4 */}
        {board.servos.map((s, idx) => {
          const y = 114 + idx * 28;
          const ang = telemetry.servos[s.id] ?? s.defaultAngle;
          const active = selectedPortId === s.id;
          return (
            <g key={s.id} className="svg-port-node" onClick={() => onSelectPort(s.id)}>
              <rect
                className="port-outline"
                x="436"
                y={y}
                width="182"
                height="23"
                rx="2"
                fill={active ? '#16253B' : '#12161B'}
                stroke={active ? '#3B82F6' : '#28313D'}
              />
              <text x="446" y={y + 15} fill="#E5EAF0" fontSize="10" fontFamily="var(--font-mono)">
                {s.id} · GP{s.pin}
              </text>
              <text x="610" y={y + 15} textAnchor="end" fill="#60A5FA" fontSize="10" fontFamily="var(--font-mono)">
                {ang}°
              </text>
            </g>
          );
        })}
      </svg>

      {selectedGrove?.sharedPinNote && (
        <div className="notice-box warn flex-row" style={{ fontSize: 11.5 }}>
          <AlertTriangle size={14} style={{ flexShrink: 0 }} />
          <span>
            <strong>{selectedGrove.label}:</strong> {selectedGrove.sharedPinNote}
          </span>
        </div>
      )}
    </div>
  );
};
