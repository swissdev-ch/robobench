import React from 'react';
import { Download, Lock, Play, Sparkles, Unlock, Upload } from 'lucide-react';
import type { BoardRuntime } from '../boards/types';
import { useI18n } from '../i18n';
import { ARDUINO_BRIDGE_INO_SKETCH } from '../serial/arduinoBridgeTransport';

interface CodeStageProps {
  runtime: BoardRuntime;
  isActive: boolean;
  code: string;
  detached: boolean;
  onChangeCode: (next: string) => void;
  onToggleDetached: (detached: boolean) => void;
  onRunSnippet: () => void;
  onUploadMain: () => void;
  onAdaptScriptWithAi: () => void;
  isAiBusy: boolean;
  hasByokKey: boolean;
}

export const CodeStage: React.FC<CodeStageProps> = ({
  runtime,
  isActive,
  code,
  detached,
  onChangeCode,
  onToggleDetached,
  onRunSnippet,
  onUploadMain,
  onAdaptScriptWithAi,
  isAiBusy,
  hasByokKey,
}) => {
  const { t } = useI18n();
  const isArduino = runtime === 'arduino';

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = isArduino ? 'robobench_sketch.ino' : 'main.py';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadBridge = () => {
    const blob = new Blob([ARDUINO_BRIDGE_INO_SKETCH], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'RoboBench_Bridge.ino';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="code-stage-wrap">
      <div className="code-toolbar">
        <div className="flex-row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span className={`status-tag ${detached ? 'unverified' : 'info'}`}>
            <span className="status-tag-dot" />
            <span>{detached ? t.programming.syncStatusDetached : t.programming.syncStatusSynced}</span>
          </span>

          {detached ? (
            <button className="btn btn-sm btn-ghost" onClick={() => onToggleDetached(false)}>
              <Lock size={11} />
              <span>{t.programming.resyncBtn}</span>
            </button>
          ) : (
            <button className="btn btn-sm btn-ghost" onClick={() => onToggleDetached(true)}>
              <Unlock size={11} />
              <span>{t.programming.detachBtn}</span>
            </button>
          )}
        </div>

        <div className="flex-row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <button
            className="btn btn-sm btn-ghost"
            disabled={isAiBusy || !hasByokKey}
            onClick={onAdaptScriptWithAi}
            title={t.programming.aiAdaptPorts}
          >
            <Sparkles size={11} />
            <span>{t.programming.aiAdaptPorts}</span>
          </button>

          {isArduino ? (
            <>
              <button className="btn btn-sm" onClick={handleDownloadBridge}>
                <Download size={11} />
                <span>Bridge .ino</span>
              </button>
              <button className="btn btn-sm btn-primary" onClick={handleDownload}>
                <Download size={11} />
                <span>Download .ino</span>
              </button>
            </>
          ) : (
            <>
              <button className="btn btn-sm btn-ghost" onClick={handleDownload}>
                <Download size={11} />
                <span>{t.programming.downloadPy}</span>
              </button>
              <button className="btn btn-sm" disabled={!isActive} onClick={onRunSnippet}>
                <Play size={11} />
                <span>{t.programming.runSnippet}</span>
              </button>
              <button className="btn btn-sm btn-primary" disabled={!isActive} onClick={onUploadMain}>
                <Upload size={11} />
                <span>{t.programming.uploadMain}</span>
              </button>
            </>
          )}
        </div>
      </div>

      <textarea
        className="code-textarea"
        spellCheck={false}
        value={code}
        onChange={(e) => {
          if (!detached) onToggleDetached(true);
          onChangeCode(e.target.value);
        }}
      />
    </div>
  );
};
