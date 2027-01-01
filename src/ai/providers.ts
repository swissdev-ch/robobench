export type AiProviderId = 'gemini' | 'openrouter' | 'ollama' | 'custom';
export type KeyStorageMode = 'session' | 'local';

export interface AiProviderPreset {
  id: AiProviderId;
  label: string;
  defaultBaseUrl: string;
  defaultModel: string;
  requiresKey: boolean;
  authFormat: string;
  corsNoteEn: string;
  corsNoteDe: string;
}

export const AI_PROVIDER_PRESETS: Record<AiProviderId, AiProviderPreset> = {
  gemini: {
    id: 'gemini',
    label: 'Google AI Studio (Gemini API)',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-3.5-flash-lite',
    requiresKey: true,
    authFormat: 'Header: x-goog-api-key: <KEY> (Gemini generateContent JSON)',
    corsNoteEn: 'Direct browser CORS supported. Free tier available in Google AI Studio without credit card.',
    corsNoteDe: 'Direkte Browser-CORS-Anfragen unterstützt. Kostenloser Free Tier in Google AI Studio verfügbar.',
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-3.5-flash',
    requiresKey: true,
    authFormat: 'Header: Authorization: Bearer <KEY> (OpenAI Chat Completions)',
    corsNoteEn: 'Direct browser CORS supported. Set a strict credit cap in your OpenRouter key settings.',
    corsNoteDe: 'Direkte Browser-CORS-Anfragen unterstützt. Setze ein strenges Kredit-Limit in den OpenRouter-Key-Einstellungen.',
  },
  ollama: {
    id: 'ollama',
    label: 'Local Ollama (localhost)',
    defaultBaseUrl: 'http://localhost:11434/v1',
    defaultModel: 'llama3.2-vision',
    requiresKey: false,
    authFormat: 'Local OpenAI-compatible endpoint (no API key needed)',
    corsNoteEn: 'Runs 100% locally. Start Ollama with OLLAMA_ORIGINS=* so your browser can call localhost:11434.',
    corsNoteDe: 'Läuft 100 % lokal. Starte Ollama mit OLLAMA_ORIGINS=*, damit der Browser localhost:11434 erreichen kann.',
  },
  custom: {
    id: 'custom',
    label: 'Custom OpenAI-Compatible Endpoint',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    requiresKey: true,
    authFormat: 'Header: Authorization: Bearer <KEY> (OpenAI Chat Completions)',
    corsNoteEn: 'Endpoint must permit browser CORS (Access-Control-Allow-Origin) or run via a personal proxy.',
    corsNoteDe: 'Endpunkt muss Browser-CORS erlauben (Access-Control-Allow-Origin) oder über einen eigenen Proxy laufen.',
  },
};

export interface ByokSettings {
  provider: AiProviderId;
  baseUrl: string;
  model: string;
  storageMode: KeyStorageMode;
  apiKey: string;
}

const META_STORAGE_KEY = 'robobench_byok_meta_v1';
const SECRET_STORAGE_KEY = 'robobench_byok_key_v1';

export function loadByokSettings(): ByokSettings {
  const fallback: ByokSettings = {
    provider: 'gemini',
    baseUrl: AI_PROVIDER_PRESETS.gemini.defaultBaseUrl,
    model: AI_PROVIDER_PRESETS.gemini.defaultModel,
    storageMode: 'session',
    apiKey: '',
  };

  try {
    const rawMeta = window.localStorage.getItem(META_STORAGE_KEY);
    if (rawMeta) {
      const meta = JSON.parse(rawMeta) as Partial<Omit<ByokSettings, 'apiKey'>>;
      if (meta.provider && meta.provider in AI_PROVIDER_PRESETS) {
        fallback.provider = meta.provider;
      }
      if (typeof meta.baseUrl === 'string' && meta.baseUrl.trim()) {
        fallback.baseUrl = meta.baseUrl;
      } else {
        fallback.baseUrl = AI_PROVIDER_PRESETS[fallback.provider].defaultBaseUrl;
      }
      if (typeof meta.model === 'string' && meta.model.trim()) {
        fallback.model = meta.model;
      } else {
        fallback.model = AI_PROVIDER_PRESETS[fallback.provider].defaultModel;
      }
      if (meta.storageMode === 'local' || meta.storageMode === 'session') {
        fallback.storageMode = meta.storageMode;
      }
    }

    const store = fallback.storageMode === 'local' ? window.localStorage : window.sessionStorage;
    fallback.apiKey = store.getItem(SECRET_STORAGE_KEY) ?? '';
  } catch {
    // Ignore storage access errors
  }

  return fallback;
}

export function saveByokSettings(settings: ByokSettings): void {
  try {
    const meta = {
      provider: settings.provider,
      baseUrl: settings.baseUrl.trim(),
      model: settings.model.trim(),
      storageMode: settings.storageMode,
    };
    window.localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));

    // Always clear the unused storage slot so stale keys do not linger
    window.sessionStorage.removeItem(SECRET_STORAGE_KEY);
    window.localStorage.removeItem(SECRET_STORAGE_KEY);

    if (settings.apiKey.trim()) {
      const target = settings.storageMode === 'local' ? window.localStorage : window.sessionStorage;
      target.setItem(SECRET_STORAGE_KEY, settings.apiKey.trim());
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearByokKey(): void {
  try {
    window.sessionStorage.removeItem(SECRET_STORAGE_KEY);
    window.localStorage.removeItem(SECRET_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
