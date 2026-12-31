import React from 'react';
import { AlertTriangle } from 'lucide-react';
import type { BoardProfile } from '../boards/types';
import { useI18n } from '../i18n';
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
  const { t } = useI18n();

  if (board.layoutKind !== 'robo-pico') {
    return (
      <div className="stage-schematic-pane">
        <div className="flex-between">
          <span className="section-title">{t.hardware.genericMapTitle}</span>
          <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
            {board.mcu}
          </span>
        </div>

        <svg viewBox="0 0 560 190" className="board-svg" role="img" aria-label={board.name}>
          {/* Crisp PCB border */}
          <rect x="2" y="2" width="556" height="186" rx="2" fill="#000000" stroke="#222933" strokeWidth="1" />

          {/* Center MCU die */}
          <rect x="208" y="34" width="144" height="122" rx="2" fill="#0D1014" stroke="#2F3947" strokeWidth="1" />
          <text x="280" y="70" textAnchor="middle" fill="#E5EAF0" fontSize="11" fontFamily="var(--font-mono)" fontWeight="600">
            {board.name.slice(0, 18)}
          </text>
          <text x="280" y="88" textAnchor="middle" fill="#647080" fontSize="9" fontFamily="var(--font-mono)">
            {board.mcu.slice(0, 22)}
          </text>
          <text x="280" y="114" textAnchor="middle" fill="#60A5FA" fontSize="9" fontFamily="var(--font-mono)">
            ADC: {board.adcPins.map((p) => `GP${p}`).join(' ')}
          </text>
          <text x="280" y="132" textAnchor="middle" fill="#647080" fontSize="8.5" fontFamily="var(--font-mono)">
            I2C:{board.i2cBuses.length} · SPI:{board.spiBuses.length} · UART:{board.uartBuses.length}
          </text>

          {/* Left ports + traces */}
          {board.grovePorts.slice(0, 5).map((port, idx) => {
            const y = 18 + idx * 33;
            const active = selectedPartId === port.id;
            return (
              <g key={port.id} className="svg-port-node" onClick={() => onSelectPart(port.id)}>
                <line
                  x1="172"
                  y1={y + 12}
                  x2="208"
                  y2={y + 12}
                  stroke={active ? '#3B82F6' : '#222933'}
                  strokeWidth={active ? '1.5' : '1'}
                />
                <rect
                  className="port-outline"
                  x="14"
                  y={y}
                  width="158"
                  height="24"
                  rx="2"
                  fill={active ? '#151A21' : '#0D1014'}
                  stroke={active ? '#3B82F6' : '#222933'}
                />
                <text x="22" y={y + 15} fill="#E5EAF0" fontSize="9.5" fontFamily="var(--font-mono)">
                  {port.label.slice(0, 12)}
                </text>
                <text x="164" y={y + 15} textAnchor="end" fill="#60A5FA" fontSize="9" fontFamily="var(--font-mono)">
                  GP{port.pins[0]}/{port.pins[1]}
                </text>
              </g>
            );
          })}

          {/* Right Motors & Servos + traces */}
          {board.motors.slice(0, 2).map((m, idx) => {
            const y = 18 + idx * 35;
            const duty = telemetry.motors[m.id] ?? 0;
            const active = selectedPartId === m.id;
            return (
              <g key={m.id} className="svg-port-node" onClick={() => onSelectPart(m.id)}>
                <line
                  x1="352"
                  y1={y + 13}
                  x2="388"
                  y2={y + 13}
                  stroke={duty !== 0 ? '#22C55E' : active ? '#3B82F6' : '#222933'}
                  strokeWidth={active || duty !== 0 ? '1.5' : '1'}
                />
                <rect
                  className="port-outline"
                  x="388"
                  y={y}
                  width="158"
                  height="26"
                  rx="2"
                  fill={active ? '#151A21' : '#0D1014'}
                  stroke={duty !== 0 ? '#22C55E' : active ? '#3B82F6' : '#222933'}
                />
                <text x="396" y={y + 16} fill="#E5EAF0" fontSize="9.5" fontFamily="var(--font-mono)">
                  {m.id} GP{m.pinA}/{m.pinB}
                </text>
                <text x="538" y={y + 16} textAnchor="end" fill={duty !== 0 ? '#86EFAC' : '#647080'} fontSize="9.5" fontFamily="var(--font-mono)">
                  {duty}%
                </text>
              </g>
            );
          })}

          {board.servos.slice(0, 3).map((s, idx) => {
            const y = 94 + idx * 29;
            const ang = telemetry.servos[s.id] ?? s.defaultAngle;
            const active = selectedPartId === s.id;
            return (
              <g key={s.id} className="svg-port-node" onClick={() => onSelectPart(s.id)}>
                <line
                  x1="352"
                  y1={y + 11}
                  x2="388"
                  y2={y + 11}
                  stroke={active ? '#3B82F6' : '#222933'}
                  strokeWidth={active ? '1.5' : '1'}
                />
                <rect
                  className="port-outline"
                  x="388"
                  y={y}
                  width="158"
                  height="22"
                  rx="2"
                  fill={active ? '#151A21' : '#0D1014'}
                  stroke={active ? '#3B82F6' : '#222933'}
                />
                <text x="396" y={y + 14} fill="#E5EAF0" fontSize="9.5" fontFamily="var(--font-mono)">
                  {s.id} GP{s.pin}
                </text>
                <text x="538" y={y + 14} textAnchor="end" fill="#60A5FA" fontSize="9.5" fontFamily="var(--font-mono)">
                  {ang}°
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  // Cytron Robo Pico clean CAD Schematic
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
    <div className="stage-schematic-pane">
      <div className="flex-between">
        <span className="section-title">{t.hardware.boardMapTitle}</span>
        <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
          ROBO PICO · RP2040
        </span>
      </div>

      <svg viewBox="0 0 580 228" className="board-svg" role="img" aria-label="Cytron Robo Pico Schematic">
        {/* Clean PCB Perimeter */}
        <rect x="3" y="3" width="574" height="222" rx="3" fill="#000000" stroke="#222933" strokeWidth="1" />

        {/* Left Column: Grove 2..7 + Crisp PCB Traces to Pico */}
        {leftGroves.map((g, i) => {
          const y = 20 + i * 32;
          const mappedPartId = GROVE_TO_SENSOR_PART[g.id] ?? g.id;
          const isSelected = selectedPartId === g.id || selectedPartId === mappedPartId;
          const isShared = Boolean(g.sharedPinNote);
          return (
            <g key={g.id} className="svg-port-node" onClick={() => onSelectPart(mappedPartId)}>
              <line
                x1="154"
                y1={y + 12}
                x2="206"
                y2={y + 12}
                stroke={isSelected ? '#3B82F6' : '#1E252E'}
                strokeWidth={isSelected ? '1.5' : '1'}
              />
              <rect
                className="port-outline"
                x="14"
                y={y}
                width="140"
                height="24"
                rx="2"
                fill={isSelected ? '#151A21' : '#0D1014'}
                stroke={isSelected ? '#3B82F6' : isShared ? '#694916' : '#222933'}
              />
              <text x="22" y={y + 15} fill="#E5EAF0" fontSize="9.5" fontFamily="var(--font-mono)" fontWeight="600">
                {g.id}
              </text>
              <text x="146" y={y + 15} textAnchor="end" fill="#60A5FA" fontSize="9" fontFamily="var(--font-mono)">
                GP{g.pins[0]}/{g.pins[1]}
              </text>
              {isShared && <circle cx="9" cy={y + 12} r="2" fill="#F59E0B" />}
            </g>
          );
        })}

        {/* Top Center: Grove 1 */}
        {grove1 && (
          <g className="svg-port-node" onClick={() => onSelectPart(grove1.id)}>
            <line
              x1="286"
              y1="38"
              x2="286"
              y2="52"
              stroke={selectedPartId === grove1.id ? '#3B82F6' : '#1E252E'}
              strokeWidth="1"
            />
            <rect
              className="port-outline"
              x="206"
              y="14"
              width="160"
              height="24"
              rx="2"
              fill={selectedPartId === grove1.id ? '#151A21' : '#0D1014'}
              stroke={selectedPartId === grove1.id ? '#3B82F6' : '#222933'}
            />
            <text x="214" y="29" fill="#E5EAF0" fontSize="9.5" fontFamily="var(--font-mono)" fontWeight="600">
              Grove1
            </text>
            <text x="358" y="29" textAnchor="end" fill="#60A5FA" fontSize="9" fontFamily="var(--font-mono)">
              GP0/GP1
            </text>
          </g>
        )}

        {/* Center Raspberry Pi Pico Core */}
        <rect x="206" y="52" width="160" height="114" rx="2" fill="#0D1014" stroke="#2F3947" strokeWidth="1" />
        <rect x="268" y="48" width="36" height="8" rx="1" fill="#151A21" stroke="#3E4B5C" />
        <text x="286" y="84" textAnchor="middle" fill="#E5EAF0" fontSize="10.5" fontFamily="var(--font-mono)" fontWeight="600">
          RPi PICO
        </text>
        <text x="286" y="99" textAnchor="middle" fill="#647080" fontSize="9" fontFamily="var(--font-mono)">
          RP2040 · 133 MHz
        </text>

        {/* Onboard NeoPixel LEDs (GP18) */}
        <g className="svg-port-node" onClick={() => onSelectPart('NEOPIXEL')}>
          <rect
            className="port-outline"
            x="220"
            y="122"
            width="132"
            height="24"
            rx="2"
            fill={selectedPartId === 'NEOPIXEL' ? '#151A21' : '#000000'}
            stroke={selectedPartId === 'NEOPIXEL' ? '#3B82F6' : '#222933'}
          />
          <circle cx="234" cy="134" r="4" fill={neoColor} stroke="#475569" />
          <circle cx="247" cy="134" r="4" fill={neoColor} stroke="#475569" />
          <text x="260" y="137" fill="#98A4B3" fontSize="9" fontFamily="var(--font-mono)">
            RGB · GP18
          </text>
        </g>

        {/* Bottom Center: BTN1, BTN2, BUZZER */}
        {[
          { id: 'BTN1', sub: 'GP20', x: 206, active: Boolean(telemetry.buttons.BTN1), accent: '#3B82F6' },
          { id: 'BTN2', sub: 'GP21', x: 261, active: Boolean(telemetry.buttons.BTN2), accent: '#3B82F6' },
          { id: 'BUZZER', sub: 'GP22', x: 316, active: telemetry.buzzerActive, accent: '#F59E0B' },
        ].map((item) => {
          const sel = selectedPartId === item.id;
          return (
            <g key={item.id} className="svg-port-node" onClick={() => onSelectPart(item.id)}>
              <line x1={item.x + 25} y1="166" x2={item.x + 25} y2="178" stroke={sel ? '#3B82F6' : '#1E252E'} />
              <rect
                className="port-outline"
                x={item.x}
                y="178"
                width="50"
                height="34"
                rx="2"
                fill={sel || item.active ? '#151A21' : '#0D1014'}
                stroke={item.active ? item.accent : sel ? '#3B82F6' : '#222933'}
              />
              <text x={item.x + 25} y="193" textAnchor="middle" fill="#E5EAF0" fontSize="8.5" fontFamily="var(--font-mono)">
                {item.id === 'BUZZER' ? 'BUZ' : item.id}
              </text>
              <text x={item.x + 25} y="205" textAnchor="middle" fill="#647080" fontSize="8" fontFamily="var(--font-mono)">
                {item.sub}
              </text>
            </g>
          );
        })}

        {/* Right Top: Motors M1 & M2 */}
        {[
          { id: 'M1', pins: 'GP8/9', duty: m1Duty, y: 20 },
          { id: 'M2', pins: 'GP10/11', duty: m2Duty, y: 58 },
        ].map((m) => {
          const sel = selectedPartId === m.id;
          return (
            <g key={m.id} className="svg-port-node" onClick={() => onSelectPart(m.id)}>
              <line
                x1="366"
                y1={m.y + 15}
                x2="404"
                y2={m.y + 15}
                stroke={m.duty !== 0 ? '#22C55E' : sel ? '#3B82F6' : '#1E252E'}
                strokeWidth={sel || m.duty !== 0 ? '1.5' : '1'}
              />
              <rect
                className="port-outline"
                x="404"
                y={m.y}
                width="162"
                height="30"
                rx="2"
                fill={sel ? '#151A21' : '#0D1014'}
                stroke={m.duty !== 0 ? '#22C55E' : sel ? '#3B82F6' : '#222933'}
              />
              <text x="412" y={m.y + 13} fill="#E5EAF0" fontSize="9.5" fontFamily="var(--font-mono)" fontWeight="600">
                {m.id} · {m.pins}
              </text>
              <text x="558" y={m.y + 13} textAnchor="end" fill={m.duty !== 0 ? '#86EFAC' : '#647080'} fontSize="9.5" fontFamily="var(--font-mono)">
                {m.duty > 0 ? `+${m.duty}%` : `${m.duty}%`}
              </text>
              <rect x="412" y={m.y + 21} width="146" height="3" fill="#000000" />
              <rect
                x="412"
                y={m.y + 21}
                width={Math.round((Math.abs(m.duty) / 100) * 146)}
                height="3"
                fill={m.duty >= 0 ? '#3B82F6' : '#F59E0B'}
              />
            </g>
          );
        })}

        {/* Right Bottom: Servos S1..S4 */}
        {board.servos.map((s, idx) => {
          const y = 102 + idx * 28;
          const ang = telemetry.servos[s.id] ?? s.defaultAngle;
          const sel = selectedPartId === s.id;
          return (
            <g key={s.id} className="svg-port-node" onClick={() => onSelectPart(s.id)}>
              <line
                x1="366"
                y1={y + 11}
                x2="404"
                y2={y + 11}
                stroke={sel ? '#3B82F6' : '#1E252E'}
                strokeWidth={sel ? '1.5' : '1'}
              />
              <rect
                className="port-outline"
                x="404"
                y={y}
                width="162"
                height="22"
                rx="2"
                fill={sel ? '#151A21' : '#0D1014'}
                stroke={sel ? '#3B82F6' : '#222933'}
              />
              <text x="412" y={y + 14} fill="#E5EAF0" fontSize="9.5" fontFamily="var(--font-mono)">
                {s.id} · GP{s.pin}
              </text>
              <text x="558" y={y + 14} textAnchor="end" fill="#60A5FA" fontSize="9.5" fontFamily="var(--font-mono)">
                {ang}°
              </text>
            </g>
          );
        })}
      </svg>

      {selectedGrove?.sharedPinNote && (
        <div className="notice-box warn flex-row" style={{ fontSize: 11, padding: '5px 8px' }}>
          <AlertTriangle size={13} style={{ flexShrink: 0 }} />
          <span>
            <strong>{selectedGrove.label}:</strong> {selectedGrove.sharedPinNote}
          </span>
        </div>
      )}
    </div>
  );
};
