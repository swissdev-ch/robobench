import React from 'react';
import { AlertTriangle, Check, Info, X } from 'lucide-react';

export type ToastTone = 'ok' | 'info' | 'warn' | 'err';

export interface ToastItem {
  id: string;
  text: string;
  tone: ToastTone;
}

interface ToastHostProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastHost: React.FC<ToastHostProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="toast-host" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast-item ${toast.tone}`}>
          {toast.tone === 'ok' && <Check size={14} color="#86efac" style={{ flexShrink: 0 }} />}
          {toast.tone === 'info' && <Info size={14} color="#60a5fa" style={{ flexShrink: 0 }} />}
          {(toast.tone === 'warn' || toast.tone === 'err') && (
            <AlertTriangle
              size={14}
              color={toast.tone === 'err' ? '#fca5a5' : '#fcd34d'}
              style={{ flexShrink: 0 }}
            />
          )}
          <span style={{ flex: 1 }}>{toast.text}</span>
          <button
            type="button"
            className="btn btn-icon-sm btn-ghost"
            style={{ width: 20, height: 20 }}
            onClick={() => onDismiss(toast.id)}
            aria-label="Close"
          >
            <X size={11} />
          </button>
        </div>
      ))}
    </div>
  );
};
