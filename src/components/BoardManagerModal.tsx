import React, { useEffect, useState } from 'react';
import { Copy, Download, Plus, Trash2, Upload, X } from 'lucide-react';
import { createBlankCustomBoard } from '../boards/boardStore';
import type { BoardProfile, I2CBusDef, MotorChannel, ServoChannel } from '../boards/types';
import { useI18n } from '../i18n';

interface BoardManagerModalProps {
  open: boolean;
  boards: BoardProfile[];
  activeBoardId: string;
  onSelectBoard: (id: string) => void;
  onSaveCustomBoard: (board: BoardProfile) => void;
  onDeleteCustomBoard: (id: string) => void;
  onNotify: (text: string, tone?: 'ok' | 'info' | 'warn' | 'err') => void;
  onClose: () => void;
}

function serializeMotors(motors: MotorChannel[]): string {
  return motors.map((m) => `${m.id}:${m.pinA},${m.pinB}`).join('\n');
}

function parseMotors(text: string): MotorChannel[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line, i) => {
      const [idPart, pinsPart] = line.split(':');
      const [a, b] = (pinsPart ?? '8,9').split(',').map((n) => Number(n.trim()));
      const id = (idPart || `M${i + 1}`).trim();
      return {
        id,
        label: `Motor ${id}`,
        pinA: Number.isFinite(a) ? a! : 8,
        pinB: Number.isFinite(b) ? b! : 9,
        pwmFreq: 1000,
        verification: 'unverified' as const,
      };
    });
}

function serializeServos(servos: ServoChannel[]): string {
  return servos.map((s) => `${s.id}:${s.pin}`).join('\n');
}

function parseServos(text: string): ServoChannel[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line, i) => {
      const [idPart, pinPart] = line.split(':');
      const pin = Number((pinPart ?? '15').trim());
      const id = (idPart || `S${i + 1}`).trim();
      return {
        id,
        label: `Servo ${id}`,
        pin: Number.isFinite(pin) ? pin : 15,
        minAngle: 0,
        maxAngle: 180,
        defaultAngle: 90,
        verification: 'unverified' as const,
      };
    });
}

function serializeI2C(buses: I2CBusDef[]): string {
  return buses.map((b) => `${b.id}:${b.sda},${b.scl},${b.soft ? 'soft' : 'hw'}`).join('\n');
}

function parseI2C(text: string): I2CBusDef[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line, i) => {
      const [idPart, rest] = line.split(':');
      const parts = (rest ?? '4,5,soft').split(',').map((s) => s.trim());
      const sda = Number(parts[0]);
      const scl = Number(parts[1]);
      const soft = (parts[2] ?? 'soft') !== 'hw';
      const id = (idPart || `i2c${i}`).trim();
      return {
        id,
        label: `${soft ? 'SoftI2C' : 'I2C'} (GP${sda}/GP${scl})`,
        sda: Number.isFinite(sda) ? sda : 4,
        scl: Number.isFinite(scl) ? scl : 5,
        soft,
        freq: 100000,
      };
    });
}

