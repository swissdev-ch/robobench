import React, { useState } from 'react';
import {
  Activity,
  Camera,
  Check,
  Cpu,
  FileCode2,
  Radar,
  Sparkles,
  Square,
  Volume2,
  Zap,
} from 'lucide-react';
import type {
  BoardProfile,
  BoardSystemInfo,
  DraftPinAssignment,
  InspectedFileInfo,
  PinDeltaSample,
  ProbedI2CDevice,
  VerificationState,
  WiringDraftMapping,
} from '../boards/types';
import { useI18n } from '../i18n';
import type { ConnectionState, LiveTelemetry } from '../serial/types';
import { BoardDiagram } from './BoardDiagram';
import { PartsAnimationStage } from './PartsAnimationStage';

export type HardwareTabId = 'bench' | 'scan' | 'photo';

interface HardwarePanelProps {
  activeTab: HardwareTabId;
  onChangeTab: (tab: HardwareTabId) => void;
  board: BoardProfile;
  connectionState: ConnectionState;
  telemetry: LiveTelemetry;
  verificationMap: Record<string, VerificationState>;
  onSetVerification: (id: string, state: VerificationState) => void;
  onSetMotor: (motorId: string, speedPct: number) => void;
  onPulseMotor: (motorId: string) => void;
  onSetServo: (servoId: string, angle: number) => void;
  onSweepServo: (servoId: string) => void;
  onStopAllMotors: () => void;
  onBeepBuzzer: () => void;
  onSetNeoPixel: (rgb: [number, number, number]) => void;
  // Stage 1 Scan
  isScanning: boolean;
  systemInfo: BoardSystemInfo | null;
  i2cDevices: ProbedI2CDevice[];
  inspectedFiles: InspectedFileInfo[];
  deltaSamples: PinDeltaSample[];
  hasBaseline: boolean;
  onRunFullScan: () => void;
  onProbeI2CRegs: (device: ProbedI2CDevice) => void;
  onSuggestDriver: (device: ProbedI2CDevice) => void;
  onCaptureBaseline: () => void;
  onSampleDelta: () => void;
  // Stage 2 Photo / Draft
  hasByokKey: boolean;
  isAnalyzingPhoto: boolean;
  photoError: string | null;
  wiringDraft: WiringDraftMapping | null;
  appliedDraftItems: DraftPinAssignment[];
  onAnalyzePhoto: (imageDataUrl: string, notes: string) => void;
  onLoadDemoDraft: () => void;
  onUpdateDraftAssignment: (id: string, patch: Partial<DraftPinAssignment>) => void;
  onApplyDraftToPanel: () => void;
  onInsertDriverSnippet: (code: string) => void;
  onOpenByok: () => void;
}

