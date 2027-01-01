import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  Check,
  Download,
  FileCode2,
  FolderOpen,
  ImagePlus,
  Loader2,
  Plus,
  Radar,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ARDUINO_BRIDGE_INO_SKETCH } from '../serial/arduinoBridgeTransport';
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
import { ErrorNotice } from './ErrorNotice';

interface ScanAndAiStageProps {
  runtime?: 'micropython' | 'arduino';
  isActive: boolean;
  isScanning: boolean;
  scanError: string | null;
  onDismissScanError: () => void;
  systemInfo: BoardSystemInfo | null;
  i2cDevices: ProbedI2CDevice[];
  inspectedFiles: InspectedFileInfo[];
  deltaSamples: PinDeltaSample[];
  hasBaseline: boolean;
  onRunFullScan: () => void;
  onProbeI2CRegs: (device: ProbedI2CDevice) => void;
  onSuggestDriver: (device: ProbedI2CDevice) => void;
  onOpenBoardFile: (path: string) => void;
  onDeleteBoardFile: (path: string) => void;
  onCaptureBaseline: () => void;
  onSampleDelta: () => void;
  // Stage 2 Photo / BYOK
  hasByokKey: boolean;
  isAnalyzingPhoto: boolean;
  photoError: string | null;
  onDismissPhotoError: () => void;
  wiringDraft: WiringDraftMapping | null;
  onAnalyzePhoto: (imageDataUrls: string[], notes: string) => void;
  onLoadDemoDraft: () => void;
  onUpdateDraftAssignment: (id: string, patch: Partial<DraftPinAssignment>) => void;
  onApplyDraftToPanel: () => void;
  onInsertDriverSnippet: (code: string) => void;
  onOpenByok: () => void;
}

interface UploadedPhoto {
  id: string;
  dataUrl: string;
  name: string;
}

const MAX_WIRING_PHOTOS = 6;

