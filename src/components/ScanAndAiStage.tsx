import React, { useState } from 'react';
import { Activity, Camera, Check, FileCode2, Radar, Sparkles } from 'lucide-react';
import type {
  BoardSystemInfo,
  DraftPinAssignment,
  InspectedFileInfo,
  PinDeltaSample,
  ProbedI2CDevice,
  VerificationState,
  WiringDraftMapping,
} from '../boards/types';
import { useI18n } from '../i18n';

interface ScanAndAiStageProps {
  isActive: boolean;
  isScanning: boolean;
  scanError: string | null;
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
  // Stage 2 Photo / BYOK
  hasByokKey: boolean;
  isAnalyzingPhoto: boolean;
  photoError: string | null;
  wiringDraft: WiringDraftMapping | null;
  onAnalyzePhoto: (imageDataUrl: string, notes: string) => void;
  onLoadDemoDraft: () => void;
  onUpdateDraftAssignment: (id: string, patch: Partial<DraftPinAssignment>) => void;
  onApplyDraftToPanel: () => void;
  onInsertDriverSnippet: (code: string) => void;
  onOpenByok: () => void;
}

export const ScanAndAiStage: React.FC<ScanAndAiStageProps> = ({
  isActive,
  isScanning,
  scanError,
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
  onAnalyzePhoto,
  onLoadDemoDraft,
  onUpdateDraftAssignment,
  onApplyDraftToPanel,
  onInsertDriverSnippet,
  onOpenByok,
}) => {
  const { t } = useI18n();
  const [subMode, setSubMode] = useState<'stage1' | 'stage2'>('stage1');
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoNotes, setPhotoNotes] = useState('');

  const renderStatus = (state: VerificationState) => {
    const label =
      state === 'confirmed'
        ? t.hardware.confirmed
        : state === 'unknown'
          ? t.hardware.unknown
          : t.hardware.unverified;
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

  return (
    <div className="stage-scroll">
      <div className="stage-container">
        <div className="part-stage-header">
          <div>
            <div className="part-stage-title">
              {subMode === 'stage1' ? t.scan.stage1Title : t.photo.stage2Title}
            </div>
            <div className="part-stage-sub">
              {subMode === 'stage1' ? t.scan.stage1Desc : t.photo.stage2Desc}
            </div>
          </div>

          <div className="seg-toggle" role="group">
            <button
              type="button"
              className={subMode === 'stage1' ? 'active' : ''}
              onClick={() => setSubMode('stage1')}
            >
              <Radar size={12} />
              <span>{t.hardware.tabScan}</span>
            </button>
            <button
              type="button"
              className={subMode === 'stage2' ? 'active' : ''}
              onClick={() => setSubMode('stage2')}
            >
              <Camera size={12} />
              <span>{t.hardware.tabPhoto}</span>
            </button>
          </div>
        </div>

        {subMode === 'stage1' ? (
          <>
            <div className="flex-between">
              <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {systemInfo
                  ? `${systemInfo.machine} · ${systemInfo.implementation}`
                  : t.hardware.noActiveConnection}
              </div>
              <button className="btn btn-primary" disabled={!isActive || isScanning} onClick={onRunFullScan}>
                <Radar size={13} />
                <span>{isScanning ? t.scan.scanning : t.scan.runFullScan}</span>
              </button>
            </div>

            {scanError && (
              <div className="notice-box warn mono" style={{ fontSize: 11.5, whiteSpace: 'pre-wrap' }}>
                {scanError}
              </div>
            )}

            {/* I2C Bus & WHO_AM_I */}
            <div className="section-block">
              <div className="section-heading-row">
                <span className="section-title">{t.scan.i2cBusTitle}</span>
              </div>
              {i2cDevices.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>{t.scan.i2cEmpty}</div>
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
                          <div style={{ marginTop: 2 }}>{renderStatus(dev.verification)}</div>
                        </td>
                        <td className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                          {dev.whoAmI && Object.keys(dev.whoAmI).length > 0
                            ? Object.entries(dev.whoAmI)
                                .map(([k, v]) => `${k}:${v}`)
                                .join(' ')
                            : '—'}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="flex-row" style={{ justifyContent: 'flex-end', gap: 6 }}>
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

            {/* Filesystem & Imports */}
            <div className="section-block">
              <div className="section-heading-row">
                <span className="section-title">{t.scan.fsTitle}</span>
              </div>
              {inspectedFiles.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>{t.scan.fsEmpty}</div>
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

            {/* Live GPIO / ADC Activity Delta Scanner */}
            <div className="section-block">
              <div className="section-heading-row">
                <div>
                  <div className="section-title">
                    <Activity size={12} />
                    <span>{t.scan.deltaTitle}</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>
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
          </>
        ) : (
          <>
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
                style={{ paddingTop: 5 }}
                onChange={handlePhotoFile}
              />
            </div>

            {photoPreview && (
              <div className="part-canvas-frame">
                <img
                  src={photoPreview}
                  alt="Uploaded wiring preview"
                  style={{ maxHeight: 200, maxWidth: '100%', display: 'block' }}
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

            <div className="flex-row" style={{ gap: 10 }}>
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

            {wiringDraft && (
              <div className="section-block" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="flex-between">
                  <span className="section-title">{t.photo.draftHeader}</span>
                  <span className="status-tag unverified">
                    <span className="status-tag-dot" />
                    <span>
                      {t.photo.confidence}: {Math.round(wiringDraft.confidence * 100)}%
                    </span>
                  </span>
                </div>

                <div className="mono" style={{ fontSize: 12.5 }}>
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

                <div className="flex-row" style={{ gap: 10, flexWrap: 'wrap' }}>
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
                      padding: 12,
                      background: 'var(--bg-panel)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: 11.5,
                      overflowX: 'auto',
                    }}
                  >
                    {wiringDraft.generatedDriverSnippet}
                  </pre>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
