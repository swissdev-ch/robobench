import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  ExternalLink,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { fetchAvailableModels, testByokConnection } from '../ai/byokClient';
import {
  AI_PROVIDER_PRESETS,
  type AiProviderId,
  type ByokSettings,
  type KeyStorageMode,
} from '../ai/providers';
import { useI18n } from '../i18n';
import { ErrorNotice } from './ErrorNotice';

interface ByokDrawerProps {
  open: boolean;
  settings: ByokSettings;
  onSave: (next: ByokSettings) => void;
  onClearKey: () => void;
  onNotify: (text: string, tone?: 'ok' | 'info' | 'warn' | 'err') => void;
  onClose: () => void;
}

export const ByokDrawer: React.FC<ByokDrawerProps> = ({
  open,
  settings,
  onSave,
  onClearKey,
  onNotify,
  onClose,
}) => {
  const { locale, t } = useI18n();
  const isDe = locale === 'de';
  const [draft, setDraft] = useState<ByokSettings>(settings);
  const [savedFlag, setSavedFlag] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    summary: string;
    details?: string;
  } | null>(null);
  const [loadingModels, setLoadingModels] = useState(false);
  const [availableModels, setAvailableModels] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setDraft(settings);
      setTestResult(null);
    }
  }, [open, settings]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const preset = AI_PROVIDER_PRESETS[draft.provider];
  const quickModels =
    draft.provider === 'gemini'
      ? [
          'gemini-helium',
          'gemini-3.8-flash',
          'gemini-4-neon',
          'gemini-4-carbon',
          'gemini-3.5-flash',
          'gemini-3.5-flash-lite',
        ]
      : draft.provider === 'openrouter'
        ? [
            'google/gemini-helium',
            'google/gemini-3.8-flash',
            'google/gemini-3.5-flash',
            'openai/gpt-4o-mini',
            'anthropic/claude-3.5-haiku',
          ]
        : [];

  const handleFetchModels = async () => {
    onSave(draft);
    setLoadingModels(true);
    setTestResult(null);
    try {
      const list = await fetchAvailableModels(draft);
      setAvailableModels(list);
      if (list.length > 0 && !list.includes(draft.model)) {
        setTestResult({
          ok: true,
          summary: isDe
            ? `${list.length} Modelle geladen — wähle unten eines aus.`
            : `Loaded ${list.length} available models — pick one below.`,
        });
      }
    } catch (err) {
      setTestResult({
        ok: false,
        summary: isDe ? 'Modelle konnten nicht geladen werden.' : 'Failed to fetch models.',
        details: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoadingModels(false);
    }
  };

  const handleProviderChange = (provider: AiProviderId) => {
    const p = AI_PROVIDER_PRESETS[provider];
    setDraft((prev) => ({
      ...prev,
      provider,
      baseUrl: p.defaultBaseUrl,
      model: p.defaultModel,
    }));
    setSavedFlag(false);
    setTestResult(null);
  };

  const handleSave = () => {
    onSave(draft);
    setSavedFlag(true);
    onNotify(t.feedback.saved, 'ok');
    window.setTimeout(() => setSavedFlag(false), 1800);
  };

  const handleTest = async () => {
    onSave(draft);
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testByokConnection(draft);
      setTestResult({
        ok: true,
        summary: `${draft.model} — ${isDe ? 'Verbindung ok' : 'Connected'} (${res.latencyMs} ms)`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        summary: isDe ? 'API-Verbindung fehlgeschlagen.' : 'API connection failed.',
        details: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setTesting(false);
    }
  };

  const handleClear = () => {
    setDraft((prev) => ({ ...prev, apiKey: '' }));
    setTestResult(null);
    onClearKey();
    onNotify(isDe ? 'API-Key entfernt' : 'API key cleared', 'info');
  };

  return (
    <div className="overlay overlay-drawer" onClick={onClose}>
      <aside
        className="drawer-box"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        aria-label={t.byok.drawerTitle}
      >
        <div className="modal-header">
          <div className="flex-row">
            <KeyRound size={15} color="#60A5FA" />
            <strong>{t.byok.drawerTitle}</strong>
          </div>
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
          <div className="notice-box info flex-row" style={{ alignItems: 'flex-start' }}>
            <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{t.byok.privacyBanner}</span>
          </div>

          {/* Prominent Free Google AI Studio API Key Guide */}
          {draft.provider === 'gemini' && (
            <div className="welcome-honest-box">
              <div className="flex-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 12.5, color: 'var(--accent-bright)' }}>
                  {t.byok.guideTitle}
                </strong>
                <a
                  className="btn btn-sm btn-primary"
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>{isDe ? 'Google AI Studio öffnen' : 'Open Google AI Studio'}</span>
                  <ExternalLink size={11} />
                </a>
              </div>
              <ol
                style={{
                  margin: 0,
                  paddingLeft: 18,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                }}
              >
                {t.byok.guideSteps.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            </div>
          )}

          <div className="field-group">
            <label className="field-label">{t.byok.providerPreset}</label>
            <select
              className="select"
              value={draft.provider}
              onChange={(e) => handleProviderChange(e.target.value as AiProviderId)}
            >
              {(Object.keys(AI_PROVIDER_PRESETS) as AiProviderId[]).map((id) => (
                <option key={id} value={id}>
                  {AI_PROVIDER_PRESETS[id].label}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label className="field-label">{t.byok.baseUrl}</label>
            <input
              className="input mono"
              value={draft.baseUrl}
              onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
            />
          </div>

          <div className="field-group">
            <div className="flex-between">
              <label className="field-label">{t.byok.model}</label>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                style={{ height: 22, fontSize: 11 }}
                disabled={loadingModels || (preset.requiresKey && !draft.apiKey.trim())}
                onClick={() => void handleFetchModels()}
              >
                {loadingModels ? (
                  <Loader2 size={11} className="icon-spin" />
                ) : (
                  <RefreshCw size={11} />
                )}
                <span>{isDe ? 'Modelle laden' : 'Fetch Models'}</span>
              </button>
            </div>
            <input
              className="input mono"
              value={draft.model}
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
            />
            {(availableModels.length > 0 || quickModels.length > 0) && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 5,
                  marginTop: 4,
                  maxHeight: 112,
                  overflowY: 'auto',
                }}
              >
                {(availableModels.length > 0 ? availableModels : quickModels).slice(0, 18).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`btn btn-sm mono ${draft.model === m ? 'btn-active' : 'btn-ghost'}`}
                    style={{ height: 24, fontSize: 11, padding: '0 7px' }}
                    onClick={() => setDraft({ ...draft, model: m })}
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {isDe
                ? 'Tipp: Klicke nach Eingabe deines Keys auf „Modelle laden“, um alle aktuell verfügbaren Gemini-Modelle direkt von Google abzurufen.'
                : 'Tip: After pasting your key, click "Fetch Models" to load all currently available Gemini models directly from Google.'}
            </span>
          </div>

          <div className="notice-box" style={{ fontSize: 12 }}>
            <div>
              <strong>{t.byok.authFormat}:</strong> <span className="mono">{preset.authFormat}</span>
            </div>
            <div style={{ marginTop: 4 }}>
              <strong>{t.byok.corsNote}:</strong>{' '}
              {isDe ? preset.corsNoteDe : preset.corsNoteEn}
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">{t.byok.apiKey}</label>
            <input
              className="input mono"
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder={t.byok.apiKeyPlaceholder}
              value={draft.apiKey}
              onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
            />
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              {t.byok.budgetReminder}
            </span>
          </div>

          <div className="flex-row" style={{ gap: 8 }}>
            <button
              type="button"
              className="btn btn-sm"
              disabled={testing || (preset.requiresKey && !draft.apiKey.trim())}
              onClick={() => void handleTest()}
            >
              {testing ? <Loader2 size={12} className="icon-spin" /> : <Activity size={12} />}
              <span>{isDe ? 'API-Verbindung testen' : 'Test API Connection'}</span>
            </button>
          </div>

          {testResult &&
            (testResult.ok ? (
              <div className="notice-box info">{testResult.summary}</div>
            ) : (
              <ErrorNotice summary={testResult.summary} details={testResult.details} />
            ))}

          <div className="field-group">
            <label className="field-label">{t.byok.storageMode}</label>
            <label className="flex-row" style={{ fontSize: 12, cursor: 'pointer' }}>
              <input
                type="radio"
                name="storageMode"
                checked={draft.storageMode === 'session'}
                onChange={() => setDraft({ ...draft, storageMode: 'session' as KeyStorageMode })}
              />
              <span>{t.byok.storageSession}</span>
            </label>
            <label className="flex-row" style={{ fontSize: 12, cursor: 'pointer' }}>
              <input
                type="radio"
                name="storageMode"
                checked={draft.storageMode === 'local'}
                onChange={() => setDraft({ ...draft, storageMode: 'local' as KeyStorageMode })}
              />
              <span>{t.byok.storageLocal}</span>
            </label>
          </div>

          {draft.storageMode === 'local' && (
            <div className="notice-box warn flex-row" style={{ alignItems: 'flex-start' }}>
              <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{t.byok.localStorageWarning}</span>
            </div>
          )}
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <button type="button" className="btn" onClick={handleClear}>
            <Trash2 size={12} />
            <span>{t.byok.clearKey}</span>
          </button>
          <div className="flex-row">
            {savedFlag && (
              <span className="badge badge-confirmed">
                <Check size={11} /> {t.byok.savedBadge}
              </span>
            )}
            <button type="button" className="btn btn-primary" onClick={handleSave}>
              <span>{t.byok.saveSettings}</span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
};