export const ScanAndAiStage: React.FC<ScanAndAiStageProps> = ({
  runtime = 'micropython',
  isActive,
  isScanning,
  scanError,
  onDismissScanError,
  systemInfo,
  i2cDevices,
  inspectedFiles,
  deltaSamples,
  hasBaseline,
  onRunFullScan,
  onProbeI2CRegs,
  onSuggestDriver,
  onOpenBoardFile,
  onDeleteBoardFile,
  onCaptureBaseline,
  onSampleDelta,
  hasByokKey,
  isAnalyzingPhoto,
  photoError,
  onDismissPhotoError,
  wiringDraft,
  onAnalyzePhoto,
  onLoadDemoDraft,
  onUpdateDraftAssignment,
  onApplyDraftToPanel,
  onInsertDriverSnippet,
  onOpenByok,
}) => {
  const { locale, t } = useI18n();
  const isDe = locale === 'de';
  const [subMode, setSubMode] = useState<'stage1' | 'stage2'>('stage1');
  const [photos, setPhotos] = useState<UploadedPhoto[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [photoNotes, setPhotoNotes] = useState('');
  const [followUpAnswers, setFollowUpAnswers] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const addImageFiles = useCallback((fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;

    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          const dataUrl = reader.result;
          setPhotos((prev) => {
            if (prev.length >= MAX_WIRING_PHOTOS) return prev;
            return [
              ...prev,
              {
                id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                dataUrl,
                name: file.name || `photo-${prev.length + 1}.jpg`,
              },
            ];
          });
        }
      };
      reader.readAsDataURL(file);
    });
  }, []);

  const handlePhotoFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      addImageFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addImageFiles(e.dataTransfer.files);
    }
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  // Support Ctrl+V pasting of screenshots / photos while in Photo Draft mode
  useEffect(() => {
    if (subMode !== 'stage2') return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const pastedFiles: File[] = [];
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) pastedFiles.push(file);
        }
      }
      if (pastedFiles.length > 0) {
        addImageFiles(pastedFiles);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [subMode, addImageFiles]);

  const handleDownloadArduinoBridge = () => {
    const blob = new Blob([ARDUINO_BRIDGE_INO_SKETCH], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'RoboBench_Bridge.ino';
    a.click();
    URL.revokeObjectURL(url);
  };

  const isArduinoBridgeMissing = Boolean(
    scanError && scanError.includes('RoboBench_Bridge.ino')
  );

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
              <Radar size={13} />
              <span>{t.hardware.tabScan}</span>
            </button>
            <button
              type="button"
              className={subMode === 'stage2' ? 'active' : ''}
              onClick={() => setSubMode('stage2')}
            >
              <Camera size={13} />
              <span>{t.hardware.tabPhoto}</span>
            </button>
          </div>
        </div>

        {subMode === 'stage1' ? (
          <>
            <div className="part-control-bar">
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                {systemInfo ? (
                  <span className="mono" style={{ color: 'var(--text-primary)' }}>
                    {systemInfo.machine} · {systemInfo.implementation}
                  </span>
                ) : isActive ? (
                  runtime === 'arduino'
                    ? isDe
                      ? 'Arduino über USB verbunden — starte den Scan, um die Bridge zu prüfen.'
                      : 'Arduino connected via USB — run scan to check the bridge.'
                    : isDe
                      ? 'Board verbunden — bereit für Auto-Scan.'
                      : 'Board connected — ready for auto-scan.'
                ) : (
                  t.hardware.noActiveConnection
                )}
              </div>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!isActive || isScanning}
                onClick={onRunFullScan}
              >
                {isScanning ? <Loader2 size={13} className="icon-spin" /> : <Radar size={13} />}
                <span>{isScanning ? t.scan.scanning : t.scan.runFullScan}</span>
              </button>
            </div>

            {scanError && isArduinoBridgeMissing && (
              <div
                className="notice-box warn"
                style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                <div className="flex-between" style={{ gap: 8, alignItems: 'flex-start' }}>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>
                    {isDe
                      ? 'RoboBench_Bridge.ino noch nicht auf dem Arduino installiert'
                      : 'RoboBench_Bridge.ino is not installed on this Arduino yet'}
                  </div>
                  <button
                    type="button"
                    className="btn btn-icon-sm btn-ghost"
                    onClick={onDismissScanError}
                    aria-label={t.boards.close}
                  >
                    <X size={13} />
                  </button>
                </div>
                <div style={{ fontSize: 12.5, lineHeight: 1.55 }}>
                  {isDe
                    ? 'Anders als ein Raspberry Pi Pico (MicroPython) führt ein Arduino kompilierten C++-Code aus. Deshalb muss einmalig der kleine Bridge-Sketch über die Arduino IDE geflasht werden, damit RoboBench Motoren, Servos, I2C und Sensoren live steuern kann.'
                    : 'Unlike a Raspberry Pi Pico (MicroPython), an Arduino runs compiled C++. Flash the lightweight bridge sketch once via Arduino IDE so RoboBench can control motors, servos, I2C, and sensors live.'}
                </div>
                <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12, lineHeight: 1.6 }}>
                  <li>
                    {isDe
                      ? 'RoboBench_Bridge.ino hier herunterladen und in der Arduino IDE öffnen.'
                      : 'Download RoboBench_Bridge.ino below and open it in Arduino IDE.'}
                  </li>
                  <li>
                    {isDe
                      ? 'In RoboBench kurz auf „Trennen“ klicken, dann in der Arduino IDE hochladen (überschreibt das bisherige Arduino-Programm!).'
                      : 'Click "Disconnect" in RoboBench, then upload in Arduino IDE (overwrites the current Arduino sketch!).'}
                  </li>
                  <li>
                    {isDe
                      ? 'Arduino IDE Serial Monitor schliessen, in RoboBench wieder verbinden und „Scan starten“.'
                      : 'Close Arduino IDE Serial Monitor, reconnect in RoboBench, and run Scan again.'}
                  </li>
                </ol>
                <div className="flex-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={handleDownloadArduinoBridge}
                  >
                    <Download size={12} />
                    <span>
                      {isDe ? 'RoboBench_Bridge.ino herunterladen' : 'Download RoboBench_Bridge.ino'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {scanError && !isArduinoBridgeMissing && (
              <ErrorNotice
                summary={t.feedback.scanFailed}
                details={scanError}
                onDismiss={onDismissScanError}
              />
            )}

            {/* I2C Bus & WHO_AM_I */}
            <div className="section-block">
              <div className="section-heading-row">
                <span className="section-title">{t.scan.i2cBusTitle}</span>
              </div>
              {i2cDevices.length === 0 ? (
                <div className="empty-state">
                  {systemInfo
                    ? isDe
                      ? 'Beim letzten Scan wurden keine I2C-Geräte gefunden.'
                      : 'No I2C devices detected in the last scan.'
                    : t.scan.i2cEmpty}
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
                        <td className="mono" style={{ fontSize: 11.5 }}>
                          {dev.soft ? 'SoftI2C' : 'I2C'} GP{dev.sda}/{dev.scl}
                        </td>
                        <td>
                          <div>{dev.knownName ?? `Unknown I2C @ ${dev.hexAddress}`}</div>
                          <div style={{ marginTop: 3 }}>{renderStatus(dev.verification)}</div>
                        </td>
                        <td className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                          {dev.whoAmI && Object.keys(dev.whoAmI).length > 0
                            ? Object.entries(dev.whoAmI)
                                .map(([k, v]) => `${k}:${v}`)
                                .join(' ')
                            : '—'}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="flex-row" style={{ justifyContent: 'flex-end', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-sm btn-ghost"
                              disabled={!isActive}
                              onClick={() => onProbeI2CRegs(dev)}
                            >
                              {t.scan.i2cProbeBtn}
                            </button>
                            <button
                              type="button"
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
                <div className="empty-state">{t.scan.fsEmpty}</div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t.scan.fsFile}</th>
                      <th>{t.scan.fsSize}</th>
                      <th>{t.scan.fsImports}</th>
                      <th style={{ textAlign: 'right' }}>{t.hardware.actions}</th>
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
                          <div className="mono" style={{ fontSize: 11.5 }}>
                            {f.imports.length > 0 ? f.imports.join(', ') : '—'}
                          </div>
                          {f.pinHints.length > 0 && (
                            <div
                              className="mono"
                              style={{ fontSize: 11, color: 'var(--accent-bright)', marginTop: 2 }}
                            >
                              {f.pinHints.map((p) => `GP${p}`).join(' ')}
                            </div>
                          )}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="flex-row" style={{ justifyContent: 'flex-end', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              disabled={!isActive}
                              onClick={() => onOpenBoardFile(f.path)}
                              title={isDe ? 'Datei im Code-Editor öffnen' : 'Open file in Code Editor'}
                            >
                              <FolderOpen size={12} />
                              <span>{isDe ? 'Öffnen' : 'Open'}</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-icon-sm btn-danger"
                              disabled={!isActive}
                              onClick={() => {
                                const ok = window.confirm(
                                  isDe
                                    ? `Datei „${f.path}“ wirklich vom Board löschen?`
                                    : `Delete "${f.path}" from the board?`
                                );
                                if (ok) onDeleteBoardFile(f.path);
                              }}
                              title={isDe ? 'Vom Board löschen' : 'Delete from board'}
                              aria-label={isDe ? 'Vom Board löschen' : 'Delete from board'}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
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
                    <Activity size={13} />
                    <span>{t.scan.deltaTitle}</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                    {t.scan.deltaDesc}
                  </div>
                </div>
                <div className="flex-row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={!isActive}
                    onClick={onCaptureBaseline}
                  >
                    {t.scan.captureBaseline}
                  </button>
                  <button
                    type="button"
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
                        <td
                          className="mono"
                          style={{ color: s.reacting ? 'var(--status-ok-text)' : 'var(--text-muted)' }}
                        >
                          {s.delta >= 0 ? `+${s.delta}` : s.delta}
                        </td>
                        <td>
                          <span className={`status-tag ${s.reacting ? 'confirmed' : ''}`}>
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
              <div className="notice-box info flex-between" style={{ flexWrap: 'wrap', gap: 10 }}>
                <span>{t.photo.noKeyHint}</span>
                <button type="button" className="btn btn-sm" onClick={onOpenByok}>
                  {t.app.byokSettings}
                </button>
              </div>
            )}

            <div className="field-group">
              <div className="photo-upload-header">
                <label className="field-label">{t.photo.uploadLabel}</label>
                <span className="photo-upload-counter mono">
                  {photos.length} / {MAX_WIRING_PHOTOS} {t.photo.uploadCountLabel}
                </span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={handlePhotoFiles}
              />

              {photos.length === 0 ? (
                <div
                  className={`photo-dropzone ${isDragging ? 'dragging' : ''}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                >
                  <div className="photo-dropzone-icon">
                    <ImagePlus size={20} />
                  </div>
                  <div className="photo-dropzone-title">{t.photo.uploadDropTitle}</div>
                  <div className="photo-dropzone-hint">{t.photo.uploadDropHint}</div>
                  <button
                    type="button"
                    className="btn btn-active"
                    style={{ marginTop: 2 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                  >
                    <Upload size={13} />
                    <span>{t.photo.uploadSelectBtn}</span>
                  </button>
                </div>
              ) : (
                <div
                  className={`photo-gallery-box ${isDragging ? 'dragging' : ''}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                >
                  <div className="photo-thumb-grid">
                    {photos.map((photo, idx) => (
                      <div key={photo.id} className="photo-thumb-card">
                        <div className="photo-thumb-img-wrap">
                          <img src={photo.dataUrl} alt={`Wiring photo ${idx + 1}`} />
                          <span className="photo-thumb-badge mono">#{idx + 1}</span>
                          <button
                            type="button"
                            className="photo-thumb-remove"
                            onClick={() => handleRemovePhoto(photo.id)}
                            title={isDe ? 'Foto entfernen' : 'Remove photo'}
                            aria-label={isDe ? 'Foto entfernen' : 'Remove photo'}
                          >
                            <X size={12} />
                          </button>
                        </div>
                        <div className="photo-thumb-name mono" title={photo.name}>
                          {photo.name}
                        </div>
                      </div>
                    ))}

                    {photos.length < MAX_WIRING_PHOTOS && (
                      <button
                        type="button"
                        className="photo-add-tile"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Plus size={18} />
                        <span>{isDe ? 'Foto hinzufügen' : 'Add photo'}</span>
                      </button>
                    )}
                  </div>

                  <div className="photo-gallery-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-active"
                      disabled={photos.length >= MAX_WIRING_PHOTOS}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <ImagePlus size={13} />
                      <span>{t.photo.uploadAddMoreBtn}</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => setPhotos([])}
                    >
                      <Trash2 size={12} />
                      <span>{t.photo.uploadClearAllBtn}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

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

            <div className="flex-row" style={{ gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={photos.length === 0 || !hasByokKey || isAnalyzingPhoto}
                onClick={() =>
                  photos.length > 0 &&
                  onAnalyzePhoto(
                    photos.map((p) => p.dataUrl),
                    photoNotes
                  )
                }
              >
                {isAnalyzingPhoto ? (
                  <Loader2 size={13} className="icon-spin" />
                ) : (
                  <Sparkles size={13} />
                )}
                <span>
                  {isAnalyzingPhoto
                    ? t.photo.analyzing
                    : photos.length > 1
                      ? `${t.photo.analyzeBtn} (${photos.length})`
                      : t.photo.analyzeBtn}
                </span>
              </button>
              <button type="button" className="btn" onClick={onLoadDemoDraft}>
                <span>{t.photo.loadDemoDraft}</span>
              </button>
            </div>

            {photoError && (
              <ErrorNotice
                summary={
                  isDe
                    ? 'Foto-Analyse fehlgeschlagen. Prüfe API-Key, Modell oder Dateigrösse.'
                    : 'Photo analysis failed. Check your API key, model, or image size.'
                }
                details={photoError}
                onDismiss={onDismissPhotoError}
              />
            )}

            {wiringDraft && (
              <div
                className="section-block"
                style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
              >
                <div className="flex-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <span className="section-title">{t.photo.draftHeader}</span>
                  <span className="status-tag unverified tabular">
                    <span className="status-tag-dot" />
                    <span>
                      {t.photo.confidence}: {Math.round(wiringDraft.confidence * 100)}%
                    </span>
                  </span>
                </div>

                <div style={{ fontSize: 12.5 }}>
                  <strong>{t.photo.boardGuess}:</strong>{' '}
                  <span className="mono">{wiringDraft.boardGuess}</span>
                </div>

                {wiringDraft.warnings.length > 0 && (
                  <div className="notice-box warn">
                    <div style={{ fontWeight: 600, marginBottom: 4 }}>{t.photo.warnings}</div>
                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                      {wiringDraft.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {wiringDraft.followUpQuestions && wiringDraft.followUpQuestions.length > 0 && (
                  <div className="welcome-honest-box" style={{ gap: 10 }}>
                    <div style={{ fontWeight: 600, fontSize: 12.5, color: 'var(--accent-bright)' }}>
                      {isDe
                        ? 'Rückfragen zu nicht eindeutig erkennbaren Sensoren'
                        : 'Clarify unclear sensors / modules'}
                    </div>
                    {wiringDraft.followUpQuestions.map((fq) => (
                      <div
                        key={fq.id}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 5,
                          paddingTop: 6,
                          borderTop: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-primary)' }}>
                          {fq.portOrPins ? `[${fq.portOrPins}] ` : ''}
                          {fq.question}
                        </div>
                        {fq.whereToLook && (
                          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                            <strong>{isDe ? 'Wo du es findest:' : 'Where to look:'}</strong>{' '}
                            {fq.whereToLook}
                          </div>
                        )}
                        <input
                          className="input input-sm"
                          value={followUpAnswers[fq.id] ?? ''}
                          onChange={(e) =>
                            setFollowUpAnswers((prev) => ({ ...prev, [fq.id]: e.target.value }))
                          }
                          placeholder={
                            isDe
                              ? 'Genaue Bezeichnung eingeben (z. B. VEML6040, TCRT5000, VL53L0X)...'
                              : 'Enter exact part name (e.g. VEML6040, TCRT5000, VL53L0X)...'
                          }
                        />
                      </div>
                    ))}
                    {photos.length > 0 && hasByokKey && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        style={{ alignSelf: 'flex-start' }}
                        disabled={
                          isAnalyzingPhoto ||
                          Object.values(followUpAnswers).every((v) => !v.trim())
                        }
                        onClick={() => {
                          const extra = wiringDraft.followUpQuestions!
                            .map((fq) => {
                              const ans = followUpAnswers[fq.id]?.trim();
                              return ans ? `${fq.portOrPins || fq.question}: ${ans}` : null;
                            })
                            .filter(Boolean)
                            .join('; ');
                          const mergedNotes = [photoNotes.trim(), extra].filter(Boolean).join('\n');
                          setPhotoNotes(mergedNotes);
                          onAnalyzePhoto(
                            photos.map((p) => p.dataUrl),
                            mergedNotes
                          );
                        }}
                      >
                        {isAnalyzingPhoto ? (
                          <Loader2 size={12} className="icon-spin" />
                        ) : (
                          <Sparkles size={12} />
                        )}
                        <span>
                          {isDe
                            ? 'Mit diesen Angaben neu analysieren'
                            : 'Re-analyze with these details'}
                        </span>
                      </button>
                    )}
                  </div>
                )}

                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{isDe ? 'Port / Pins' : 'Port / Pins'}</th>
                      <th>{isDe ? 'Vermutetes Teil' : 'Device Guess'}</th>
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
                          <span className="status-tag unverified tabular">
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
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={onApplyDraftToPanel}
                  >
                    <Check size={13} />
                    <span>{t.photo.applyDraft}</span>
                  </button>
                  <button
                    type="button"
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
                      background: 'var(--bg-inset)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-sm)',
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
