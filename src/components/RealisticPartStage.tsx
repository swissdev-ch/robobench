import React, { useState } from 'react';
import {
  Check,
  Code2,
  Info,
  Loader2,
  Play,
  Radio,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import type { AiCustomPart } from '../ai/byokClient';
import type { BoardProfile, DraftPinAssignment, ProbedI2CDevice, VerificationState } from '../boards/types';
import { useI18n } from '../i18n';
import type { ConnectionState, LiveTelemetry } from '../serial/types';

interface RealisticPartStageProps {
  board: BoardProfile;
  connectionState: ConnectionState;
  selectedPartId: string;
  telemetry: LiveTelemetry;
  i2cDevices: ProbedI2CDevice[];
  customAiParts: AiCustomPart[];
  isActive: boolean;
  sensorPolling: boolean;
  verificationMap: Record<string, VerificationState>;
  appliedDraftItems: DraftPinAssignment[];
  onSetVerification: (id: string, state: VerificationState) => void;
  onSetMotor: (motorId: string, speedPct: number) => void;
  onPulseMotor: (motorId: string) => void;
  onSetServo: (servoId: string, angle: number) => void;
  onSweepServo: (servoId: string) => void;
  onBeepBuzzer: () => void;
  onSetNeoPixel: (rgb: [number, number, number]) => void;
  onReadSensorsNow: () => void;
  onToggleSensorPolling: () => void;
  onProbeI2CRegs: (device: ProbedI2CDevice) => void;
  onSuggestDriver: (device: ProbedI2CDevice) => void;
  onRunCustomCode: (code: string) => Promise<string>;
  onOpenCustomCodeInEditor: (code: string) => void;
  onDeleteCustomAiPart: (id: string) => void;
}

export const RealisticPartStage: React.FC<RealisticPartStageProps> = ({
  board,
  connectionState,
  selectedPartId,
  telemetry,
  i2cDevices,
  customAiParts,
  isActive,
  sensorPolling,
  verificationMap,
  appliedDraftItems,
  onSetVerification,
  onSetMotor,
  onPulseMotor,
  onSetServo,
  onSweepServo,
  onBeepBuzzer,
  onSetNeoPixel,
  onReadSensorsNow,
  onToggleSensorPolling,
  onProbeI2CRegs,
  onSuggestDriver,
  onRunCustomCode,
  onOpenCustomCodeInEditor,
  onDeleteCustomAiPart,
}) => {
  const { locale, t } = useI18n();
  const isDe = locale === 'de';
  const [customReadouts, setCustomReadouts] = useState<Record<string, string>>({});
  const [customSliderVals, setCustomSliderVals] = useState<Record<string, number>>({});
  const [customBusyId, setCustomBusyId] = useState<string | null>(null);

  const renderSensorReadButtons = () =>
    connectionState === 'connected' ? (
      <div className="flex-row" style={{ gap: 6 }}>
        <button className="btn btn-sm" onClick={onReadSensorsNow}>
          <RefreshCw size={11} />
          <span>{locale === 'de' ? 'Jetzt lesen' : 'Read Now'}</span>
        </button>
        <button
          className={`btn btn-sm ${sensorPolling ? 'btn-active' : 'btn-ghost'}`}
          onClick={onToggleSensorPolling}
        >
          <Radio size={11} />
          <span>{sensorPolling ? 'Live 1Hz ON' : 'Live 1Hz'}</span>
        </button>
      </div>
    ) : null;

  const motor = board.motors.find((m) => m.id === selectedPartId);
  const servo = board.servos.find((s) => s.id === selectedPartId);
  const button = board.buttons.find((b) => b.id === selectedPartId);
  const grove = board.grovePorts.find((g) => g.id === selectedPartId);
  const draftItem = appliedDraftItems.find((d) => d.id === selectedPartId);

  const getStatus = (id: string, fallback: VerificationState): VerificationState =>
    verificationMap[id] ?? fallback;

  const renderConfirmToggle = (id: string, fallback: VerificationState) => {
    const state = getStatus(id, fallback);
    return (
      <div className="seg-toggle seg-toggle-sm" role="group" aria-label={t.hardware.status}>
        <button
          type="button"
          className={state === 'confirmed' ? 'active' : ''}
          onClick={() => onSetVerification(id, 'confirmed')}
          title={t.hardware.confirm}
        >
          <Check size={11} />
          <span>{t.hardware.confirmed}</span>
        </button>
        <button
          type="button"
          className={state !== 'confirmed' ? 'active' : ''}
          onClick={() => onSetVerification(id, 'unverified')}
          title={t.hardware.reject}
        >
          <X size={11} />
        </button>
      </div>
    );
  };

  // 1. REALISTIC DC GEARMOTOR (N20-style metal housing, gearbox, D-shaft, spoked hub/wheel)
  if (motor) {
    const duty = telemetry.motors[motor.id] ?? 0;
    const absDuty = Math.abs(duty);
    const spinSec = absDuty > 0 ? Math.max(0.24, 3.0 - (absDuty / 100) * 2.65) : 0;
    const spinAnim =
      duty > 0
        ? `rotorSpinCw ${spinSec.toFixed(2)}s linear infinite`
        : duty < 0
          ? `rotorSpinCcw ${spinSec.toFixed(2)}s linear infinite`
          : 'none';
    const rArc = 62;
    const circ = 2 * Math.PI * rArc;
    const dashLen = (absDuty / 100) * circ;
    const dirLabel =
      duty > 0 ? t.hardware.directionCw : duty < 0 ? t.hardware.directionCcw : t.hardware.directionIdle;

    return (
      <>
        <div className="part-canvas-frame">
          <svg viewBox="0 0 640 240" className="part-hero-svg" role="img" aria-label={motor.label}>
            {/* Reference baseline grid line */}
            <line x1="24" y1="208" x2="616" y2="208" stroke="#161C24" strokeWidth="1" />

            {/* Rear solder terminals (+ / -) */}
            <rect x="46" y="96" width="12" height="5" fill="#929FAE" />
            <rect x="46" y="139" width="12" height="5" fill="#929FAE" />
            <text x="36" y="102" fill="#5C6777" fontSize="9" fontFamily="var(--font-mono)">
              A
            </text>
            <text x="36" y="145" fill="#5C6777" fontSize="9" fontFamily="var(--font-mono)">
              B
            </text>

            {/* Plastic rear endbell */}
            <rect x="58" y="86" width="18" height="68" rx="2" fill="#12171F" stroke="#2C3545" strokeWidth="1.2" />

            {/* Brushed metal DC motor housing cylinder */}
            <rect x="76" y="84" width="114" height="72" rx="1" fill="#161D27" stroke="#3B4758" strokeWidth="1.3" />
            {/* Cooling vents & brushed seam lines */}
            <line x1="76" y1="96" x2="190" y2="96" stroke="#232C3A" strokeWidth="1" />
            <line x1="76" y1="144" x2="190" y2="144" stroke="#232C3A" strokeWidth="1" />
            <rect x="102" y="106" width="32" height="6" rx="3" fill="#0A0D12" stroke="#2C3545" />
            <rect x="102" y="128" width="32" height="6" rx="3" fill="#0A0D12" stroke="#2C3545" />
            <text x="133" y="122" textAnchor="middle" fill="#647080" fontSize="9" fontFamily="var(--font-mono)">
              N20 · {motor.id}
            </text>

            {/* Reduction Gearbox Housing Block + Mounting Tabs */}
            <rect x="190" y="76" width="66" height="88" rx="1" fill="#1D2430" stroke="#475569" strokeWidth="1.3" />
            {/* Top & bottom mounting flanges */}
            <rect x="200" y="64" width="46" height="12" fill="#12171F" stroke="#3B4758" />
            <circle cx="212" cy="70" r="2.5" fill="#000" stroke="#647080" />
            <circle cx="234" cy="70" r="2.5" fill="#000" stroke="#647080" />
            <rect x="200" y="164" width="46" height="12" fill="#12171F" stroke="#3B4758" />
            <circle cx="212" cy="170" r="2.5" fill="#000" stroke="#647080" />
            <circle cx="234" cy="170" r="2.5" fill="#000" stroke="#647080" />
            {/* Gearbox internal gear plate lines */}
            <line x1="208" y1="76" x2="208" y2="164" stroke="#2C3545" />
            <line x1="238" y1="76" x2="238" y2="164" stroke="#2C3545" />
            <circle cx="223" cy="100" r="8" fill="none" stroke="#3B4758" strokeDasharray="3 2" />
            <circle cx="223" cy="140" r="8" fill="none" stroke="#3B4758" strokeDasharray="3 2" />

            {/* Output Boss & Steel D-Shaft */}
            <rect x="256" y="106" width="12" height="28" fill="#2C3545" stroke="#475569" />
            <rect x="268" y="114" width="38" height="12" fill="#647080" stroke="#929FAE" strokeWidth="1" />
            <line x1="278" y1="117" x2="305" y2="117" stroke="#1E2530" strokeWidth="1.2" />

            {/* Front Hub & Spoked Wheel (End-On Precision Motion View) */}
            <g transform="translate(410, 120)">
              {/* PWM Duty Outer Arc */}
              <circle cx="0" cy="0" r={rArc} fill="none" stroke="#12171F" strokeWidth="6" />
              <circle
                cx="0"
                cy="0"
                r={rArc}
                fill="none"
                stroke={duty > 0 ? '#3B82F6' : duty < 0 ? '#F59E0B' : '#1E2530'}
                strokeWidth="6"
                strokeDasharray={`${dashLen} ${circ}`}
                transform="rotate(-90)"
                style={{ transition: 'stroke-dasharray 120ms linear' }}
              />

              {/* Directional Arrow Arc */}
              {duty !== 0 && (
                <g>
                  <path
                    d={duty > 0 ? 'M -24 -74 A 78 78 0 0 1 24 -74' : 'M 24 -74 A 78 78 0 0 0 -24 -74'}
                    fill="none"
                    stroke={duty > 0 ? '#60A5FA' : '#F59E0B'}
                    strokeWidth="1.5"
                  />
                  <polyline
                    points={duty > 0 ? '19,-78 25,-74 20,-69' : '-19,-78 -25,-74 -20,-69'}
                    fill="none"
                    stroke={duty > 0 ? '#60A5FA' : '#F59E0B'}
                    strokeWidth="1.5"
                  />
                </g>
              )}

              {/* Rotating Wheel / Spoked Hub */}
              <g style={{ transformOrigin: '0px 0px', animation: spinAnim }}>
                {/* Rubber tire outer ring */}
                <circle cx="0" cy="0" r="50" fill="#0A0D12" stroke="#3B4758" strokeWidth="5" />
                {/* Rim */}
                <circle cx="0" cy="0" r="42" fill="#12171F" stroke="#2C3545" strokeWidth="1.2" />
                {/* 6 Machined Spokes + Index Notch */}
                {[0, 60, 120, 180, 240, 300].map((deg) => (
                  <g key={deg} transform={`rotate(${deg})`}>
                    <rect x="-3" y="-40" width="6" height="26" rx="1" fill="#232D3B" stroke="#3B4758" strokeWidth="0.8" />
                    <line x1="0" y1="-48" x2="0" y2="-44" stroke="#647080" strokeWidth="1.5" />
                  </g>
                ))}
                {/* Bright index spoke for unambiguous rotation perception */}
                <line x1="0" y1="0" x2="0" y2="-40" stroke={absDuty > 0 ? '#60A5FA' : '#929FAE'} strokeWidth="2.5" />
                {/* D-shaft center hub */}
                <circle cx="0" cy="0" r="11" fill="#1D2430" stroke="#929FAE" strokeWidth="1.4" />
                <path d="M -4 -4 L 4 -4 L 4 2 L -4 2 Z" fill="#000" />
              </g>
            </g>

            {/* Right Telemetry Column */}
            <text x="506" y="78" fill="#5C6777" fontSize="9.5" fontFamily="var(--font-mono)">
              PWM DUTY
            </text>
            <text x="506" y="114" fill="#E6EBF2" fontSize="30" fontFamily="var(--font-mono)" fontWeight="600">
              {duty > 0 ? `+${duty}%` : `${duty}%`}
            </text>
            <text
              x="506"
              y="138"
              fill={duty > 0 ? '#60A5FA' : duty < 0 ? '#F59E0B' : '#5C6777'}
              fontSize="10.5"
              fontFamily="var(--font-mono)"
            >
              {dirLabel}
            </text>
            <text x="506" y="162" fill="#5C6777" fontSize="9.5" fontFamily="var(--font-mono)">
              GP{motor.pinA} / GP{motor.pinB}
            </text>
            <text x="506" y="178" fill="#5C6777" fontSize="9.5" fontFamily="var(--font-mono)">
              {motor.pwmFreq} Hz
            </text>
          </svg>
        </div>

        <div className="part-control-bar">
          <div className="part-slider-wrap">
            <span className="field-label" style={{ minWidth: 46 }}>
              {t.hardware.speed}
            </span>
            <input
              className="range-input"
              type="range"
              min={-100}
              max={100}
              step={5}
              disabled={!isActive}
              value={duty}
              onChange={(e) => onSetMotor(motor.id, Number(e.target.value))}
            />
            <span className="mono" style={{ minWidth: 48, textAlign: 'right', fontSize: 13 }}>
              {duty > 0 ? `+${duty}%` : `${duty}%`}
            </span>
          </div>

          <div className="flex-row" style={{ gap: 8 }}>
            <button className="btn btn-sm" disabled={!isActive} onClick={() => onPulseMotor(motor.id)}>
              <Zap size={12} />
              <span>{t.hardware.pulseVerify}</span>
            </button>
            <button className="btn btn-sm btn-ghost" disabled={!isActive} onClick={() => onSetMotor(motor.id, 0)}>
              <Square size={11} />
              <span>{t.hardware.stop}</span>
            </button>
            {renderConfirmToggle(motor.id, motor.verification)}
          </div>
        </div>
      </>
    );
  }

  // 2. REALISTIC HOBBY SERVO (Rectangular body, mounting ears, splined shaft, rotating multi-hole horn)
  if (servo) {
    const angle = telemetry.servos[servo.id] ?? servo.defaultAngle;
    const armRotation = angle - 90;
    const pulseUs = Math.round(500 + (angle / 180) * 2000);

    return (
      <>
        <div className="part-canvas-frame">
          <svg viewBox="0 0 640 240" className="part-hero-svg" role="img" aria-label={servo.label}>
            {/* Calibrated 0°..180° Protractor Arc */}
            <path d="M 122 146 A 98 98 0 0 1 318 146" fill="none" stroke="#1E2530" strokeWidth="1.5" />
            {[0, 30, 45, 60, 90, 120, 135, 150, 180].map((tick) => {
              const rad = ((tick - 180) * Math.PI) / 180;
              const isMajor = tick % 45 === 0;
              const rIn = isMajor ? 88 : 93;
              const rOut = 102;
              return (
                <line
                  key={tick}
                  x1={220 + Math.cos(rad) * rIn}
                  y1={146 + Math.sin(rad) * rIn}
                  x2={220 + Math.cos(rad) * rOut}
                  y2={146 + Math.sin(rad) * rOut}
                  stroke={isMajor ? '#647080' : '#2C3545'}
                  strokeWidth={isMajor ? '1.5' : '1'}
                />
              );
            })}
            <text x="106" y="150" textAnchor="end" fill="#647080" fontSize="9.5" fontFamily="var(--font-mono)">
              0°
            </text>
            <text x="220" y="34" textAnchor="middle" fill="#647080" fontSize="9.5" fontFamily="var(--font-mono)">
              90°
            </text>
            <text x="334" y="150" fill="#647080" fontSize="9.5" fontFamily="var(--font-mono)">
              180°
            </text>

            {/* Realistic Servo Body + Mounting Ears + Lead Cable */}
            {/* 3-wire servo lead exiting right */}
            <path d="M 278 196 L 316 196" stroke="#78350F" strokeWidth="2.5" />
            <path d="M 278 201 L 316 201" stroke="#991B1B" strokeWidth="2.5" />
            <path d="M 278 206 L 316 206" stroke="#D97706" strokeWidth="2.5" />

            {/* Side mounting ears with screw holes */}
            <rect x="136" y="150" width="26" height="10" rx="1" fill="#161D27" stroke="#3B4758" />
            <circle cx="146" cy="155" r="2.2" fill="#000" stroke="#647080" />
            <rect x="278" y="150" width="26" height="10" rx="1" fill="#161D27" stroke="#3B4758" />
            <circle cx="294" cy="155" r="2.2" fill="#000" stroke="#647080" />

            {/* Main Rectangular Servo Housing */}
            <rect x="162" y="136" width="116" height="82" rx="2" fill="#12171F" stroke="#3B4758" strokeWidth="1.4" />
            <line x1="162" y1="160" x2="278" y2="160" stroke="#222A36" strokeWidth="1" />
            <line x1="162" y1="204" x2="278" y2="204" stroke="#222A36" strokeWidth="1" />
            <text x="220" y="186" textAnchor="middle" fill="#5C6777" fontSize="9.5" fontFamily="var(--font-mono)">
              SERVO · {servo.id}
            </text>

            {/* Upper Gear Boss */}
            <circle cx="220" cy="146" r="22" fill="#18202B" stroke="#475569" strokeWidth="1.3" />

            {/* Smoothly Rotating Multi-Hole Servo Horn */}
            <g
              style={{
                transformOrigin: '220px 146px',
                transform: `rotate(${armRotation}deg)`,
                transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {/* Tapered horn arm */}
              <path
                d="M 210 146 L 214 66 A 6 6 0 0 1 226 66 L 230 146 Z"
                fill="#1E2633"
                stroke="#60A5FA"
                strokeWidth="1.6"
              />
              {/* Linkage holes along horn */}
              {[76, 90, 104, 118].map((hy) => (
                <circle key={hy} cx="220" cy={hy} r="2.3" fill="#000" stroke="#60A5FA" strokeWidth="0.9" />
              ))}
              {/* Splined output boss + center screw */}
              <circle cx="220" cy="146" r="11" fill="#12171F" stroke="#E6EBF2" strokeWidth="1.5" />
              <line x1="216" y1="146" x2="224" y2="146" stroke="#929FAE" strokeWidth="1.2" />
              <line x1="220" y1="142" x2="220" y2="150" stroke="#929FAE" strokeWidth="1.2" />
            </g>

            {/* Right Telemetry */}
            <text x="412" y="82" fill="#5C6777" fontSize="9.5" fontFamily="var(--font-mono)">
              TARGET ANGLE
            </text>
            <text x="412" y="120" fill="#E6EBF2" fontSize="34" fontFamily="var(--font-mono)" fontWeight="600">
              {angle}°
            </text>
            <text x="412" y="146" fill="#60A5FA" fontSize="11" fontFamily="var(--font-mono)">
              PULSE: {pulseUs} µs (50 Hz)
            </text>
            <text x="412" y="168" fill="#5C6777" fontSize="9.5" fontFamily="var(--font-mono)">
              PIN: GP{servo.pin} · LIMITS {servo.minAngle}°–{servo.maxAngle}°
            </text>
          </svg>
        </div>

        <div className="part-control-bar">
          <div className="part-slider-wrap">
            <span className="field-label" style={{ minWidth: 46 }}>
              {t.hardware.angle}
            </span>
            <input
              className="range-input"
              type="range"
              min={servo.minAngle}
              max={servo.maxAngle}
              step={5}
              disabled={!isActive}
              value={angle}
              onChange={(e) => onSetServo(servo.id, Number(e.target.value))}
            />
            <span className="mono" style={{ minWidth: 42, textAlign: 'right', fontSize: 13 }}>
              {angle}°
            </span>
          </div>

          <div className="flex-row" style={{ gap: 8 }}>
            <button
              type="button"
              className="btn btn-sm"
              disabled={!isActive}
              onClick={() => onSweepServo(servo.id)}
            >
              <Zap size={12} />
              <span>{t.hardware.sweepVerify}</span>
            </button>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              disabled={!isActive}
              onClick={() => onSetServo(servo.id, 90)}
            >
              <span>{t.hardware.centerServo}</span>
            </button>
            {renderConfirmToggle(servo.id, servo.verification)}
          </div>
        </div>
      </>
    );
  }

  // 3. REALISTIC ULTRASONIC SENSOR (HC-SR04 dual transducer cylinders + PCB + wavefronts + ruler)
  if (selectedPartId === 'sensor-ultra') {
    const hasReading = telemetry.ultrasonicCm >= 0;
    const cm = hasReading ? Math.max(0, Math.min(120, telemetry.ultrasonicCm)) : 40;
    const beamStartX = 166;
    const beamMaxW = 390;
    const targetX = beamStartX + (cm / 120) * beamMaxW;
    const threshX = beamStartX + (20 / 120) * beamMaxW;
    const closeAlert = hasReading && cm < 20;

    return (
      <>
        <div className="part-canvas-frame">
          <svg viewBox="0 0 640 240" className="part-hero-svg" role="img" aria-label="Ultrasonic HC-SR04">
            {/* 4-Pin Header (VCC, TRIG, ECHO, GND) */}
            {[82, 96, 110, 124].map((py, i) => (
              <g key={py}>
                <rect x="44" y={py} width="26" height="4" fill="#929FAE" />
                <text x="38" y={py + 4} textAnchor="end" fill="#5C6777" fontSize="8" fontFamily="var(--font-mono)">
                  {['VCC', 'TRG', 'ECH', 'GND'][i]}
                </text>
              </g>
            ))}

            {/* HC-SR04 PCB Board Edge */}
            <rect x="70" y="34" width="38" height="140" rx="2" fill="#0F1722" stroke="#3B4758" strokeWidth="1.4" />
            <circle cx="80" cy="44" r="3" fill="#000" stroke="#647080" />
            <circle cx="80" cy="164" r="3" fill="#000" stroke="#647080" />
            <rect x="82" y="92" width="12" height="24" fill="#18202B" stroke="#2C3545" />

            {/* Dual Metallic Transducer Cylinders (TX / RX) */}
            {[
              { cy: 70, tag: 'T' },
              { cy: 138, tag: 'R' },
            ].map((cyl) => (
              <g key={cyl.tag}>
                <rect x="108" y={cyl.cy - 22} width="54" height="44" rx="2" fill="#1B232E" stroke="#647080" strokeWidth="1.4" />
                <line x1="148" y1={cyl.cy - 22} x2="148" y2={cyl.cy + 22} stroke="#475569" />
                <rect x="162" y={cyl.cy - 19} width="4" height="38" fill="#929FAE" />
                <text x="128" y={cyl.cy + 4} textAnchor="middle" fill="#647080" fontSize="10" fontFamily="var(--font-mono)">
                  {cyl.tag}
                </text>
              </g>
            ))}

            {/* Acoustic Beam Cone */}
            <polygon
              points={`${beamStartX},70 ${targetX},32 ${targetX},176 ${beamStartX},138`}
              fill={closeAlert ? 'rgba(34, 197, 94, 0.11)' : 'rgba(59, 130, 246, 0.1)'}
              stroke={closeAlert ? '#22C55E' : '#3B82F6'}
              strokeWidth="1"
              style={{ transition: 'all 120ms linear' }}
            />

            {/* Concentric Wavefront Arcs inside cone */}
            {[0.25, 0.5, 0.75].map((frac) => {
              const x = beamStartX + (targetX - beamStartX) * frac;
              const spread = 24 + frac * 42;
              return (
                <path
                  key={frac}
                  d={`M ${x - 6} ${104 - spread} Q ${x + 6} 104 ${x - 6} ${104 + spread}`}
                  fill="none"
                  stroke={closeAlert ? '#22C55E' : '#60A5FA'}
                  strokeWidth="1"
                  opacity={0.45}
                />
              );
            })}

            {/* Threshold Line (20cm) */}
            <line x1={threshX} y1="26" x2={threshX} y2="188" stroke="#F59E0B" strokeDasharray="4 3" strokeWidth="1.2" />
            <text x={threshX + 5} y="36" fill="#F59E0B" fontSize="9" fontFamily="var(--font-mono)">
              20 cm
            </text>

            {/* Target Reflection Wall */}
            <rect
              x={targetX - 3}
              y="28"
              width="6"
              height="152"
              fill="#E6EBF2"
              style={{ transition: 'all 120ms linear' }}
            />

            {/* Calibrated Distance Ruler */}
            <line x1={beamStartX} y1="198" x2={beamStartX + beamMaxW} y2="198" stroke="#2C3545" strokeWidth="1.2" />
            {[0, 20, 40, 60, 80, 100, 120].map((mark) => {
              const x = beamStartX + (mark / 120) * beamMaxW;
              return (
                <g key={mark}>
                  <line x1={x} y1="194" x2={x} y2="203" stroke="#647080" />
                  <text x={x} y="218" textAnchor="middle" fill="#647080" fontSize="9" fontFamily="var(--font-mono)">
                    {mark}
                  </text>
                </g>
              );
            })}

            {/* Live Distance Readout */}
            <text x="616" y="42" textAnchor="end" fill="#E6EBF2" fontSize="22" fontFamily="var(--font-mono)" fontWeight="600">
              {hasReading ? `${cm.toFixed(1)} cm` : '—'}
            </text>
            <text x="616" y="58" textAnchor="end" fill="#5C6777" fontSize="9" fontFamily="var(--font-mono)">
              GP3 TRIG / GP2 ECHO
            </text>
          </svg>
        </div>

        <div className="part-control-bar">
          <div className="flex-row" style={{ gap: 10 }}>
            <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              HC-SR04 · {hasReading ? `${cm.toFixed(1)} cm` : locale === 'de' ? 'Kein Echo' : 'No echo'}
            </span>
            {renderSensorReadButtons()}
          </div>
          {renderConfirmToggle('sensor-ultra', 'unverified')}
        </div>
      </>
    );
  }

  // 4. REALISTIC COLOR SENSOR (VEML6040 PCB module + optical die window + R/G/B bars)
  if (selectedPartId === 'sensor-color') {
    const [r, g, b] = telemetry.colorRgb;
    return (
      <>
        <div className="part-canvas-frame">
          <svg viewBox="0 0 640 240" className="part-hero-svg" role="img" aria-label="VEML6040 Color Sensor">
            {/* PCB Module Silhouette */}
            <rect x="64" y="42" width="166" height="156" rx="4" fill="#0F1722" stroke="#3B4758" strokeWidth="1.5" />
            {/* Mounting holes */}
            <circle cx="80" cy="58" r="5" fill="#000" stroke="#647080" />
            <circle cx="214" cy="58" r="5" fill="#000" stroke="#647080" />
            <circle cx="80" cy="182" r="5" fill="#000" stroke="#647080" />
            <circle cx="214" cy="182" r="5" fill="#000" stroke="#647080" />
            {/* Grove 4-pin header top */}
            <rect x="112" y="34" width="70" height="14" rx="1" fill="#18202B" stroke="#475569" />
            {/* SMD Optical Sensor Window */}
            <rect x="106" y="78" width="82" height="82" rx="2" fill="#0A0D12" stroke="#475569" strokeWidth="1.4" />
            <rect x="118" y="90" width="58" height="58" rx="1" fill={`rgb(${r},${g},${b})`} stroke="#929FAE" strokeWidth="1" />
            <text x="147" y="182" textAnchor="middle" fill="#647080" fontSize="9" fontFamily="var(--font-mono)">
              VEML6040 · 0x10
            </text>

            {/* Right Spectral Channel Readouts */}
            <text x="278" y="64" fill="#5C6777" fontSize="9.5" fontFamily="var(--font-mono)">
              DETECTED DOMINANT HUE
            </text>
            <text x="278" y="92" fill="#E6EBF2" fontSize="22" fontFamily="var(--font-mono)" fontWeight="600">
              {telemetry.colorLabel.toUpperCase()}
            </text>

            {[
              { ch: 'RED', val: r, color: '#EF4444', y: 116 },
              { ch: 'GRN', val: g, color: '#22C55E', y: 146 },
              { ch: 'BLU', val: b, color: '#3B82F6', y: 176 },
            ].map((row) => (
              <g key={row.ch}>
                <text x="278" y={row.y + 10} fill="#929FAE" fontSize="10" fontFamily="var(--font-mono)">
                  {row.ch}
                </text>
                <rect x="316" y={row.y} width="220" height="12" fill="#0A0D12" stroke="#1E2530" />
                <rect
                  x="316"
                  y={row.y}
                  width={Math.round((row.val / 255) * 220)}
                  height="12"
                  fill={row.color}
                  style={{ transition: 'width 120ms linear' }}
                />
                <text x="580" y={row.y + 10} textAnchor="end" fill="#E6EBF2" fontSize="11" fontFamily="var(--font-mono)">
                  {row.val}
                </text>
              </g>
            ))}
          </svg>
        </div>

        <div className="part-control-bar">
          <div className="flex-row" style={{ gap: 10 }}>
            <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              SoftI2C GP6/GP26 · RGB({r}, {g}, {b})
            </span>
            {renderSensorReadButtons()}
          </div>
          {renderConfirmToggle('sensor-color', 'unverified')}
        </div>
      </>
    );
  }

  // 5. REALISTIC IR REFLECTANCE SENSOR (PCB + IR TX/RX diodes + reflection ray + ADC threshold bar)
  if (selectedPartId === 'sensor-reflect') {
    const hasAdc = telemetry.reflectanceAdc >= 0;
    const pct = hasAdc ? Math.min(100, (telemetry.reflectanceAdc / 65535) * 100) : 0;
    const surfaceLum = hasAdc ? Math.round(225 - (pct / 100) * 205) : 90;

    return (
      <>
        <div className="part-canvas-frame">
          <svg viewBox="0 0 640 240" className="part-hero-svg" role="img" aria-label="IR Reflectance Sensor">
            {/* IR Sensor PCB Module */}
            <rect x="78" y="34" width="144" height="62" rx="2" fill="#0F1722" stroke="#3B4758" strokeWidth="1.4" />
            <text x="150" y="54" textAnchor="middle" fill="#647080" fontSize="9" fontFamily="var(--font-mono)">
              IR REFLECT · GP27
            </text>
            {/* Emitter & Photodiode Lenses */}
            <circle cx="122" cy="96" r="10" fill="#1D2430" stroke="#60A5FA" strokeWidth="1.3" />
            <circle cx="178" cy="96" r="10" fill="#0A0D12" stroke="#929FAE" strokeWidth="1.3" />
            <text x="122" y="80" textAnchor="middle" fill="#60A5FA" fontSize="8" fontFamily="var(--font-mono)">
              IR TX
            </text>
            <text x="178" y="80" textAnchor="middle" fill="#929FAE" fontSize="8" fontFamily="var(--font-mono)">
              RX
            </text>

            {/* Reflection Rays */}
            <polyline
              points="122,106 150,174 178,106"
              fill="none"
              stroke={telemetry.reflectanceIsBlack ? '#5C6777' : '#60A5FA'}
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />

            {/* Target Surface Plate */}
            <rect
              x="64"
              y="174"
              width="172"
              height="24"
              rx="2"
              fill={`rgb(${surfaceLum},${surfaceLum},${surfaceLum})`}
              stroke="#3B4758"
            />

            {/* Right ADC Bar & Threshold */}
            <text x="284" y="66" fill="#5C6777" fontSize="9.5" fontFamily="var(--font-mono)">
              16-BIT ADC1 READOUT
            </text>
            <text x="284" y="102" fill="#E6EBF2" fontSize="28" fontFamily="var(--font-mono)" fontWeight="600">
              {hasAdc ? telemetry.reflectanceAdc : '—'}
            </text>
            <text
              x="576"
              y="98"
              textAnchor="end"
              fill={!hasAdc ? '#6C798C' : telemetry.reflectanceIsBlack ? '#F59E0B' : '#86EFAC'}
              fontSize="14"
              fontFamily="var(--font-mono)"
              fontWeight="600"
            >
              {!hasAdc ? '—' : telemetry.reflectanceIsBlack ? t.sim.blackDetected : t.sim.whiteDetected}
            </text>

            <rect x="284" y="132" width="292" height="16" fill="#0A0D12" stroke="#1E2530" />
            <rect
              x="284"
              y="132"
              width={Math.round((pct / 100) * 292)}
              height="16"
              fill={telemetry.reflectanceIsBlack ? '#F59E0B' : '#3B82F6'}
              style={{ transition: 'width 120ms linear' }}
            />
            <line x1="430" y1="122" x2="430" y2="158" stroke="#E6EBF2" strokeWidth="1.5" strokeDasharray="3 2" />
            <text x="430" y="174" textAnchor="middle" fill="#929FAE" fontSize="9.5" fontFamily="var(--font-mono)">
              {t.hardware.thresholdLabel}: 32768
            </text>
          </svg>
        </div>

        <div className="part-control-bar">
          <div className="flex-row" style={{ gap: 10 }}>
            <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Grove 6 · GP27 (ADC1) · {telemetry.reflectanceAdc >= 0 ? `${telemetry.reflectanceAdc} / 65535` : '—'}
            </span>
            {renderSensorReadButtons()}
          </div>
          {renderConfirmToggle('sensor-reflect', 'unverified')}
        </div>
      </>
    );
  }

  // 6. REALISTIC NEOPIXEL 5050 SMD RGB LEDs
  if (selectedPartId === 'NEOPIXEL' && board.neopixel) {
    const [r, g, b] = telemetry.neopixel;
    const fill = `rgb(${r},${g},${b})`;
    return (
      <>
        <div className="part-canvas-frame">
          <svg viewBox="0 0 640 240" className="part-hero-svg" role="img" aria-label="NeoPixel 5050 RGB">
            {[170, 320].map((cx, i) => (
              <g key={cx}>
                {/* SMD Gull-Wing Pads */}
                {[-26, 0, 26].map((dy) => (
                  <g key={dy}>
                    <rect x={cx - 48} y={114 + dy} width="10" height="8" fill="#647080" />
                    <rect x={cx + 38} y={114 + dy} width="10" height="8" fill="#647080" />
                  </g>
                ))}
                {/* 5050 Ceramic Package */}
                <rect x={cx - 38} y="78" width="76" height="76" rx="3" fill="#18202B" stroke="#3B4758" strokeWidth="1.4" />
                {/* Reflector Cup & Lens Dome */}
                <circle cx={cx} cy="116" r="28" fill="#0A0D12" stroke="#475569" strokeWidth="1.2" />
                <circle cx={cx} cy="116" r="21" fill={fill} stroke="#929FAE" strokeWidth="1" />
                <text x={cx} y="176" textAnchor="middle" fill="#647080" fontSize="9.5" fontFamily="var(--font-mono)">
                  WS2812 #{i}
                </text>
              </g>
            ))}

            <text x="430" y="96" fill="#5C6777" fontSize="9.5" fontFamily="var(--font-mono)">
              RGB OUTPUT
            </text>
            <text x="430" y="124" fill="#E6EBF2" fontSize="18" fontFamily="var(--font-mono)" fontWeight="600">
              {r}, {g}, {b}
            </text>
            <text x="430" y="148" fill="#5C6777" fontSize="9.5" fontFamily="var(--font-mono)">
              PIN: GP{board.neopixel.pin} · x{board.neopixel.count}
            </text>
          </svg>
        </div>

        <div className="part-control-bar">
          <div className="flex-row" style={{ gap: 8, flexWrap: 'wrap' }}>
            {[
              { label: t.programming.colorBlue, rgb: [0, 60, 180] as [number, number, number] },
              { label: t.programming.colorGreen, rgb: [0, 140, 40] as [number, number, number] },
              { label: t.programming.colorRed, rgb: [160, 20, 20] as [number, number, number] },
              { label: locale === 'de' ? 'Weiss' : 'White', rgb: [140, 140, 140] as [number, number, number] },
              { label: t.programming.colorOff, rgb: [0, 0, 0] as [number, number, number] },
            ].map((c) => (
              <button
                type="button"
                key={c.label}
                className="btn btn-sm"
                disabled={!isActive}
                onClick={() => onSetNeoPixel(c.rgb)}
              >
                {c.label}
              </button>
            ))}
          </div>
          {renderConfirmToggle('NEOPIXEL', 'confirmed')}
        </div>
      </>
    );
  }

  // 7. REALISTIC PIEZO BUZZER + WAVEFORM
  if (selectedPartId === 'BUZZER' && board.buzzer) {
    return (
      <>
        <div className="part-canvas-frame">
          <svg viewBox="0 0 640 240" className="part-hero-svg" role="img" aria-label="Piezo Buzzer">
            {/* Piezo Cylindrical Housing */}
            <circle cx="160" cy="120" r="66" fill="#12171F" stroke={telemetry.buzzerActive ? '#F59E0B' : '#3B4758'} strokeWidth="2" />
            <circle cx="160" cy="120" r="54" fill="#0A0D12" stroke="#2C3545" />
            {/* Acoustic Aperture */}
            <circle cx="160" cy="120" r="14" fill="#000" stroke="#647080" strokeWidth="1.5" />
            <text x="160" y="84" textAnchor="middle" fill="#647080" fontSize="13" fontFamily="var(--font-mono)">
              +
            </text>
            <text x="160" y="206" textAnchor="middle" fill="#5C6777" fontSize="9.5" fontFamily="var(--font-mono)">
              PIEZO · GP{board.buzzer.pin}
            </text>

            {/* Oscilloscope PWM Waveform */}
            <rect x="268" y="62" width="320" height="116" fill="#0A0D12" stroke="#1E2530" />
            <line x1="268" y1="120" x2="588" y2="120" stroke="#161C24" />
            <path
              className={telemetry.buzzerActive ? 'wave-active' : ''}
              d={
                telemetry.buzzerActive
                  ? 'M 278 120 L 296 120 L 296 84 L 324 84 L 324 156 L 352 156 L 352 84 L 380 84 L 380 156 L 408 156 L 408 84 L 436 84 L 436 156 L 464 156 L 464 84 L 492 84 L 492 156 L 520 156 L 520 84 L 548 84 L 548 120 L 578 120'
                  : 'M 278 120 L 578 120'
              }
              fill="none"
              stroke={telemetry.buzzerActive ? '#F59E0B' : '#475569'}
              strokeWidth="2"
            />
            <text x="428" y="198" textAnchor="middle" fill="#929FAE" fontSize="10" fontFamily="var(--font-mono)">
              {telemetry.buzzerActive ? `${telemetry.buzzerFreq || 1760} Hz · ACTIVE` : 'PWM IDLE (0%)'}
            </text>
          </svg>
        </div>

        <div className="part-control-bar">
          <button className="btn btn-sm" disabled={!isActive} onClick={onBeepBuzzer}>
            <Volume2 size={13} />
            <span>{t.hardware.beepVerify}</span>
          </button>
          {renderConfirmToggle('BUZZER', 'confirmed')}
        </div>
      </>
    );
  }

  // 8. REALISTIC TACTILE SWITCH (SMD Cap + SPST Schematic)
  if (button) {
    const pressed = Boolean(telemetry.buttons[button.id]);
    return (
      <>
        <div className="part-canvas-frame">
          <svg viewBox="0 0 640 240" className="part-hero-svg" role="img" aria-label={button.label}>
            {/* 4-pin SMD tactile button */}
            <rect x="92" y="84" width="12" height="10" fill="#647080" />
            <rect x="92" y="146" width="12" height="10" fill="#647080" />
            <rect x="196" y="84" width="12" height="10" fill="#647080" />
            <rect x="196" y="146" width="12" height="10" fill="#647080" />
            <rect x="104" y="72" width="92" height="96" rx="4" fill="#18202B" stroke="#3B4758" strokeWidth="1.5" />
            <circle cx="150" cy="120" r="28" fill={pressed ? '#1E3A5F' : '#0A0D12'} stroke={pressed ? '#3B82F6' : '#475569'} strokeWidth="2" />
            <text x="150" y="192" textAnchor="middle" fill="#647080" fontSize="9.5" fontFamily="var(--font-mono)">
              {button.id} · GP{button.pin}
            </text>

            {/* SPST Schematic Contact */}
            <line x1="278" y1="120" x2="366" y2="120" stroke={pressed ? '#3B82F6' : '#475569'} strokeWidth="2" />
            <line x1="458" y1="120" x2="546" y2="120" stroke={pressed ? '#3B82F6' : '#475569'} strokeWidth="2" />
            <circle cx="366" cy="120" r="5" fill="#0A0D12" stroke="#E6EBF2" strokeWidth="1.5" />
            <circle cx="458" cy="120" r="5" fill="#0A0D12" stroke="#E6EBF2" strokeWidth="1.5" />
            <line
              x1="366"
              y1="120"
              x2="458"
              y2={pressed ? '120' : '86'}
              stroke={pressed ? '#60A5FA' : '#E6EBF2'}
              strokeWidth="2.5"
              style={{ transition: 'all 100ms ease' }}
            />
            <text x="412" y="164" textAnchor="middle" fill={pressed ? '#60A5FA' : '#929FAE'} fontSize="11" fontFamily="var(--font-mono)">
              {pressed ? `${t.hardware.buttonPressed} (LOW 0)` : `${t.hardware.buttonIdle} (PULL_UP 1)`}
            </text>
          </svg>
        </div>

        <div className="part-control-bar">
          <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            {button.label} · Active-Low Pull-Up
          </span>
          {renderConfirmToggle(button.id, 'confirmed')}
        </div>
      </>
    );
  }

  // 8b. DISCOVERED I2C DEVICE INSPECTOR (e.g. VL53L0X, MPU6050, OLED, BME280, Unknown I2C)
  const probedI2C = i2cDevices.find(
    (d) => `i2c-${d.busId}-${d.address}` === selectedPartId
  );
  if (probedI2C) {
    const regs = probedI2C.whoAmI ? Object.entries(probedI2C.whoAmI) : [];
    return (
      <>
        <div
          className="part-canvas-frame"
          style={{ flexDirection: 'column', alignItems: 'stretch', gap: 14 }}
        >
          <div className="flex-between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 600 }}>
                {probedI2C.knownName ?? `I2C Device @ ${probedI2C.hexAddress}`}
              </div>
              <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                {probedI2C.soft ? 'SoftI2C' : 'I2C'} · SDA GP{probedI2C.sda} / SCL GP{probedI2C.scl} · {probedI2C.hexAddress}
              </div>
            </div>
            <span className={`status-tag ${probedI2C.verification}`}>
              <span className="status-tag-dot" />
              <span>
                {probedI2C.verification === 'confirmed'
                  ? t.hardware.confirmed
                  : probedI2C.verification === 'unknown'
                    ? t.hardware.unknown
                    : t.hardware.unverified}
              </span>
            </span>
          </div>

          {regs.length > 0 ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>{locale === 'de' ? 'Register' : 'Register'}</th>
                  <th>{locale === 'de' ? 'Wert (Hex)' : 'Value (Hex)'}</th>
                  <th>{locale === 'de' ? 'Dezimal' : 'Decimal'}</th>
                </tr>
              </thead>
              <tbody>
                {regs.map(([reg, val]) => (
                  <tr key={reg}>
                    <td className="mono">{reg}</td>
                    <td className="mono" style={{ color: 'var(--accent-bright)' }}>{val}</td>
                    <td className="mono" style={{ color: 'var(--text-secondary)' }}>{parseInt(val, 16)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="empty-state">
              {locale === 'de'
                ? 'Noch keine Register gelesen. Klicke auf „Register lesen“, um Werte direkt vom Sensor abzurufen.'
                : 'No registers read yet. Click "Probe Regs" to read live register values from this device.'}
            </div>
          )}
        </div>

        <div className="part-control-bar">
          <div className="flex-row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={!isActive}
              onClick={() => onProbeI2CRegs(probedI2C)}
            >
              <RefreshCw size={12} />
              <span>{t.scan.i2cProbeBtn}</span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onSuggestDriver(probedI2C)}
            >
              <Sparkles size={12} />
              <span>{t.scan.i2cSuggestDriver}</span>
            </button>
          </div>
          {renderConfirmToggle(selectedPartId, probedI2C.verification)}
        </div>
      </>
    );
  }

  // 8c. DYNAMIC AI-GENERATED CUSTOM HARDWARE CONTROL PANEL (for any unbuilt sensor / actuator)
  const customAiPart = customAiParts.find((p) => p.id === selectedPartId);
  if (customAiPart) {
    const runCtrl = async (ctrlId: string, code: string) => {
      setCustomBusyId(ctrlId);
      try {
        const out = await onRunCustomCode(code);
        setCustomReadouts((prev) => ({
          ...prev,
          [ctrlId]: out.trim() || (isDe ? 'Ausgeführt' : 'Executed'),
        }));
      } catch (err) {
        setCustomReadouts((prev) => ({
          ...prev,
          [ctrlId]: `ERR: ${err instanceof Error ? err.message : String(err)}`,
        }));
      } finally {
        setCustomBusyId(null);
      }
    };

    const combinedCode = customAiPart.controls
      .map((c) => {
        const snippet = c.type === 'slider' ? c.codeTemplate.replaceAll('{{value}}', String(c.defaultValue)) : c.code;
        return `# --- ${c.label} ---\n${snippet}`;
      })
      .join('\n\n');

    return (
      <>
        <div
          className="part-canvas-frame"
          style={{ flexDirection: 'column', alignItems: 'stretch', gap: 14 }}
        >
          <div className="notice-box info flex-row" style={{ alignItems: 'flex-start' }}>
            <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              {isDe
                ? 'Keine CAD-Animation verfügbar: Diese Steuerung wurde dynamisch per KI für dein individuelles Bauteil erzeugt, da es kein fest vorprogrammiertes RoboBench-Standardteil ist. Alle Befehle laufen direkt als MicroPython auf deinem Board.'
                : 'No CAD animation available: This control panel was generated dynamically by AI for your custom hardware because it is not a pre-built RoboBench part. All controls execute MicroPython directly on your board.'}
            </span>
          </div>

          {customAiPart.description && (
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
              {customAiPart.description}
            </p>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {customAiPart.controls.map((ctrl) => {
              const busy = customBusyId === ctrl.id;
              const readout = customReadouts[ctrl.id];

              if (ctrl.type === 'slider') {
                const val = customSliderVals[ctrl.id] ?? ctrl.defaultValue;
                return (
                  <div key={ctrl.id} className="part-control-bar" style={{ background: 'var(--bg-inset)' }}>
                    <div className="part-slider-wrap">
                      <span className="field-label" style={{ minWidth: 90 }}>
                        {ctrl.label}
                      </span>
                      <input
                        className="range-input"
                        type="range"
                        min={ctrl.min}
                        max={ctrl.max}
                        step={ctrl.step ?? 1}
                        disabled={!isActive}
                        value={val}
                        onChange={(e) => {
                          const nextVal = Number(e.target.value);
                          setCustomSliderVals((prev) => ({ ...prev, [ctrl.id]: nextVal }));
                        }}
                        onMouseUp={() => {
                          const code = ctrl.codeTemplate.replaceAll('{{value}}', String(val));
                          void runCtrl(ctrl.id, code);
                        }}
                        onTouchEnd={() => {
                          const code = ctrl.codeTemplate.replaceAll('{{value}}', String(val));
                          void runCtrl(ctrl.id, code);
                        }}
                      />
                      <span className="mono" style={{ minWidth: 56, textAlign: 'right' }}>
                        {val}
                        {ctrl.unit ?? ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={!isActive || busy}
                      onClick={() => {
                        const code = ctrl.codeTemplate.replaceAll('{{value}}', String(val));
                        void runCtrl(ctrl.id, code);
                      }}
                    >
                      {busy ? <Loader2 size={12} className="icon-spin" /> : <Play size={11} />}
                      <span>{isDe ? 'Senden' : 'Send'}</span>
                    </button>
                  </div>
                );
              }

              return (
                <div key={ctrl.id} className="part-control-bar" style={{ background: 'var(--bg-inset)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontWeight: 500, fontSize: 12.5 }}>{ctrl.label}</span>
                    {readout && (
                      <span
                        className="mono"
                        style={{
                          fontSize: 12,
                          color: readout.startsWith('ERR:')
                            ? 'var(--status-danger-text)'
                            : 'var(--accent-bright)',
                        }}
                      >
                        {readout}
                        {ctrl.type === 'read' && ctrl.unit && !readout.includes(ctrl.unit)
                          ? ` ${ctrl.unit}`
                          : ''}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className={`btn btn-sm ${ctrl.type === 'read' ? 'btn-active' : 'btn-primary'}`}
                    disabled={!isActive || busy}
                    onClick={() => void runCtrl(ctrl.id, ctrl.code)}
                  >
                    {busy ? (
                      <Loader2 size={12} className="icon-spin" />
                    ) : ctrl.type === 'read' ? (
                      <RefreshCw size={12} />
                    ) : (
                      <Play size={11} />
                    )}
                    <span>
                      {ctrl.type === 'read'
                        ? isDe
                          ? 'Auslesen'
                          : 'Read'
                        : isDe
                          ? 'Ausführen'
                          : 'Run'}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="part-control-bar">
          <div className="flex-row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onOpenCustomCodeInEditor(combinedCode)}
            >
              <Code2 size={12} />
              <span>{isDe ? 'Skript im Editor öffnen' : 'Open Script in Editor'}</span>
            </button>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => onDeleteCustomAiPart(customAiPart.id)}
            >
              <Trash2 size={12} />
              <span>{isDe ? 'Entfernen' : 'Remove'}</span>
            </button>
          </div>
          {renderConfirmToggle(customAiPart.id, 'unverified')}
        </div>
      </>
    );
  }

  // 9. GROVE 4-PIN CONNECTOR / AI DRAFT PORT
  const title = draftItem ? draftItem.deviceName : grove ? grove.label : selectedPartId;
  const pinsLabel = draftItem
    ? draftItem.portOrPins
    : grove
      ? `GP${grove.pins[0]} / GP${grove.pins[1]}`
      : '—';
  const notes = draftItem
    ? draftItem.notes
    : grove
      ? grove.sharedPinNote || grove.defaultDeviceHint || grove.capabilities.join(' · ')
      : '';
  const targetId = draftItem ? draftItem.id : grove ? grove.id : selectedPartId;
  const pin1 = grove ? `GP${grove.pins[0]}` : draftItem?.pins[0] !== undefined ? `GP${draftItem.pins[0]}` : 'SIG1';
  const pin2 = grove ? `GP${grove.pins[1]}` : draftItem?.pins[1] !== undefined ? `GP${draftItem.pins[1]}` : 'SIG2';

  return (
    <>
      <div className="part-canvas-frame">
        <svg viewBox="0 0 640 240" className="part-hero-svg" role="img" aria-label={title}>
          {/* 4-Pin Grove Shroud */}
          <rect x="82" y="64" width="212" height="112" rx="3" fill="#12171F" stroke="#3B4758" strokeWidth="1.5" />
          <rect x="164" y="56" width="48" height="12" fill="#18202B" stroke="#475569" />
          {[
            { x: 112, label: 'GND', col: '#5C6777' },
            { x: 158, label: '3V3', col: '#EF4444' },
            { x: 204, label: pin1, col: '#E6EBF2' },
            { x: 250, label: pin2, col: '#F59E0B' },
          ].map((p) => (
            <g key={p.label}>
              <rect x={p.x - 6} y="106" width="12" height="24" fill="#000" stroke={p.col} strokeWidth="1.4" />
              <rect x={p.x - 2} y="114" width="4" height="8" fill={p.col} />
              <text x={p.x} y="154" textAnchor="middle" fill={p.col} fontSize="9.5" fontFamily="var(--font-mono)">
                {p.label}
              </text>
            </g>
          ))}

          {/* Right Callout */}
          <text x="336" y="92" fill="#5C6777" fontSize="9.5" fontFamily="var(--font-mono)">
            EXPANSION PORT
          </text>
          <text x="336" y="122" fill="#E6EBF2" fontSize="18" fontFamily="var(--font-mono)" fontWeight="600">
            {title.slice(0, 26)}
          </text>
          <text x="336" y="148" fill="#60A5FA" fontSize="11" fontFamily="var(--font-mono)">
            {pinsLabel}
          </text>
          {notes && (
            <text x="336" y="172" fill="#929FAE" fontSize="10" fontFamily="var(--font-sans)">
              {notes.slice(0, 48)}
            </text>
          )}
        </svg>
      </div>

      <div className="part-control-bar">
        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{notes || pinsLabel}</span>
        {renderConfirmToggle(targetId, 'unverified')}
      </div>
    </>
  );
};