export const BoardManagerModal: React.FC<BoardManagerModalProps> = ({
  open,
  boards,
  activeBoardId,
  onSelectBoard,
  onSaveCustomBoard,
  onDeleteCustomBoard,
  onNotify,
  onClose,
}) => {
  const { locale, t } = useI18n();
  const isDe = locale === 'de';
  const [editing, setEditing] = useState<BoardProfile | null>(null);
  const [motorsText, setMotorsText] = useState('');
  const [servosText, setServosText] = useState('');
  const [i2cText, setI2cText] = useState('');
  const [adcText, setAdcText] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editing) setEditing(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, editing, onClose]);

  if (!open) return null;

  const startEdit = (board: BoardProfile, cloneAsCustom = false) => {
    const target: BoardProfile = cloneAsCustom
      ? {
          ...board,
          id: `custom-${Date.now().toString(36)}`,
          name: `${board.name} (Custom)`,
          kind: 'custom',
          layoutKind: 'generic-grid',
        }
      : { ...board };
    setEditing(target);
    setMotorsText(serializeMotors(target.motors));
    setServosText(serializeServos(target.servos));
    setI2cText(serializeI2C(target.i2cBuses));
    setAdcText(target.adcPins.join(', '));
  };

  const handleSave = () => {
    if (!editing) return;
    const adcPins = adcText
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 0);

    const updated: BoardProfile = {
      ...editing,
      kind: 'custom',
      motors: parseMotors(motorsText),
      servos: parseServos(servosText),
      i2cBuses: parseI2C(i2cText),
      adcPins,
    };
    onSaveCustomBoard(updated);
    onSelectBoard(updated.id);
    setEditing(null);
    onNotify(t.feedback.saved, 'ok');
  };

  const handleExport = (board: BoardProfile) => {
    const blob = new Blob([JSON.stringify(board, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${board.id}.board.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(t.feedback.downloaded, 'ok');
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as BoardProfile;
        const cleanStr = (v: unknown, fb: string) =>
          typeof v === 'string' ? v.replace(/[\r\n]+/g, ' ').trim().slice(0, 120) || fb : fb;
        const validPin = (n: unknown, fb: number) =>
          typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 48 ? n : fb;

        if (parsed && typeof parsed === 'object' && typeof parsed.name === 'string' && Array.isArray(parsed.motors)) {
          const imported: BoardProfile = {
            ...createBlankCustomBoard(cleanStr(parsed.name, 'Imported Board')),
            id: `custom-${Date.now().toString(36)}`,
            name: cleanStr(parsed.name, 'Imported Board'),
            mcu: cleanStr(parsed.mcu, 'RP2040 / Custom'),
            description: cleanStr(parsed.description, 'Imported board profile'),
            kind: 'custom',
            layoutKind: 'generic-grid',
            motors: parsed.motors.slice(0, 8).map((m, idx) => ({
              id: cleanStr(m?.id, `M${idx + 1}`).slice(0, 16),
              label: cleanStr(m?.label, `Motor M${idx + 1}`),
              pinA: validPin(m?.pinA, 8),
              pinB: validPin(m?.pinB, 9),
              pwmFreq:
                typeof m?.pwmFreq === 'number' && Number.isFinite(m.pwmFreq) && m.pwmFreq >= 50 && m.pwmFreq <= 50000
                  ? Math.round(m.pwmFreq)
                  : 1000,
              verification: 'unverified' as const,
            })),
            servos: Array.isArray(parsed.servos)
              ? parsed.servos.slice(0, 8).map((s, idx) => ({
                  id: cleanStr(s?.id, `S${idx + 1}`).slice(0, 16),
                  label: cleanStr(s?.label, `Servo S${idx + 1}`),
                  pin: validPin(s?.pin, 15),
                  minAngle: 0,
                  maxAngle: 180,
                  defaultAngle: 90,
                  verification: 'unverified' as const,
                }))
              : [],
            i2cBuses: Array.isArray(parsed.i2cBuses)
              ? parsed.i2cBuses.slice(0, 6).map((b, idx) => ({
                  id: cleanStr(b?.id, `i2c${idx}`).slice(0, 16),
                  label: cleanStr(b?.label, `I2C ${idx}`),
                  sda: validPin(b?.sda, 4),
                  scl: validPin(b?.scl, 5),
                  soft: Boolean(b?.soft ?? true),
                  freq: 100000,
                }))
              : [],
            adcPins: Array.isArray(parsed.adcPins)
              ? parsed.adcPins.filter((n): n is number => Number.isInteger(n) && n >= 0 && n <= 48).slice(0, 16)
              : [],
          };
          onSaveCustomBoard(imported);
          onSelectBoard(imported.id);
          onNotify(t.feedback.saved, 'ok');
        }
      } catch {
        onNotify(isDe ? 'Ungültige JSON-Datei' : 'Invalid JSON file', 'err');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="modal-box"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <strong>{t.boards.modalTitle}</strong>
          <button
            type="button"
            className="btn btn-icon-sm btn-ghost"
            onClick={onClose}
            aria-label={t.boards.close}
          >
            <X size={14} />
          </button>
        </div>

        <div className="modal-body">
          {!editing ? (
            <>
              <div className="flex-between">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => startEdit(createBlankCustomBoard())}
                >
                  <Plus size={12} />
                  <span>{t.boards.createNew}</span>
                </button>
                <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                  <Upload size={12} />
                  <span>{t.boards.importJson}</span>
                  <input type="file" accept=".json" hidden onChange={handleImport} />
                </label>
              </div>

              <table className="data-table">
                <thead>
                  <tr>
                    <th>Board</th>
                    <th>MCU</th>
                    <th>{isDe ? 'Typ' : 'Type'}</th>
                    <th style={{ textAlign: 'right' }}>{t.hardware.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {boards.map((b) => (
                    <tr
                      key={b.id}
                      className={b.id === activeBoardId ? 'selected' : ''}
                      style={{ cursor: 'pointer' }}
                      onClick={() => onSelectBoard(b.id)}
                    >
                      <td>
                        <div style={{ fontWeight: 600 }}>{b.name}</div>
                        <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          M:{b.motors.length} · S:{b.servos.length} · I2C:{b.i2cBuses.length} · ADC:{b.adcPins.length}
                        </div>
                      </td>
                      <td className="mono" style={{ fontSize: 11.5 }}>
                        {b.mcu}
                      </td>
                      <td>
                        <span className="badge badge-info">
                          {b.kind === 'builtin'
                            ? t.boards.builtIn
                            : b.kind === 'generic'
                              ? t.boards.autoDiscovered
                              : t.boards.custom}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                        <div className="flex-row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => startEdit(b, b.kind !== 'custom')}
                          >
                            <Copy size={11} />
                            <span>{b.kind === 'custom' ? t.boards.edit : t.boards.duplicate}</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-icon-sm btn-ghost"
                            onClick={() => handleExport(b)}
                            title={t.boards.exportJson}
                            aria-label={t.boards.exportJson}
                          >
                            <Download size={12} />
                          </button>
                          {b.kind === 'custom' && (
                            <button
                              type="button"
                              className="btn btn-icon-sm btn-danger"
                              onClick={() => onDeleteCustomBoard(b.id)}
                              title={t.boards.delete}
                              aria-label={t.boards.delete}
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="grid-2">
                <div className="field-group">
                  <label className="field-label">{t.boards.nameLabel}</label>
                  <input
                    className="input"
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">{t.boards.mcuLabel}</label>
                  <input
                    className="input mono"
                    value={editing.mcu}
                    onChange={(e) => setEditing({ ...editing, mcu: e.target.value })}
                  />
                </div>
              </div>

              <div className="field-group">
                <label className="field-label">{t.boards.descLabel}</label>
                <input
                  className="input"
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                />
              </div>

              <div className="grid-2">
                <div className="field-group">
                  <label className="field-label">{t.boards.motorsJson}</label>
                  <textarea
                    className="textarea mono"
                    rows={3}
                    value={motorsText}
                    onChange={(e) => setMotorsText(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">{t.boards.servosJson}</label>
                  <textarea
                    className="textarea mono"
                    rows={3}
                    value={servosText}
                    onChange={(e) => setServosText(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid-2">
                <div className="field-group">
                  <label className="field-label">{t.boards.i2cJson}</label>
                  <textarea
                    className="textarea mono"
                    rows={3}
                    value={i2cText}
                    onChange={(e) => setI2cText(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">{t.boards.adcJson}</label>
                  <input
                    className="input mono"
                    value={adcText}
                    onChange={(e) => setAdcText(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          {editing ? (
            <>
              <button type="button" className="btn" onClick={() => setEditing(null)}>
                {t.boards.cancel}
              </button>
              <button type="button" className="btn btn-primary" onClick={handleSave}>
                {t.boards.saveProfile}
              </button>
            </>
          ) : (
            <button type="button" className="btn" onClick={onClose}>
              {t.boards.close}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
