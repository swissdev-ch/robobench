import React from 'react';
import { Check, Square, Volume2, X, Zap } from 'lucide-react';
import type { BoardProfile, DraftPinAssignment, VerificationState } from '../boards/types';
import { useI18n } from '../i18n';
import type { LiveTelemetry } from '../serial/types';

interface PartsAnimationStageProps {
  board: BoardProfile;
  selectedPartId: string;
  telemetry: LiveTelemetry;
  isActive: boolean;
  verificationMap: Record<string, VerificationState>;
  appliedDraftItems: DraftPinAssignment[];
  onSetVerification: (id: string, state: VerificationState) => void;
  onSetMotor: (motorId: string, speedPct: number) => void;
  onPulseMotor: (motorId: string) => void;
  onSetServo: (servoId: string, angle: number) => void;
  onSweepServo: (servoId: string) => void;
  onBeepBuzzer: () => void;
  onSetNeoPixel: (rgb: [number, number, number]) => void;
}

export const PartsAnimationStage: React.FC<PartsAnimationStageProps> = ({
  board,
  selectedPartId,
  telemetry,
  isActive,
  verificationMap,
  appliedDraftItems,
  onSetVerification,
  onSetMotor,
  onPulseMotor,
  onSetServo,
  onSweepServo,
  onBeepBuzzer,
  onSetNeoPixel,
}) => {
  const { t } = useI18n();

  const motor = board.motors.find((m) => m.id === selectedPartId);
  const servo = board.servos.find((s) => s.id === selectedPartId);
  const button = board.buttons.find((b) => b.id === selectedPartId);
  const grove = board.grovePorts.find((g) => g.id === selectedPartId);
  const draftItem = appliedDraftItems.find((d) => d.id === selectedPartId);

  const getStatus = (id: string, fallback: VerificationState): VerificationState =>
    verificationMap[id] ?? fallback;

  const renderVerifyBar = (id: string, fallback: VerificationState, extraAction?: React.ReactNode) => {
    const state = getStatus(id, fallback);
    return (
      <div className="flex-between" style={{ gap: 6 }}>
        <div className="flex-row" style={{ gap: 6 }}>
          {extraAction}
        </div>
        <div className="seg-toggle seg-toggle-sm" role="group" aria-label={t.hardware.status}>
          <button
            type="button"
            className={state === 'confirmed' ? 'active' : ''}
            onClick={() => onSetVerification(id, 'confirmed')}
            title={t.hardware.confirm}
          >
            <Check size={10} style={{ verticalAlign: 'middle' }} /> {t.hardware.confirmed}
          </button>
          <button
            type="button"
            className={state !== 'confirmed' ? 'active' : ''}
            onClick={() => onSetVerification(id, 'unverified')}
            title={t.hardware.reject}
          >
            <X size={10} style={{ verticalAlign: 'middle' }} />
          </button>
        </div>
      </div>
    );
  };

  // 1. DC MOTOR CAD ANIMATION
  if (motor) {
    const duty = telemetry.motors[motor.id] ?? 0;
    const absDuty = Math.abs(duty);
    const spinDuration = absDuty > 0 ? Math.max(0.28, 3.2 - (absDuty / 100) * 2.8) : 0;
    const spinAnim =
      duty > 0
        ? `rotorSpinCw ${spinDuration.toFixed(2)}s linear infinite`
        : duty < 0
          ? `rotorSpinCcw ${spinDuration.toFixed(2)}s linear infinite`
          : 'none';
    const radius = 38;
    const circumference = 2 * Math.PI * radius;
    const dashLen = (absDuty / 100) * circumference;
    const dirLabel =
      duty > 0 ? t.hardware.directionCw : duty < 0 ? t.hardware.directionCcw : t.hardware.directionIdle;

    return (
      <div className="stage-inspector-pane">
        <div className="flex-between">
          <span className="section-title">{t.hardware.partsStageTitle}</span>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            {motor.id} · GP{motor.pinA}/GP{motor.pinB}
          </span>
        </div>

        <svg viewBox="0 0 280 124" className="part-stage-svg" role="img" aria-label={motor.label}>
          {/* PWM duty ring */}
          <circle cx="76" cy="62" r={radius} fill="none" stroke="#151A21" strokeWidth="5" />
          <circle
            cx="76"
            cy="62"
            r={radius}
            fill="none"
            stroke={duty > 0 ? '#3B82F6' : duty < 0 ? '#F59E0B' : '#222933'}
            strokeWidth="5"
            strokeDasharray={`${dashLen} ${circumference}`}
            transform="rotate(-90 76 62)"
            style={{ transition: 'stroke-dasharray 120ms linear' }}
          />
          {/* Spinning CAD Rotor */}
          <g style={{ transformOrigin: '76px 62px', animation: spinAnim }}>
            <circle cx="76" cy="62" r="24" fill="#0D1014" stroke="#2F3947" strokeWidth="1.5" />
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <line
                key={deg}
                x1="76"
                y1="39"
                x2="76"
                y2="47"
                stroke={absDuty > 0 ? '#60A5FA' : '#475569'}
                strokeWidth="2.5"
                transform={`rotate(${deg} 76 62)`}
              />
            ))}
            <line x1="76" y1="62" x2="76" y2="44" stroke="#E5EAF0" strokeWidth="2" />
            <circle cx="76" cy="62" r="5" fill="#151A21" stroke="#E5EAF0" strokeWidth="1.5" />
          </g>

          {/* Direction arc indicator */}
          {duty !== 0 && (
            <path
              d={duty > 0 ? 'M 64 14 A 50 50 0 0 1 88 14' : 'M 88 14 A 50 50 0 0 0 64 14'}
              fill="none"
              stroke={duty > 0 ? '#60A5FA' : '#F59E0B'}
              strokeWidth="1.5"
            />
          )}

          {/* Live Readout Block */}
          <text x="142" y="42" fill="#647080" fontSize="9.5" fontFamily="var(--font-mono)">
            PWM DUTY
          </text>
          <text x="142" y="68" fill="#E5EAF0" fontSize="24" fontFamily="var(--font-mono)" fontWeight="600">
            {duty > 0 ? `+${duty}%` : `${duty}%`}
          </text>
          <text
            x="142"
            y="88"
            fill={duty > 0 ? '#60A5FA' : duty < 0 ? '#F59E0B' : '#647080'}
            fontSize="10"
            fontFamily="var(--font-mono)"
          >
            {dirLabel}
          </text>
          <text x="142" y="104" fill="#647080" fontSize="9" fontFamily="var(--font-mono)">
            FREQ: {motor.pwmFreq} Hz
          </text>
        </svg>

        {renderVerifyBar(
          motor.id,
          motor.verification,
          <>
            <button className="btn btn-sm" disabled={!isActive} onClick={() => onPulseMotor(motor.id)}>
              <Zap size={11} />
              <span>{t.hardware.pulseVerify}</span>
            </button>
            <button className="btn btn-sm btn-ghost" disabled={!isActive} onClick={() => onSetMotor(motor.id, 0)}>
              <Square size={10} />
              <span>{t.hardware.stop}</span>
            </button>
          </>
        )}
      </div>
    );
  }

  // 2. SERVO CAD ANIMATION
  if (servo) {
    const angle = telemetry.servos[servo.id] ?? servo.defaultAngle;
    const armRotation = angle - 90; // -90 (0°) to +90 (180°)

    return (
      <div className="stage-inspector-pane">
        <div className="flex-between">
          <span className="section-title">{t.hardware.partsStageTitle}</span>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            {servo.id} · GP{servo.pin}
          </span>
        </div>

        <svg viewBox="0 0 280 124" className="part-stage-svg" role="img" aria-label={servo.label}>
          {/* Protractor scale arc (0° to 180°) */}
          <path d="M 32 82 A 48 48 0 0 1 128 82" fill="none" stroke="#222933" strokeWidth="1.5" />
          {[0, 45, 90, 135, 180].map((tick) => {
            const rad = ((tick - 180) * Math.PI) / 180;
            const x1 = 80 + Math.cos(rad) * 44;
            const y1 = 82 + Math.sin(rad) * 44;
            const x2 = 80 + Math.cos(rad) * 51;
            const y2 = 82 + Math.sin(rad) * 51;
            return <line key={tick} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#475569" strokeWidth="1.2" />;
          })}
          <text x="20" y="92" fill="#647080" fontSize="8.5" fontFamily="var(--font-mono)">
            0°
          </text>
          <text x="80" y="25" textAnchor="middle" fill="#647080" fontSize="8.5" fontFamily="var(--font-mono)">
            90°
          </text>
          <text x="134" y="92" fill="#647080" fontSize="8.5" fontFamily="var(--font-mono)">
            180°
          </text>

          {/* Servo body */}
          <rect x="54" y="76" width="52" height="30" rx="2" fill="#0D1014" stroke="#2F3947" strokeWidth="1.2" />

          {/* Smooth Rotating Servo Horn */}
          <g
            style={{
              transformOrigin: '80px 82px',
              transform: `rotate(${armRotation}deg)`,
              transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <path d="M 75 82 L 77 38 L 83 38 L 85 82 Z" fill="#151A21" stroke="#60A5FA" strokeWidth="1.5" />
            <circle cx="80" cy="45" r="2" fill="#60A5FA" />
            <circle cx="80" cy="82" r="6" fill="#0D1014" stroke="#E5EAF0" strokeWidth="1.5" />
          </g>

          {/* Telemetry */}
          <text x="164" y="42" fill="#647080" fontSize="9.5" fontFamily="var(--font-mono)">
            TARGET ANGLE
          </text>
          <text x="164" y="70" fill="#E5EAF0" fontSize="24" fontFamily="var(--font-mono)" fontWeight="600">
            {angle}°
          </text>
          <text x="164" y="90" fill="#60A5FA" fontSize="9.5" fontFamily="var(--font-mono)">
            50 Hz · {Math.round(500 + (angle / 180) * 2000)} µs
          </text>
        </svg>

        {renderVerifyBar(
          servo.id,
          servo.verification,
          <>
            <button className="btn btn-sm" disabled={!isActive} onClick={() => onSweepServo(servo.id)}>
              {t.hardware.sweepVerify}
            </button>
            <button className="btn btn-sm btn-ghost" disabled={!isActive} onClick={() => onSetServo(servo.id, 90)}>
              {t.hardware.centerServo}
            </button>
          </>
        )}
      </div>
    );
  }

  // 3. ULTRASONIC SENSOR ANIMATION
  if (selectedPartId === 'sensor-ultra') {
    const cm = Math.max(0, Math.min(120, telemetry.ultrasonicCm));
    const targetX = 52 + (cm / 120) * 198;
    const threshX = 52 + (20 / 120) * 198;
    const closeAlert = cm < 20;

    return (
      <div className="stage-inspector-pane">
        <div className="flex-between">
          <span className="section-title">{t.hardware.partsStageTitle}</span>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            HC-SR04 · GP3/GP2
          </span>
        </div>

        <svg viewBox="0 0 280 124" className="part-stage-svg" role="img" aria-label="Ultrasonic Beam">
          {/* Sensor module */}
          <rect x="14" y="28" width="24" height="54" rx="2" fill="#0D1014" stroke="#2F3947" />
          <circle cx="26" cy="43" r="6" fill="#000" stroke="#647080" />
          <circle cx="26" cy="67" r="6" fill="#000" stroke="#647080" />

          {/* Acoustic beam cone clipped at targetX */}
          <polygon
            points={`38,44 ${targetX},22 ${targetX},88 38,66`}
            fill={closeAlert ? 'rgba(34, 197, 94, 0.14)' : 'rgba(59, 130, 246, 0.12)'}
            stroke={closeAlert ? '#22C55E' : '#3B82F6'}
            strokeWidth="1"
            style={{ transition: 'all 120ms linear' }}
          />

          {/* Threshold line (20cm) */}
          <line x1={threshX} y1="18" x2={threshX} y2="96" stroke="#F59E0B" strokeDasharray="3 3" strokeWidth="1" />
          <text x={threshX + 3} y="25" fill="#F59E0B" fontSize="8" fontFamily="var(--font-mono)">
            20cm
          </text>

          {/* Moving target barrier */}
          <line
            x1={targetX}
            y1="20"
            x2={targetX}
            y2="90"
            stroke="#E5EAF0"
            strokeWidth="2.5"
            style={{ transition: 'all 120ms linear' }}
          />

          {/* Distance ruler */}
          <line x1="52" y1="100" x2="250" y2="100" stroke="#2F3947" strokeWidth="1" />
          {[0, 30, 60, 90, 120].map((mark) => {
            const x = 52 + (mark / 120) * 198;
            return (
              <g key={mark}>
                <line x1={x} y1="97" x2={x} y2="103" stroke="#475569" />
                <text x={x} y="114" textAnchor="middle" fill="#647080" fontSize="8" fontFamily="var(--font-mono)">
                  {mark}
                </text>
              </g>
            );
          })}

          <text x="268" y="26" textAnchor="end" fill="#E5EAF0" fontSize="14" fontFamily="var(--font-mono)" fontWeight="600">
            {cm.toFixed(1)} cm
          </text>
        </svg>

        {renderVerifyBar('sensor-ultra', 'unverified')}
      </div>
    );
  }

  // 4. COLOR SENSOR ANIMATION
  if (selectedPartId === 'sensor-color') {
    const [r, g, b] = telemetry.colorRgb;
    return (
      <div className="stage-inspector-pane">
        <div className="flex-between">
          <span className="section-title">{t.hardware.partsStageTitle}</span>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            VEML6040 · 0x10
          </span>
        </div>

        <svg viewBox="0 0 280 124" className="part-stage-svg" role="img" aria-label="Color Sensor">
          {/* Optical swatch chip */}
          <rect x="16" y="20" width="68" height="68" rx="2" fill={`rgb(${r},${g},${b})`} stroke="#2F3947" strokeWidth="1.5" />
          <text x="50" y="104" textAnchor="middle" fill="#E5EAF0" fontSize="10" fontFamily="var(--font-mono)" fontWeight="600">
            {telemetry.colorLabel.toUpperCase()}
          </text>

          {/* RGB Channel Bars */}
          {[
            { ch: 'R', val: r, color: '#EF4444', y: 26 },
            { ch: 'G', val: g, color: '#22C55E', y: 54 },
            { ch: 'B', val: b, color: '#3B82F6', y: 82 },
          ].map((row) => (
            <g key={row.ch}>
              <text x="102" y={row.y + 9} fill="#98A4B3" fontSize="10" fontFamily="var(--font-mono)">
                {row.ch}
              </text>
              <rect x="118" y={row.y} width="114" height="10" fill="#0D1014" stroke="#222933" />
              <rect
                x="118"
                y={row.y}
                width={Math.round((row.val / 255) * 114)}
                height="10"
                fill={row.color}
                style={{ transition: 'width 120ms linear' }}
              />
              <text x="266" y={row.y + 9} textAnchor="end" fill="#E5EAF0" fontSize="10" fontFamily="var(--font-mono)">
                {row.val}
              </text>
            </g>
          ))}
        </svg>

        {renderVerifyBar('sensor-color', 'unverified')}
      </div>
    );
  }

  // 5. REFLECTANCE SENSOR ANIMATION
  if (selectedPartId === 'sensor-reflect') {
    const pct = Math.min(100, (telemetry.reflectanceAdc / 65535) * 100);
    const barW = Math.round((pct / 100) * 236);
    const surfaceLum = Math.round(220 - (pct / 100) * 200);

    return (
      <div className="stage-inspector-pane">
        <div className="flex-between">
          <span className="section-title">{t.hardware.partsStageTitle}</span>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            IR ADC1 · GP27
          </span>
        </div>

        <svg viewBox="0 0 280 124" className="part-stage-svg" role="img" aria-label="Reflectance Sensor">
          {/* Surface preview swatch */}
          <rect
            x="22"
            y="18"
            width="44"
            height="34"
            rx="2"
            fill={`rgb(${surfaceLum},${surfaceLum},${surfaceLum})`}
            stroke="#2F3947"
          />
          <text x="78" y="32" fill="#647080" fontSize="9" fontFamily="var(--font-mono)">
            16-BIT ADC
          </text>
          <text x="78" y="51" fill="#E5EAF0" fontSize="18" fontFamily="var(--font-mono)" fontWeight="600">
            {telemetry.reflectanceAdc}
          </text>
          <text
            x="258"
            y="48"
            textAnchor="end"
            fill={telemetry.reflectanceIsBlack ? '#F59E0B' : '#86EFAC'}
            fontSize="11"
            fontFamily="var(--font-mono)"
            fontWeight="600"
          >
            {telemetry.reflectanceIsBlack ? t.sim.blackDetected : t.sim.whiteDetected}
          </text>

          {/* ADC Bar + Threshold marker at 50% (32768) */}
          <rect x="22" y="74" width="236" height="12" fill="#0D1014" stroke="#222933" />
          <rect
            x="22"
            y="74"
            width={barW}
            height="12"
            fill={telemetry.reflectanceIsBlack ? '#F59E0B' : '#3B82F6'}
            style={{ transition: 'width 120ms linear' }}
          />
          <line x1="140" y1="68" x2="140" y2="94" stroke="#E5EAF0" strokeWidth="1.5" strokeDasharray="2 2" />
          <text x="140" y="108" textAnchor="middle" fill="#98A4B3" fontSize="8.5" fontFamily="var(--font-mono)">
            {t.hardware.thresholdLabel}: 32768
          </text>
        </svg>

        {renderVerifyBar('sensor-reflect', 'unverified')}
      </div>
    );
  }

  // 6. NEOPIXEL ANIMATION
  if (selectedPartId === 'NEOPIXEL' && board.neopixel) {
    const [r, g, b] = telemetry.neopixel;
    const fill = `rgb(${r},${g},${b})`;
    return (
      <div className="stage-inspector-pane">
        <div className="flex-between">
          <span className="section-title">{t.hardware.partsStageTitle}</span>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            NeoPixel · GP{board.neopixel.pin} (x{board.neopixel.count})
          </span>
        </div>

        <svg viewBox="0 0 280 124" className="part-stage-svg" role="img" aria-label="NeoPixel LEDs">
          {[96, 184].map((cx, i) => (
            <g key={cx}>
              <rect x={cx - 22} y="24" width="44" height="44" rx="2" fill="#0D1014" stroke="#2F3947" />
              <circle cx={cx} cy="46" r="14" fill={fill} stroke="#475569" strokeWidth="1.5" />
              <text x={cx} y="84" textAnchor="middle" fill="#647080" fontSize="9" fontFamily="var(--font-mono)">
                LED {i}
              </text>
            </g>
          ))}
          <text x="140" y="108" textAnchor="middle" fill="#98A4B3" fontSize="10" fontFamily="var(--font-mono)">
            RGB({r}, {g}, {b})
          </text>
        </svg>

        <div className="flex-row" style={{ gap: 5 }}>
          {[
            { label: 'Blue', rgb: [0, 60, 180] as [number, number, number] },
            { label: 'Green', rgb: [0, 140, 40] as [number, number, number] },
            { label: 'Red', rgb: [160, 20, 20] as [number, number, number] },
            { label: 'Off', rgb: [0, 0, 0] as [number, number, number] },
          ].map((c) => (
            <button key={c.label} className="btn btn-sm" style={{ flex: 1 }} disabled={!isActive} onClick={() => onSetNeoPixel(c.rgb)}>
              {c.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // 7. BUZZER WAVEFORM ANIMATION
  if (selectedPartId === 'BUZZER' && board.buzzer) {
    return (
      <div className="stage-inspector-pane">
        <div className="flex-between">
          <span className="section-title">{t.hardware.partsStageTitle}</span>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            Piezo · GP{board.buzzer.pin}
          </span>
        </div>

        <svg viewBox="0 0 280 124" className="part-stage-svg" role="img" aria-label="Buzzer Waveform">
          <line x1="16" y1="62" x2="264" y2="62" stroke="#1A212B" strokeWidth="1" />
          <path
            className={telemetry.buzzerActive ? 'wave-active' : ''}
            d={
              telemetry.buzzerActive
                ? 'M 16 62 L 32 62 L 32 32 L 56 32 L 56 92 L 80 92 L 80 32 L 104 32 L 104 92 L 128 92 L 128 32 L 152 32 L 152 92 L 176 92 L 176 32 L 200 32 L 200 92 L 224 92 L 224 32 L 248 32 L 248 62 L 264 62'
                : 'M 16 62 L 264 62'
            }
            fill="none"
            stroke={telemetry.buzzerActive ? '#F59E0B' : '#475569'}
            strokeWidth="2"
          />
          <text x="140" y="112" textAnchor="middle" fill="#98A4B3" fontSize="10" fontFamily="var(--font-mono)">
            {telemetry.buzzerActive ? `${telemetry.buzzerFreq || 1760} Hz · ACTIVE` : 'PWM IDLE (0%)'}
          </text>
        </svg>

        <div className="flex-between">
          <button className="btn btn-sm" disabled={!isActive} onClick={onBeepBuzzer}>
            <Volume2 size={12} />
            <span>{t.hardware.beepVerify}</span>
          </button>
          <span className={`status-tag ${telemetry.buzzerActive ? 'unverified' : ''}`}>
            <span className="status-tag-dot" />
            {telemetry.buzzerActive ? 'ACTIVE' : 'IDLE'}
          </span>
        </div>
      </div>
    );
  }

  // 8. TACTILE BUTTON SCHEMATIC
  if (button) {
    const pressed = Boolean(telemetry.buttons[button.id]);
    return (
      <div className="stage-inspector-pane">
        <div className="flex-between">
          <span className="section-title">{t.hardware.partsStageTitle}</span>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            {button.id} · GP{button.pin}
          </span>
        </div>

        <svg viewBox="0 0 280 124" className="part-stage-svg" role="img" aria-label={button.label}>
          <line x1="36" y1="66" x2="108" y2="66" stroke={pressed ? '#3B82F6' : '#475569'} strokeWidth="2" />
          <line x1="172" y1="66" x2="244" y2="66" stroke={pressed ? '#3B82F6' : '#475569'} strokeWidth="2" />
          <circle cx="108" cy="66" r="4" fill="#0D1014" stroke="#E5EAF0" strokeWidth="1.5" />
          <circle cx="172" cy="66" r="4" fill="#0D1014" stroke="#E5EAF0" strokeWidth="1.5" />
          <line
            x1="108"
            y1="66"
            x2="172"
            y2={pressed ? '66' : '42'}
            stroke={pressed ? '#60A5FA' : '#E5EAF0'}
            strokeWidth="2.5"
            style={{ transition: 'all 100ms ease' }}
          />
          <text x="140" y="102" textAnchor="middle" fill={pressed ? '#60A5FA' : '#647080'} fontSize="10.5" fontFamily="var(--font-mono)">
            {pressed ? `${t.hardware.buttonPressed} (LOW 0)` : `${t.hardware.buttonIdle} (PULL_UP 1)`}
          </text>
        </svg>

        <div className="flex-between">
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Active-Low Pull-Up
          </span>
          <span className={`status-tag ${pressed ? 'info' : ''}`}>
            <span className="status-tag-dot" />
            {pressed ? t.hardware.buttonPressed : t.hardware.buttonIdle}
          </span>
        </div>
      </div>
    );
  }

  // 9. GROVE PORT / AI DRAFT ITEM / FALLBACK TERMINAL VIEW
  const title = draftItem ? draftItem.deviceName : grove ? grove.label : selectedPartId;
  const pinStr = draftItem
    ? draftItem.portOrPins
    : grove
      ? `GP${grove.pins[0]} / GP${grove.pins[1]}`
      : '—';
  const subtext = draftItem
    ? draftItem.notes
    : grove
      ? grove.defaultDeviceHint || grove.capabilities.join(' · ')
      : t.hardware.clickToInspect;
  const targetId = draftItem ? draftItem.id : grove ? grove.id : selectedPartId;

  return (
    <div className="stage-inspector-pane">
      <div className="flex-between">
        <span className="section-title">{t.hardware.partsStageTitle}</span>
        <span className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
          {pinStr}
        </span>
      </div>

      <svg viewBox="0 0 280 124" className="part-stage-svg" role="img" aria-label={title}>
        <rect x="24" y="22" width="232" height="78" rx="2" fill="#0D1014" stroke="#222933" />
        <text x="140" y="50" textAnchor="middle" fill="#E5EAF0" fontSize="12" fontFamily="var(--font-mono)" fontWeight="600">
          {title.slice(0, 30)}
        </text>
        <text x="140" y="70" textAnchor="middle" fill="#60A5FA" fontSize="10" fontFamily="var(--font-mono)">
          {pinStr}
        </text>
        <text x="140" y="88" textAnchor="middle" fill="#647080" fontSize="9" fontFamily="var(--font-mono)">
          {subtext.slice(0, 42)}
        </text>
      </svg>

      {renderVerifyBar(targetId, 'unverified')}
    </div>
  );
};
