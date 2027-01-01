import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, Check, KeyRound, RefreshCw, ShieldCheck, Trash2, X } from 'lucide-react';
import { fetchAvailableModels, testByokConnection } from '../ai/byokClient';
import {
  AI_PROVIDER_PRESETS,
  type AiProviderId,
  type ByokSettings,
  type KeyStorageMode,
} from '../ai/providers';
import { useI18n } from '../i18n';

interface ByokDrawerProps {
  open: boolean;
  settings: ByokSettings;
  onSave: (next: ByokSettings) => void;
  onClearKey: () => void;
  onClose: () => void;
}

export const ByokDrawer: React.FC<ByokDrawerProps> = ({
  open,
  settings,
  onSave,
  onClearKey,
  onClose,
}) => {
  const { locale, t } = useI18n();
  const [draft, setDraft] = useState<ByokSettings>(settings);
  const [savedFlag, setSavedFlag] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [loadingModels, setLoadingModels] = useState(false);
  const [availableModels, setAvailableModels] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setDraft(settings);
      setTestResult(null);
    }
  }, [open, settings]);

  if (!open) return null;

  const preset = AI_PROVIDER_PRESETS[draft.provider];
  const quickModels =
    draft.provider === 'gemini'
      ? ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro', 'gemini-2.0-flash']
      : draft.provider === 'openrouter'
        ? ['google/gemini-2.5-flash', 'openai/gpt-4o-mini', 'anthropic/claude-3.5-haiku']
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
          msg:
            locale === 'de'
              ? `${list.length} verfügbare Modelle geladen — wähle eines unten aus.`
              : `Loaded ${list.length} available models — pick one below.`,
        });
      }
    } catch (err) {
      setTestResult({
        ok: false,
        msg: err instanceof Error ? err.message : String(err),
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
    setTimeout(() => setSavedFlag(false), 1800);
  };

  const handleTest = async () => {
    onSave(draft);
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testByokConnection(draft);
      setTestResult({
        ok: true,
        msg: `OK (${res.latencyMs} ms) — ${draft.model}`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        msg: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setTesting(false);
    }
  };

  const handleClear = () => {
    setDraft((prev) => ({ ...prev, apiKey: '' }));
    setTestResult(null);
    onClearKey();
  };

  return (
    <div className="overlay overlay-drawer" onClick={onClose}>
      <aside className="drawer-box" onClick={(e) => e.stopPropagation()} aria-label={t.byok.drawerTitle}>
        <div className="modal-header">
          <div className="flex-row">
            <KeyRound size={15} color="#60A5FA" />
            <strong>{t.byok.drawerTitle}</strong>
          </div>
          <button className="btn btn-icon-sm btn-ghost" onClick={onClose} aria-label="Close">
            <X size={14} />
          </button>
        </div>

        <div className="modal-body">
          <div className="notice-box info flex-row" style={{ alignItems: 'flex-start' }}>
            <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{t.byok.privacyBanner}</span>
          </div>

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
                style={{ height: 20, fontSize: 10.5 }}
                disabled={loadingModels || (preset.requiresKey && !draft.apiKey.trim())}
                onClick={handleFetchModels}
              >
                <RefreshCw size={10} />
                <span>{loadingModels ? '...' : locale === 'de' ? 'Modelle laden' : 'Fetch Models'}</span>
              </button>
            </div>
            <input
              className="input mono"
              value={draft.model}
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
            />
            {(availableModels.length > 0 || quickModels.length > 0) && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 2 }}>
                {(availableModels.length > 0 ? availableModels : quickModels).slice(0, 8).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`btn btn-sm mono ${draft.model === m ? 'btn-active' : 'btn-ghost'}`}
                    style={{ height: 22, fontSize: 10.5, padding: '0 6px' }}
                    onClick={() => setDraft({ ...draft, model: m })}
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="notice-box" style={{ fontSize: 11.5 }}>
            <div>
              <strong>{t.byok.authFormat}:</strong> <span className="mono">{preset.authFormat}</span>
            </div>
            <div style={{ marginTop: 4 }}>
              <strong>{t.byok.corsNote}:</strong>{' '}
              {locale === 'de' ? preset.corsNoteDe : preset.corsNoteEn}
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
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t.byok.budgetReminder}</span>
          </div>

          <div className="flex-row" style={{ gap: 8 }}>
            <button
              className="btn btn-sm"
              disabled={testing || (preset.requiresKey && !draft.apiKey.trim())}
              onClick={handleTest}
            >
              <Activity size={12} />
              <span>{testing ? '...' : locale === 'de' ? 'API-Verbindung testen' : 'Test API Connection'}</span>
            </button>
          </div>

          {testResult && (
            <div className={`notice-box ${testResult.ok ? 'info' : 'warn'}`} style={{ fontSize: 11.5 }}>
              <span className="mono">{testResult.msg}</span>
            </div>
          )}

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

          {/* Free Google AI Studio Guide */}
          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10 }}>
            <div className="field-label" style={{ color: 'var(--accent-bright)', marginBottom: 6 }}>
              {t.byok.guideTitle}
            </div>
            <ol
              style={{
                margin: 0,
                paddingLeft: 18,
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
                fontSize: 12,
                color: 'var(--text-secondary)',
              }}
            >
              {t.byok.guideSteps.map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ol>
          </div>
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <button className="btn" onClick={handleClear}>
            <Trash2 size={12} />
            <span>{t.byok.clearKey}</span>
          </button>
          <div className="flex-row">
            {savedFlag && (
              <span className="badge badge-confirmed">
                <Check size={10} /> {t.byok.savedBadge}
              </span>
            )}
            <button className="btn btn-primary" onClick={handleSave}>
              <span>{t.byok.saveSettings}</span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
};
