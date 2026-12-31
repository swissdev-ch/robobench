import React from 'react';
import { AlertTriangle } from 'lucide-react';
import type { BoardProfile } from '../boards/types';
import type { LiveTelemetry } from '../serial/types';

interface BoardDiagramProps {
  board: BoardProfile;
  telemetry: LiveTelemetry;
  selectedPartId: string;
  onSelectPart: (id: string) => void;
}

const GROVE_TO_SENSOR_PART: Record<string, string> = {
  Grove2: 'sensor-ultra',
  Grove5: 'sensor-color',
  Grove6: 'sensor-reflect',
};

export const BoardDiagram: React.FC<BoardDiagramProps> = ({
  board,
  telemetry,
  selectedPartId,
  onSelectPart,
}) => {
  if (board.layoutKind !== 'robo-pico') {
    return (
      <div className="part-canvas-frame">
        <svg viewBox="0 0 640 240" className="schematic-svg-large" role="img" aria-label={board.name}>
          <rect x="4" y="4" width="632" height="232" rx="2" fill="#000000" stroke="#1E2530" />
          <rect x="236" y="44" width="168" height="152" rx="2" fill="#0A0D12" stroke="#2C3545" />
          <text x="320" y="96" textAnchor="middle" fill="#E6EBF2" fontSize="12" fontFamily="var(--font-mono)" fontWeight="600">
            {board.name.slice(0, 20)}
          </text>
          <text x="320" y="116" textAnchor="middle" fill="#5C6777" fontSize="9.5" fontFamily="var(--font-mono)">
            {board.mcu.slice(0, 24)}
          </text>
          <text x="320" y="144" textAnchor="middle" fill="#60A5FA" fontSize="9.5" fontFamily="var(--font-mono)">
            ADC: {board.adcPins.map((p) => `GP${p}`).join(' ')}
          </text>

          {board.grovePorts.slice(0, 5).map((port, idx) => {
            const y = 24 + idx * 40;
            const sel = selectedPartId === port.id;
            return (
              <g key={port.id} className="svg-port-node" onClick={() => onSelectPart(port.id)}>
                <line x1="194" y1={y + 14} x2="236" y2={y + 14} stroke={sel ? '#3B82F6' : '#1E2530'} strokeWidth={sel ? '1.5' : '1'} />
                <rect className="port-outline" x="18" y={y} width="176" height="28" rx="2" fill={sel ? '#12171F' : '#0A0D12'} stroke={sel ? '#3B82F6' : '#1E2530'} />
                <text x="28" y={y + 18} fill="#E6EBF2" fontSize="10" fontFamily="var(--font-mono)">
                  {port.label}
                </text>
                <text x="184" y={y + 18} textAnchor="end" fill="#60A5FA" fontSize="9.5" fontFamily="var(--font-mono)">
                  GP{port.pins[0]}/{port.pins[1]}
                </text>
              </g>
            );
          })}

          {board.motors.slice(0, 2).map((m, idx) => {
            const y = 24 + idx * 42;
            const duty = telemetry.motors[m.id] ?? 0;
            const sel = selectedPartId === m.id;
            return (
              <g key={m.id} className="svg-port-node" onClick={() => onSelectPart(m.id)}>
                <line x1="404" y1={y + 15} x2="446" y2={y + 15} stroke={duty !== 0 ? '#22C55E' : sel ? '#3B82F6' : '#1E2530'} strokeWidth={sel || duty !== 0 ? '1.5' : '1'} />
                <rect className="port-outline" x="446" y={y} width="176" height="30" rx="2" fill={sel ? '#12171F' : '#0A0D12'} stroke={duty !== 0 ? '#22C55E' : sel ? '#3B82F6' : '#1E2530'} />
                <text x="456" y={y + 19} fill="#E6EBF2" fontSize="10" fontFamily="var(--font-mono)">
                  {m.id} · GP{m.pinA}/{m.pinB}
                </text>
                <text x="612" y={y + 19} textAnchor="end" fill={duty !== 0 ? '#86EFAC' : '#5C6777'} fontSize="10" fontFamily="var(--font-mono)">
                  {duty}%
                </text>
              </g>
            );
          })}

          {board.servos.slice(0, 3).map((s, idx) => {
            const y = 114 + idx * 36;
            const ang = telemetry.servos[s.id] ?? s.defaultAngle;
            const sel = selectedPartId === s.id;
            return (
              <g key={s.id} className="svg-port-node" onClick={() => onSelectPart(s.id)}>
                <line x1="404" y1={y + 13} x2="446" y2={y + 13} stroke={sel ? '#3B82F6' : '#1E2530'} strokeWidth={sel ? '1.5' : '1'} />
                <rect className="port-outline" x="446" y={y} width="176" height="26" rx="2" fill={sel ? '#12171F' : '#0A0D12'} stroke={sel ? '#3B82F6' : '#1E2530'} />
                <text x="456" y={y + 17} fill="#E6EBF2" fontSize="10" fontFamily="var(--font-mono)">
                  {s.id} · GP{s.pin}
                </text>
                <text x="612" y={y + 17} textAnchor="end" fill="#60A5FA" fontSize="10" fontFamily="var(--font-mono)">
                  {ang}°
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  const m1Duty = telemetry.motors.M1 ?? 0;
  const m2Duty = telemetry.motors.M2 ?? 0;
  const neoColor = `rgb(${telemetry.neopixel[0]}, ${telemetry.neopixel[1]}, ${telemetry.neopixel[2]})`;
  const leftGroves = board.grovePorts.filter((g) =>
    ['Grove2', 'Grove3', 'Grove4', 'Grove5', 'Grove6', 'Grove7'].includes(g.id)
  );
  const grove1 = board.grovePorts.find((g) => g.id === 'Grove1');
  const selectedGrove = board.grovePorts.find(
    (g) => g.id === selectedPartId || GROVE_TO_SENSOR_PART[g.id] === selectedPartId
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="part-canvas-frame">
        <svg viewBox="0 0 640 264" className="schematic-svg-large" role="img" aria-label="Cytron Robo Pico Schematic">
          <rect x="4" y="4" width="632" height="256" rx="3" fill="#000000" stroke="#1E2530" />

          {/* Left Column: Grove 2..7 + Signal Traces */}
          {leftGroves.map((g, i) => {
            const y = 22 + i * 37;
            const mappedId = GROVE_TO_SENSOR_PART[g.id] ?? g.id;
            const sel = selectedPartId === g.id || selectedPartId === mappedId;
            return (
              <g key={g.id} className="svg-port-node" onClick={() => onSelectPart(mappedId)}>
                <line x1="176" y1={y + 14} x2="232" y2={y + 14} stroke={sel ? '#3B82F6' : '#1E2530'} strokeWidth={sel ? '1.5' : '1'} />
                <rect
                  className="port-outline"
                  x="18"
                  y={y}
                  width="158"
                  height="28"
                  rx="2"
                  fill={sel ? '#12171F' : '#0A0D12'}
                  stroke={sel ? '#3B82F6' : '#1E2530'}
                />
                <text x="28" y={y + 18} fill="#E6EBF2" fontSize="10" fontFamily="var(--font-mono)" fontWeight="600">
                  {g.id}
                </text>
                <text x="166" y={y + 18} textAnchor="end" fill="#60A5FA" fontSize="9.5" fontFamily="var(--font-mono)">
                  GP{g.pins[0]}/GP{g.pins[1]}
                </text>
                {g.sharedPinNote && <circle cx="12" cy={y + 14} r="2.2" fill="#F59E0B" />}
              </g>
            );
          })}

          {/* Top Center: Grove 1 */}
          {grove1 && (
            <g className="svg-port-node" onClick={() => onSelectPart(grove1.id)}>
              <line x1="320" y1="42" x2="320" y2="58" stroke={selectedPartId === grove1.id ? '#3B82F6' : '#1E2530'} />
              <rect
                className="port-outline"
                x="232"
                y="16"
                width="176"
                height="26"
                rx="2"
                fill={selectedPartId === grove1.id ? '#12171F' : '#0A0D12'}
                stroke={selectedPartId === grove1.id ? '#3B82F6' : '#1E2530'}
              />
              <text x="242" y="33" fill="#E6EBF2" fontSize="10" fontFamily="var(--font-mono)" fontWeight="600">
                Grove1
              </text>
              <text x="398" y="33" textAnchor="end" fill="#60A5FA" fontSize="9.5" fontFamily="var(--font-mono)">
                GP0 / GP1
              </text>
            </g>
          )}

          {/* Center Raspberry Pi Pico Core */}
          <rect x="232" y="58" width="176" height="132" rx="2" fill="#0A0D12" stroke="#2C3545" />
          <rect x="300" y="54" width="40" height="8" rx="1" fill="#12171F" stroke="#3B4758" />
          <text x="320" y="96" textAnchor="middle" fill="#E6EBF2" fontSize="11.5" fontFamily="var(--font-mono)" fontWeight="600">
            RASPBERRY PI PICO
          </text>
          <text x="320" y="114" textAnchor="middle" fill="#5C6777" fontSize="9.5" fontFamily="var(--font-mono)">
            RP2040 · CYTRON ROBO PICO
          </text>

          {/* NeoPixel */}
          <g className="svg-port-node" onClick={() => onSelectPart('NEOPIXEL')}>
            <rect
              className="port-outline"
              x="248"
              y="142"
              width="144"
              height="28"
              rx="2"
              fill={selectedPartId === 'NEOPIXEL' ? '#12171F' : '#000000'}
              stroke={selectedPartId === 'NEOPIXEL' ? '#3B82F6' : '#1E2530'}
            />
            <circle cx="264" cy="156" r="4.5" fill={neoColor} stroke="#475569" />
            <circle cx="278" cy="156" r="4.5" fill={neoColor} stroke="#475569" />
            <text x="292" y="160" fill="#929FAE" fontSize="9.5" fontFamily="var(--font-mono)">
              RGB · GP18
            </text>
          </g>

          {/* Bottom Center: BTN1, BTN2, BUZZER */}
          {[
            { id: 'BTN1', sub: 'GP20', x: 232, active: Boolean(telemetry.buttons.BTN1) },
            { id: 'BTN2', sub: 'GP21', x: 292, active: Boolean(telemetry.buttons.BTN2) },
            { id: 'BUZZER', sub: 'GP22', x: 352, active: telemetry.buzzerActive },
          ].map((item) => {
            const sel = selectedPartId === item.id;
            return (
              <g key={item.id} className="svg-port-node" onClick={() => onSelectPart(item.id)}>
                <line x1={item.x + 28} y1="190" x2={item.x + 28} y2="206" stroke={sel ? '#3B82F6' : '#1E2530'} />
                <rect
                  className="port-outline"
                  x={item.x}
                  y="206"
                  width="56"
                  height="38"
                  rx="2"
                  fill={sel || item.active ? '#12171F' : '#0A0D12'}
                  stroke={sel ? '#3B82F6' : item.active ? '#60A5FA' : '#1E2530'}
                />
                <text x={item.x + 28} y="222" textAnchor="middle" fill="#E6EBF2" fontSize="9" fontFamily="var(--font-mono)">
                  {item.id === 'BUZZER' ? 'BUZ' : item.id}
                </text>
                <text x={item.x + 28} y="235" textAnchor="middle" fill="#5C6777" fontSize="8.5" fontFamily="var(--font-mono)">
                  {item.sub}
                </text>
              </g>
            );
          })}

          {/* Right Top: Motors M1 & M2 */}
          {[
            { id: 'M1', pins: 'GP8/9', duty: m1Duty, y: 22 },
            { id: 'M2', pins: 'GP10/11', duty: m2Duty, y: 66 },
          ].map((m) => {
            const sel = selectedPartId === m.id;
            return (
              <g key={m.id} className="svg-port-node" onClick={() => onSelectPart(m.id)}>
                <line x1="408" y1={m.y + 16} x2="450" y2={m.y + 16} stroke={m.duty !== 0 ? '#22C55E' : sel ? '#3B82F6' : '#1E2530'} strokeWidth={sel || m.duty !== 0 ? '1.5' : '1'} />
                <rect
                  className="port-outline"
                  x="450"
                  y={m.y}
                  width="172"
                  height="34"
                  rx="2"
                  fill={sel ? '#12171F' : '#0A0D12'}
                  stroke={m.duty !== 0 ? '#22C55E' : sel ? '#3B82F6' : '#1E2530'}
                />
                <text x="460" y={m.y + 15} fill="#E6EBF2" fontSize="10" fontFamily="var(--font-mono)" fontWeight="600">
                  {m.id} · {m.pins}
                </text>
                <text x="612" y={m.y + 15} textAnchor="end" fill={m.duty !== 0 ? '#86EFAC' : '#5C6777'} fontSize="10" fontFamily="var(--font-mono)">
                  {m.duty > 0 ? `+${m.duty}%` : `${m.duty}%`}
                </text>
                <rect x="460" y={m.y + 24} width="152" height="3" fill="#000" />
                <rect
                  x="460"
                  y={m.y + 24}
                  width={Math.round((Math.abs(m.duty) / 100) * 152)}
                  height="3"
                  fill={m.duty >= 0 ? '#3B82F6' : '#F59E0B'}
                />
              </g>
            );
          })}

          {/* Right Bottom: Servos S1..S4 */}
          {board.servos.map((s, idx) => {
            const y = 118 + idx * 32;
            const ang = telemetry.servos[s.id] ?? s.defaultAngle;
            const sel = selectedPartId === s.id;
            return (
              <g key={s.id} className="svg-port-node" onClick={() => onSelectPart(s.id)}>
                <line x1="408" y1={y + 13} x2="450" y2={y + 13} stroke={sel ? '#3B82F6' : '#1E2530'} strokeWidth={sel ? '1.5' : '1'} />
                <rect
                  className="port-outline"
                  x="450"
                  y={y}
                  width="172"
                  height="26"
                  rx="2"
                  fill={sel ? '#12171F' : '#0A0D12'}
                  stroke={sel ? '#3B82F6' : '#1E2530'}
                />
                <text x="460" y={y + 17} fill="#E6EBF2" fontSize="10" fontFamily="var(--font-mono)">
                  {s.id} · GP{s.pin}
                </text>
                <text x="612" y={y + 17} textAnchor="end" fill="#60A5FA" fontSize="10" fontFamily="var(--font-mono)">
                  {ang}°
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {selectedGrove?.sharedPinNote && (
        <div className="notice-box warn flex-row" style={{ fontSize: 12 }}>
          <AlertTriangle size={14} style={{ flexShrink: 0 }} />
          <span>
            <strong>{selectedGrove.label}:</strong> {selectedGrove.sharedPinNote}
          </span>
        </div>
      )}
    </div>
  );
};