export const HardwarePanel: React.FC<HardwarePanelProps> = ({
  activeTab,
  onChangeTab,
  board,
  connectionState,
  telemetry,
  verificationMap,
  onSetVerification,
  onSetMotor,
  onPulseMotor,
  onSetServo,
  onSweepServo,
  onStopAllMotors,
  onBeepBuzzer,
  onSetNeoPixel,
  isScanning,
  systemInfo,
  i2cDevices,
  inspectedFiles,
  deltaSamples,
  hasBaseline,
  onRunFullScan,
  onProbeI2CRegs,
  onSuggestDriver,
  onCaptureBaseline,
  onSampleDelta,
  hasByokKey,
  isAnalyzingPhoto,
  photoError,
  wiringDraft,
  appliedDraftItems,
  onAnalyzePhoto,
  onLoadDemoDraft,
  onUpdateDraftAssignment,
  onApplyDraftToPanel,
  onInsertDriverSnippet,
  onOpenByok,
}) => {
  const { t } = useI18n();
  const [selectedPartId, setSelectedPartId] = useState<string>(board.motors[0]?.id ?? 'M1');
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoNotes, setPhotoNotes] = useState('');

  const isActive = connectionState === 'connected' || connectionState === 'simulated';

  const getStatus = (id: string, fallback: VerificationState): VerificationState =>
    verificationMap[id] ?? fallback;

  const toggleConfirm = (id: string, fallback: VerificationState) => {
    const cur = getStatus(id, fallback);
    onSetVerification(id, cur === 'confirmed' ? 'unverified' : 'confirmed');
  };

  const renderStatusTag = (state: VerificationState, onClick?: () => void) => {
    const label =
      state === 'confirmed'
        ? t.hardware.confirmed
        : state === 'unknown'
          ? t.hardware.unknown
          : t.hardware.unverified;

    if (onClick) {
      return (
        <button
          type="button"
          className={`status-tag ${state}`}
          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
          onClick={(e) => {
            e.stopPropagation();
            onClick();
          }}
          title={state === 'confirmed' ? t.hardware.reject : t.hardware.confirm}
        >
          <span className="status-tag-dot" />
          <span>{label}</span>
        </button>
      );
    }

    return (
      <span className={`status-tag ${state}`}>
        <span className="status-tag-dot" />
        <span>{label}</span>
      </span>
    );
  };

  const handlePhotoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const colorLabelText =
    telemetry.colorLabel === 'blue'
      ? t.hardware.colorBlue
      : telemetry.colorLabel === 'red'
        ? t.hardware.colorRed
        : telemetry.colorLabel === 'green'
          ? t.hardware.colorGreen
          : t.hardware.colorNeutral;

  return (
    <section className="pane pane-left">
      <div className="pane-header">
        <div className="pane-tabs" role="tablist">
          <button
            role="tab"
            aria-selected={activeTab === 'bench'}
            className={`pane-tab ${activeTab === 'bench' ? 'active' : ''}`}
            onClick={() => onChangeTab('bench')}
          >
            <Cpu size={13} />
            <span>{t.hardware.tabBench}</span>
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'scan'}
            className={`pane-tab ${activeTab === 'scan' ? 'active' : ''}`}
            onClick={() => onChangeTab('scan')}
          >
            <Radar size={13} />
            <span>{t.hardware.tabScan}</span>
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'photo'}
            className={`pane-tab ${activeTab === 'photo' ? 'active' : ''}`}
            onClick={() => onChangeTab('photo')}
          >
            <Camera size={13} />
            <span>{t.hardware.tabPhoto}</span>
          </button>
        </div>

        <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
          {board.id}
        </span>
      </div>

      <div className="pane-body">
        {activeTab === 'bench' && (
          <>
            {/* Split Stage: Clean Board Schematic + Dedicated Parts Animation Inspector */}
            <div className="hardware-stage-split">
              <BoardDiagram
                board={board}
                telemetry={telemetry}
                selectedPartId={selectedPartId}
                onSelectPart={setSelectedPartId}
              />
              <PartsAnimationStage
                board={board}
                selectedPartId={selectedPartId}
                telemetry={telemetry}
                isActive={isActive}
                verificationMap={verificationMap}
                appliedDraftItems={appliedDraftItems}
                onSetVerification={onSetVerification}
                onSetMotor={onSetMotor}
                onPulseMotor={onPulseMotor}
                onSetServo={onSetServo}
                onSweepServo={onSweepServo}
                onBeepBuzzer={onBeepBuzzer}
                onSetNeoPixel={onSetNeoPixel}
              />
            </div>

            {!isActive && (
              <div className="notice-box" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                {t.hardware.noActiveConnection}
              </div>
            )}

            {/* DC Motors Table */}
            <div className="section-block">
              <div className="section-bar">
                <span className="section-title">{t.hardware.motorsSection}</span>
                <button className="btn btn-sm btn-ghost" onClick={onStopAllMotors} disabled={!isActive}>
                  <Square size={10} />
                  <span>{t.hardware.stopAll}</span>
                </button>
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: '24%' }}>ID / {t.hardware.pins}</th>
                    <th style={{ width: '40%' }}>{t.hardware.speed}</th>
                    <th style={{ width: '18%' }}>{t.hardware.status}</th>
                    <th style={{ width: '18%', textAlign: 'right' }}>{t.hardware.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {board.motors.map((m) => {
                    const duty = telemetry.motors[m.id] ?? 0;
                    const vState = getStatus(m.id, m.verification);
                    return (
                      <tr
                        key={m.id}
                        className={`clickable ${selectedPartId === m.id ? 'selected' : ''}`}
                        onClick={() => setSelectedPartId(m.id)}
                      >
                        <td>
                          <span className="mono" style={{ fontWeight: 600 }}>
                            {m.id}
                          </span>{' '}
                          <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            GP{m.pinA}/{m.pinB}
                          </span>
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="flex-row" style={{ gap: 10 }}>
                            <input
                              className="range-input"
                              type="range"
                              min={-100}
                              max={100}
                              step={5}
                              disabled={!isActive}
                              value={duty}
                              onChange={(e) => {
                                setSelectedPartId(m.id);
                                onSetMotor(m.id, Number(e.target.value));
                              }}
                            />
                            <span className="mono" style={{ minWidth: 46, textAlign: 'right', fontSize: 12 }}>
                              {duty > 0 ? `+${duty}%` : `${duty}%`}
                            </span>
                          </div>
                        </td>
                        <td>{renderStatusTag(vState, () => toggleConfirm(m.id, m.verification))}</td>
                        <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                          <div className="flex-row" style={{ justifyContent: 'flex-end', gap: 2 }}>
                            <button
                              className="btn btn-sm btn-ghost"
                              disabled={!isActive}
                              onClick={() => {
                                setSelectedPartId(m.id);
                                onPulseMotor(m.id);
                              }}
                            >
                              <Zap size={11} />
                              <span>{t.hardware.pulseVerify}</span>
                            </button>
                            {duty !== 0 && (
                              <button
                                className="btn btn-icon-sm btn-ghost"
                                disabled={!isActive}
                                onClick={() => onSetMotor(m.id, 0)}
                                title={t.hardware.stop}
                              >
                                <Square size={10} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Servos Table */}
            <div className="section-block">
              <div className="section-bar">
                <span className="section-title">{t.hardware.servosSection}</span>
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: '24%' }}>ID / {t.hardware.pins}</th>
                    <th style={{ width: '40%' }}>{t.hardware.angle}</th>
                    <th style={{ width: '18%' }}>{t.hardware.status}</th>
                    <th style={{ width: '18%', textAlign: 'right' }}>{t.hardware.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {board.servos.map((s) => {
                    const angle = telemetry.servos[s.id] ?? s.defaultAngle;
                    const vState = getStatus(s.id, s.verification);
                    return (
                      <tr
                        key={s.id}
                        className={`clickable ${selectedPartId === s.id ? 'selected' : ''}`}
                        onClick={() => setSelectedPartId(s.id)}
                      >
                        <td>
                          <span className="mono" style={{ fontWeight: 600 }}>
                            {s.id}
                          </span>{' '}
                          <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            GP{s.pin}
                          </span>
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="flex-row" style={{ gap: 10 }}>
                            <input
                              className="range-input"
                              type="range"
                              min={s.minAngle}
                              max={s.maxAngle}
                              step={5}
                              disabled={!isActive}
                              value={angle}
                              onChange={(e) => {
                                setSelectedPartId(s.id);
                                onSetServo(s.id, Number(e.target.value));
                              }}
                            />
                            <span className="mono" style={{ minWidth: 40, textAlign: 'right', fontSize: 12 }}>
                              {angle}°
                            </span>
                          </div>
                        </td>
                        <td>{renderStatusTag(vState, () => toggleConfirm(s.id, s.verification))}</td>
                        <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                          <button
                            className="btn btn-sm btn-ghost"
                            disabled={!isActive}
                            onClick={() => {
                              setSelectedPartId(s.id);
                              onSweepServo(s.id);
                            }}
                          >
                            {t.hardware.sweepVerify}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Live Sensors & Telemetry Table */}
            <div className="section-block">
              <div className="section-bar">
                <span className="section-title">{t.hardware.sensorsSection}</span>
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: '34%' }}>Sensor / Port</th>
                    <th style={{ width: '44%' }}>{t.hardware.value}</th>
                    <th style={{ width: '22%' }}>{t.hardware.status}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    className={`clickable ${selectedPartId === 'sensor-ultra' ? 'selected' : ''}`}
                    onClick={() => setSelectedPartId('sensor-ultra')}
                  >
                    <td>
                      <div>Ultrasonic (HC-SR04)</div>
                      <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                        Grove2 · GP3 / GP2
                      </div>
                    </td>
                    <td>
                      <div className="flex-row" style={{ gap: 10 }}>
                        <div className="meter-track" style={{ flex: 1 }}>
                          <div
                            className={`meter-fill ${telemetry.ultrasonicCm < 20 ? 'ok' : ''}`}
                            style={{ width: `${Math.min(100, (telemetry.ultrasonicCm / 120) * 100)}%` }}
                          />
                        </div>
                        <span className="mono" style={{ minWidth: 62, textAlign: 'right' }}>
                          {telemetry.ultrasonicCm.toFixed(1)} cm
                        </span>
                      </div>
                    </td>
                    <td>
                      {renderStatusTag(getStatus('sensor-ultra', 'unverified'), () =>
                        toggleConfirm('sensor-ultra', 'unverified')
                      )}
                    </td>
                  </tr>

                  <tr
                    className={`clickable ${selectedPartId === 'sensor-color' ? 'selected' : ''}`}
                    onClick={() => setSelectedPartId('sensor-color')}
                  >
                    <td>
                      <div>Color (VEML6040)</div>
                      <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                        Grove5 · SoftI2C 0x10
                      </div>
                    </td>
                    <td>
                      <div className="flex-row" style={{ gap: 8 }}>
                        <span
                          style={{
                            width: 12,
                            height: 12,
                            border: '1px solid var(--border-strong)',
                            background: `rgb(${telemetry.colorRgb.join(',')})`,
                            display: 'inline-block',
                          }}
                        />
                        <span className="mono" style={{ fontWeight: 600 }}>
                          {colorLabelText}
                        </span>
                        <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {telemetry.colorRgb.join(', ')}
                        </span>
                      </div>
                    </td>
                    <td>
                      {renderStatusTag(getStatus('sensor-color', 'unverified'), () =>
                        toggleConfirm('sensor-color', 'unverified')
                      )}
                    </td>
                  </tr>

                  <tr
                    className={`clickable ${selectedPartId === 'sensor-reflect' ? 'selected' : ''}`}
                    onClick={() => setSelectedPartId('sensor-reflect')}
                  >
                    <td>
                      <div>IR Reflectance</div>
                      <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                        Grove6 · GP27 (ADC1)
                      </div>
                    </td>
                    <td>
                      <div className="flex-row" style={{ gap: 10 }}>
                        <div className="meter-track" style={{ flex: 1 }}>
                          <div
                            className={`meter-fill ${telemetry.reflectanceIsBlack ? 'warn' : ''}`}
                            style={{ width: `${(telemetry.reflectanceAdc / 65535) * 100}%` }}
                          />
                        </div>
                        <span className="mono" style={{ minWidth: 96, textAlign: 'right', fontSize: 11.5 }}>
                          {telemetry.reflectanceAdc}{' '}
                          <span style={{ color: telemetry.reflectanceIsBlack ? '#F59E0B' : 'var(--text-muted)' }}>
                            {telemetry.reflectanceIsBlack ? t.sim.blackDetected : t.sim.whiteDetected}
                          </span>
                        </span>
                      </div>
                    </td>
                    <td>
                      {renderStatusTag(getStatus('sensor-reflect', 'unverified'), () =>
                        toggleConfirm('sensor-reflect', 'unverified')
                      )}
                    </td>
                  </tr>

                  {appliedDraftItems.map((item) => (
                    <tr
                      key={item.id}
                      className={`clickable ${selectedPartId === item.id ? 'selected' : ''}`}
                      onClick={() => setSelectedPartId(item.id)}
                    >
                      <td>
                        <div>{item.deviceName}</div>
                        <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                          {item.portOrPins} · {Math.round(item.confidence * 100)}%
                        </div>
                      </td>
                      <td style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{item.notes}</td>
                      <td>
                        {renderStatusTag(getStatus(item.id, item.verification), () =>
                          toggleConfirm(item.id, item.verification)
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Quiet Onboard Peripherals Strip */}
            <div className="section-block">
              <div className="section-bar">
                <span className="section-title">{t.hardware.onboardSection}</span>
              </div>
              <div
                style={{
                  padding: '8px 12px',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 12,
                  alignItems: 'center',
                }}
              >
                {board.neopixel && (
                  <button
                    className={`btn btn-sm ${selectedPartId === 'NEOPIXEL' ? 'btn-active' : 'btn-ghost'}`}
                    onClick={() => setSelectedPartId('NEOPIXEL')}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: `rgb(${telemetry.neopixel.join(',')})`,
                        border: '1px solid var(--border-strong)',
                      }}
                    />
                    <span className="mono">NeoPixel GP{board.neopixel.pin}</span>
                  </button>
                )}

                {board.buzzer && (
                  <button
                    className={`btn btn-sm ${selectedPartId === 'BUZZER' ? 'btn-active' : 'btn-ghost'}`}
                    disabled={!isActive}
                    onClick={() => {
                      setSelectedPartId('BUZZER');
                      onBeepBuzzer();
                    }}
                  >
                    <Volume2 size={12} />
                    <span className="mono">
                      {t.hardware.beepVerify} GP{board.buzzer.pin}
                    </span>
                  </button>
                )}

                {board.buttons.map((b) => {
                  const pressed = Boolean(telemetry.buttons[b.id]);
                  return (
                    <button
                      key={b.id}
                      className={`btn btn-sm ${selectedPartId === b.id ? 'btn-active' : 'btn-ghost'}`}
                      onClick={() => setSelectedPartId(b.id)}
                    >
                      <span className={`status-tag ${pressed ? 'info' : ''}`}>
                        <span className="status-tag-dot" />
                        <span>
                          {b.id} GP{b.pin}: {pressed ? t.hardware.buttonPressed : t.hardware.buttonIdle}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {activeTab === 'scan' && (
          <div>
            <div className="section-bar">
              <div>
                <div className="section-title">{t.scan.stage1Title}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  {t.scan.stage1Desc}
                </div>
              </div>
              <button className="btn btn-primary" disabled={!isActive || isScanning} onClick={onRunFullScan}>
                <Radar size={13} />
                <span>{isScanning ? t.scan.scanning : t.scan.runFullScan}</span>
              </button>
            </div>

            {systemInfo && (
              <div className="section-block" style={{ padding: '9px 12px' }}>
                <div className="field-label" style={{ marginBottom: 3 }}>
                  {t.scan.systemInfo}
                </div>
                <div className="mono" style={{ fontSize: 12 }}>
                  {systemInfo.machine} · {systemInfo.implementation} ({systemInfo.sysname} {systemInfo.release})
                </div>
                <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {systemInfo.version}
                </div>
              </div>
            )}

            <div className="section-block">
              <div className="section-bar">
                <span className="section-title">{t.scan.i2cBusTitle}</span>
              </div>
              {i2cDevices.length === 0 ? (
                <div style={{ padding: 12, color: 'var(--text-muted)', fontSize: 12 }}>
                  {t.scan.i2cEmpty}
                </div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t.scan.i2cAddr}</th>
                      <th>{t.scan.i2cBus}</th>
                      <th>{t.scan.i2cDetected}</th>
                      <th>{t.scan.i2cWhoAmI}</th>
                      <th style={{ textAlign: 'right' }}>{t.hardware.actions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {i2cDevices.map((dev) => (
                      <tr key={`${dev.busId}-${dev.address}`}>
                        <td className="mono" style={{ fontWeight: 600 }}>
                          {dev.hexAddress}
                        </td>
                        <td className="mono" style={{ fontSize: 11 }}>
                          {dev.soft ? 'SoftI2C' : 'I2C'} GP{dev.sda}/{dev.scl}
                        </td>
                        <td>
                          <div>{dev.knownName ?? `Unknown I2C device @ ${dev.hexAddress}`}</div>
                          <div style={{ marginTop: 2 }}>{renderStatusTag(dev.verification)}</div>
                        </td>
                        <td className="mono" style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                          {dev.whoAmI && Object.keys(dev.whoAmI).length > 0
                            ? Object.entries(dev.whoAmI)
                                .map(([k, v]) => `${k}:${v}`)
                                .join(' ')
                            : '—'}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="flex-row" style={{ justifyContent: 'flex-end', gap: 4 }}>
                            <button
                              className="btn btn-sm btn-ghost"
                              disabled={!isActive}
                              onClick={() => onProbeI2CRegs(dev)}
                            >
                              {t.scan.i2cProbeBtn}
                            </button>
                            <button
                              className="btn btn-sm btn-active"
                              onClick={() => onSuggestDriver(dev)}
                            >
                              <Sparkles size={11} />
                              <span>{t.scan.i2cSuggestDriver}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="section-block">
              <div className="section-bar">
                <span className="section-title">{t.scan.fsTitle}</span>
              </div>
              {inspectedFiles.length === 0 ? (
                <div style={{ padding: 12, color: 'var(--text-muted)', fontSize: 12 }}>
                  {t.scan.fsEmpty}
                </div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t.scan.fsFile}</th>
                      <th>{t.scan.fsSize}</th>
                      <th>{t.scan.fsImports}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inspectedFiles.map((f) => (
                      <tr key={f.path}>
                        <td className="mono" style={{ fontWeight: 600 }}>
                          {f.path}
                        </td>
                        <td className="mono" style={{ color: 'var(--text-muted)' }}>
                          {f.size} B
                        </td>
                        <td>
                          <div className="mono" style={{ fontSize: 11 }}>
                            {f.imports.length > 0 ? f.imports.join(', ') : '—'}
                          </div>
                          {f.pinHints.length > 0 && (
                            <div className="mono" style={{ fontSize: 10.5, color: 'var(--accent-bright)' }}>
                              {f.pinHints.map((p) => `GP${p}`).join(' ')}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="section-block">
              <div className="section-bar">
                <div>
                  <div className="section-title">
                    <Activity size={12} />
                    <span>{t.scan.deltaTitle}</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                    {t.scan.deltaDesc}
                  </div>
                </div>
                <div className="flex-row" style={{ gap: 6 }}>
                  <button className="btn btn-sm" disabled={!isActive} onClick={onCaptureBaseline}>
                    {t.scan.captureBaseline}
                  </button>
                  <button
                    className="btn btn-sm btn-primary"
                    disabled={!isActive || !hasBaseline}
                    onClick={onSampleDelta}
                  >
                    {t.scan.captureDelta}
                  </button>
                </div>
              </div>

              {deltaSamples.length > 0 && (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t.scan.deltaPin}</th>
                      <th>{t.scan.deltaBaseline}</th>
                      <th>{t.scan.deltaCurrent}</th>
                      <th>{t.scan.deltaChange}</th>
                      <th>{t.scan.deltaState}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deltaSamples.map((s) => (
                      <tr key={`${s.mode}-${s.pin}`} className={s.reacting ? 'selected' : ''}>
                        <td className="mono" style={{ fontWeight: 600 }}>
                          GP{s.pin} ({s.mode})
                        </td>
                        <td className="mono">{s.baseline}</td>
                        <td className="mono">{s.current}</td>
                        <td className="mono" style={{ color: s.reacting ? '#86EFAC' : 'var(--text-muted)' }}>
                          {s.delta >= 0 ? `+${s.delta}` : s.delta}
                        </td>
                        <td>
                          <span className={`status-tag ${s.reacting ? 'confirmed pulse-active' : ''}`}>
                            <span className="status-tag-dot" />
                            <span>{s.reacting ? t.scan.deltaReacting : t.scan.deltaQuiet}</span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {activeTab === 'photo' && (
          <div>
            <div className="section-bar">
              <div>
                <div className="section-title">{t.photo.stage2Title}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  {t.photo.stage2Desc}
                </div>
              </div>
            </div>

            <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {!hasByokKey && (
                <div className="notice-box info flex-between">
                  <span>{t.photo.noKeyHint}</span>
                  <button className="btn btn-sm" onClick={onOpenByok}>
                    {t.app.byokSettings}
                  </button>
                </div>
              )}

              <div className="field-group">
                <label className="field-label">{t.photo.uploadLabel}</label>
                <input
                  type="file"
                  accept="image/*"
                  className="input"
                  style={{ paddingTop: 4 }}
                  onChange={handlePhotoFile}
                />
              </div>

              {photoPreview && (
                <div style={{ border: '1px solid var(--border-subtle)', background: '#000', padding: 6 }}>
                  <img
                    src={photoPreview}
                    alt="Uploaded wiring preview"
                    style={{ maxHeight: 165, maxWidth: '100%', display: 'block', margin: '0 auto' }}
                  />
                </div>
              )}

              <div className="field-group">
                <label className="field-label">{t.photo.boardContextLabel}</label>
                <textarea
                  className="textarea"
                  rows={2}
                  value={photoNotes}
                  onChange={(e) => setPhotoNotes(e.target.value)}
                  placeholder={t.photo.boardContextPlaceholder}
                />
              </div>

              <div className="flex-row" style={{ flexWrap: 'wrap' }}>
                <button
                  className="btn btn-primary"
                  disabled={!photoPreview || !hasByokKey || isAnalyzingPhoto}
                  onClick={() => photoPreview && onAnalyzePhoto(photoPreview, photoNotes)}
                >
                  <Sparkles size={13} />
                  <span>{isAnalyzingPhoto ? t.photo.analyzing : t.photo.analyzeBtn}</span>
                </button>
                <button className="btn" onClick={onLoadDemoDraft}>
                  <span>{t.photo.loadDemoDraft}</span>
                </button>
              </div>

              {photoError && <div className="notice-box warn">{photoError}</div>}
            </div>

            {wiringDraft && (
              <div className="section-block">
                <div className="section-bar">
                  <span className="section-title">{t.photo.draftHeader}</span>
                  <span className="status-tag unverified">
                    <span className="status-tag-dot" />
                    <span>
                      {t.photo.confidence}: {Math.round(wiringDraft.confidence * 100)}%
                    </span>
                  </span>
                </div>

                <div style={{ padding: '9px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className="mono" style={{ fontSize: 12 }}>
                    <strong>{t.photo.boardGuess}:</strong> {wiringDraft.boardGuess}
                  </div>

                  {wiringDraft.warnings.length > 0 && (
                    <div className="notice-box warn">
                      <div className="field-label" style={{ color: '#FCD34D', marginBottom: 4 }}>
                        {t.photo.warnings}
                      </div>
                      <ul style={{ margin: 0, paddingLeft: 16 }}>
                        {wiringDraft.warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="notice-box" style={{ fontSize: 11.5 }}>
                    {t.photo.verifyHint}
                  </div>
                </div>

                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Port / Pins</th>
                      <th>Device Guess</th>
                      <th>{t.hardware.status}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {wiringDraft.pinAssignments.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <input
                            className="input-quiet mono"
                            style={{ width: '100%' }}
                            value={item.portOrPins}
                            onChange={(e) =>
                              onUpdateDraftAssignment(item.id, { portOrPins: e.target.value })
                            }
                          />
                        </td>
                        <td>
                          <input
                            className="input-quiet"
                            style={{ width: '100%' }}
                            value={item.deviceName}
                            onChange={(e) =>
                              onUpdateDraftAssignment(item.id, { deviceName: e.target.value })
                            }
                          />
                        </td>
                        <td>
                          <span className="status-tag unverified">
                            <span className="status-tag-dot" />
                            <span>
                              {t.hardware.unverified} ({Math.round(item.confidence * 100)}%)
                            </span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className="flex-row" style={{ flexWrap: 'wrap' }}>
                    <button className="btn btn-primary" onClick={onApplyDraftToPanel}>
                      <Check size={13} />
                      <span>{t.photo.applyDraft}</span>
                    </button>
                    <button
                      className="btn"
                      onClick={() => onInsertDriverSnippet(wiringDraft.generatedDriverSnippet)}
                    >
                      <FileCode2 size={13} />
                      <span>{t.photo.applyDriver}</span>
                    </button>
                  </div>

                  <div className="field-group">
                    <span className="field-label">{t.photo.generatedDriver}</span>
                    <pre
                      className="mono"
                      style={{
                        margin: 0,
                        padding: 10,
                        background: '#000',
                        border: '1px solid var(--border-subtle)',
                        fontSize: 11,
                        overflowX: 'auto',
                      }}
                    >
                      {wiringDraft.generatedDriverSnippet}
                    </pre>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
