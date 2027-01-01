import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Loader2,
  Lock,
  Play,
  Sparkles,
  Unlock,
  Upload,
} from 'lucide-react';
import type { BoardRuntime } from '../boards/types';
import { useI18n } from '../i18n';
import { ARDUINO_BRIDGE_INO_SKETCH } from '../serial/arduinoBridgeTransport';

interface CodeStageProps {
  runtime: BoardRuntime;
  isActive: boolean;
  code: string;
  targetFilePath: string;
  onChangeTargetFilePath: (path: string) => void;
  detached: boolean;
  isRunningCode: boolean;
  isUploading: boolean;
  onChangeCode: (next: string) => void;
  onToggleDetached: (detached: boolean) => void;
  onRunSnippet: () => void;
  onUploadMain: () => void;
  onAdaptScriptWithAi: () => void;
  onNotify: (text: string, tone?: 'ok' | 'info' | 'warn' | 'err') => void;
  isAiBusy: boolean;
  hasByokKey: boolean;
}

export const CodeStage: React.FC<CodeStageProps> = ({
  runtime,
  isActive,
  code,
  targetFilePath,
  onChangeTargetFilePath,
  detached,
  isRunningCode,
  isUploading,
  onChangeCode,
  onToggleDetached,
  onRunSnippet,
  onUploadMain,
  onAdaptScriptWithAi,
  onNotify,
  isAiBusy,
  hasByokKey,
}) => {
  const { locale, t } = useI18n();
  const isDe = locale === 'de';
  const isArduino = runtime === 'arduino';
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      onNotify(t.feedback.copied, 'ok');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = isArduino ? 'robobench_sketch.ino' : targetFilePath.trim() || 'main.py';
    a.click();
    URL.revokeObjectURL(url);
    onNotify(t.feedback.downloaded, 'ok');
  };

  const handleDownloadBridge = () => {
    const blob = new Blob([ARDUINO_BRIDGE_INO_SKETCH], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'RoboBench_Bridge.ino';
    a.click();
    URL.revokeObjectURL(url);
    onNotify(t.feedback.downloaded, 'ok');
  };

  return (
    <div className="code-stage-wrap">
      <div className="code-toolbar">
        <div className="flex-row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span className={`status-tag ${detached ? 'unverified' : 'info'}`}>
            <span className="status-tag-dot" />
            <span>
              {detached ? t.programming.syncStatusDetached : t.programming.syncStatusSynced}
            </span>
          </span>

          {!isArduino && (
            <input
              className="input input-sm mono"
              style={{ width: 132 }}
              value={targetFilePath}
              onChange={(e) => onChangeTargetFilePath(e.target.value)}
              aria-label={isDe ? 'Zieldatei auf dem Board' : 'Target file on board'}
              title={
                isDe
                  ? 'Dateiname beim Hochladen aufs Board (z. B. main.py oder config.py)'
                  : 'Filename when uploading to the board (e.g. main.py or config.py)'
              }
            />
          )}

          {detached ? (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => onToggleDetached(false)}
            >
              <Lock size={11} />
              <span>{t.programming.resyncBtn}</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => onToggleDetached(true)}
            >
              <Unlock size={11} />
              <span>{t.programming.detachBtn}</span>
            </button>
          )}
        </div>

        <div className="flex-row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => void handleCopy()}>
            {copied ? <Check size={12} /> : <Copy size={12} />}
            <span>{copied ? t.feedback.copied : isDe ? 'Kopieren' : 'Copy'}</span>
          </button>

          {hasByokKey && (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              disabled={isAiBusy}
              onClick={onAdaptScriptWithAi}
              title={t.programming.aiAdaptPorts}
            >
              {isAiBusy ? <Loader2 size={12} className="icon-spin" /> : <Sparkles size={12} />}
              <span>{t.programming.aiAdaptPorts}</span>
            </button>
          )}

          {isArduino ? (
            <>
              <button type="button" className="btn btn-sm" onClick={handleDownloadBridge}>
                <Download size={12} />
                <span>Bridge .ino</span>
              </button>
              <button type="button" className="btn btn-sm btn-primary" onClick={handleDownload}>
                <Download size={12} />
                <span>{isDe ? '.ino laden' : 'Download .ino'}</span>
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-sm btn-ghost" onClick={handleDownload}>
                <Download size={12} />
                <span>{t.programming.downloadPy}</span>
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={!isActive || isRunningCode}
                onClick={onRunSnippet}
              >
                {isRunningCode ? <Loader2 size={12} className="icon-spin" /> : <Play size={11} />}
                <span>{t.programming.runSnippet}</span>
              </button>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={!isActive || isUploading}
                onClick={onUploadMain}
              >
                {isUploading ? <Loader2 size={12} className="icon-spin" /> : <Upload size={12} />}
                <span>
                  {isDe
                    ? `${targetFilePath.trim() || 'main.py'} speichern`
                    : `Upload ${targetFilePath.trim() || 'main.py'}`}
                </span>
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
