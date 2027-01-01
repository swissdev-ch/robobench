import type {
  BoardProfile,
  BoardSystemInfo,
  InspectedFileInfo,
  ProbedI2CDevice,
  WiringDraftMapping,
} from '../boards/types';
import type { ConnectionState, ConsoleEntry, LiveTelemetry } from '../serial/types';
import { AI_PROVIDER_PRESETS, type ByokSettings } from './providers';

export type AiCustomPartControl =
  | {
      id: string;
      label: string;
      type: 'button';
      code: string;
    }
  | {
      id: string;
      label: string;
      type: 'slider';
      min: number;
      max: number;
      step?: number;
      unit?: string;
      defaultValue: number;
      codeTemplate: string;
    }
  | {
      id: string;
      label: string;
      type: 'read';
      unit?: string;
      code: string;
    };

export interface AiCustomPart {
  id: string;
  name: string;
  pins: string;
  kind: 'sensor' | 'actuator' | 'module';
  description?: string;
  controls: AiCustomPartControl[];
}

export type RoboBenchAiAction =
  | { action: 'run_scan'; label: string }
  | { action: 'read_sensors'; label: string }
  | { action: 'ping_repl'; label: string }
  | { action: 'run_snippet'; label: string; code: string }
  | { action: 'insert_code'; label: string; code: string }
  | { action: 'upload_main'; label: string; code: string }
  | { action: 'set_motor'; label: string; motorId: string; speed: number }
  | { action: 'set_servo'; label: string; servoId: string; angle: number }
  | { action: 'beep_buzzer'; label: string }
  | { action: 'estop'; label: string }
  | {
      action: 'create_custom_part';
      label: string;
      partId?: string;
      name: string;
      pins: string;
      kind?: 'sensor' | 'actuator' | 'module';
      description?: string;
      controls: AiCustomPartControl[];
    };

export const READONLY_AI_ACTIONS = new Set<RoboBenchAiAction['action']>([
  'run_scan',
  'read_sensors',
  'ping_repl',
]);

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imageDataUrl?: string;
  actions?: RoboBenchAiAction[];
  ts: string;
}

export function parseAiMessageActions(raw: string): {
  cleanText: string;
  actions: RoboBenchAiAction[];
} {
  const actions: RoboBenchAiAction[] = [];
  const regex = /```robobench-action\s*([\s\S]*?)```/gi;
  const cleanText = raw
    .replace(regex, (_full, jsonBody: string) => {
      try {
        const parsed = JSON.parse(jsonBody.trim()) as RoboBenchAiAction | RoboBenchAiAction[];
        if (Array.isArray(parsed)) {
          for (const a of parsed) {
            if (a && typeof a.action === 'string') actions.push(a);
          }
        } else if (parsed && typeof parsed.action === 'string') {
          actions.push(parsed);
        }
      } catch {
        // Ignore malformed action blocks
      }
      return '';
    })
    .trim();
  return { cleanText: cleanText || raw.trim(), actions };
}

export interface RoboBenchDebugContext {
  locale: 'de' | 'en';
  board: BoardProfile;
  connectionState: ConnectionState;
  systemInfo: BoardSystemInfo | null;
  i2cDevices: ProbedI2CDevice[];
  inspectedFiles: InspectedFileInfo[];
  detectedSensorIds: string[];
  telemetry: LiveTelemetry;
  recentConsole: ConsoleEntry[];
  lastSerialError: string | null;
  lastAiError: string | null;
}

/**
 * Downscales large smartphone photos to <= 1280px JPEG so browser Vision API
 * requests finish in 2-5 seconds instead of stalling on 10 MB base64 payloads.
 */
export async function resizeImageForVision(
  dataUrl: string,
  maxDimension = 1280,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function validateProviderBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid API Base URL. Please enter a valid https:// URL.');
  }
  const isLocal =
    parsed.hostname === 'localhost' ||
    parsed.hostname === '127.0.0.1' ||
    parsed.hostname === '[::1]';
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocal)) {
    throw new Error(
      'Insecure API Base URL blocked: use https:// (plain http:// is only allowed for localhost).'
    );
  }
  return trimmed;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        `Request timed out after ${Math.round(timeoutMs / 1000)}s. Check internet connection, model ID, or API quota.`
      );
    }
    throw new Error(
      `Network / CORS error reaching ${url}: ${err instanceof Error ? err.message : String(err)}`
    );
  } finally {
    window.clearTimeout(timer);
  }
}

function parseProviderError(status: number, rawBody: string): string {
  try {
    const parsed = JSON.parse(rawBody) as {
      error?: { message?: string; status?: string };
      message?: string;
    };
    const msg = parsed.error?.message || parsed.message;
    if (msg) return `HTTP ${status}: ${msg}`;
  } catch {
    // Plain text fallback
  }
  return `HTTP ${status}: ${rawBody.slice(0, 260) || 'Empty error body'}`;
}

type ThinkingStrategy = 'primary' | 'low_level' | 'none';

function buildGeminiGenerationConfig(
  model: string,
  temperature: number,
  jsonMode?: boolean,
  thinkingStrategy: ThinkingStrategy = 'primary'
): Record<string, unknown> {
  const cfg: Record<string, unknown> = {
    temperature,
    maxOutputTokens: jsonMode ? 4096 : 3072,
  };
  if (jsonMode) {
    cfg.responseMimeType = 'application/json';
  }
  if (thinkingStrategy === 'low_level') {
    cfg.thinkingConfig = { thinkingLevel: 'low', includeThoughts: false };
    return cfg;
  }
  if (thinkingStrategy === 'primary') {
    const lower = model.toLowerCase();
    // Gemini Helium, Gemini 4, and Gemini 3.x models use lowercase thinkingLevel
    // ("minimal" | "low" | "medium" | "high" | "xhigh") + includeThoughts: false.
    if (
      lower.includes('helium') ||
      lower.includes('hydrogen') ||
      lower.includes('neon') ||
      lower.includes('carbon') ||
      lower.includes('argon') ||
      lower.includes('gemini-4') ||
      lower.includes('gemini-3')
    ) {
      cfg.thinkingConfig = {
        thinkingLevel:
          lower.includes('carbon') || lower.includes('pro') || lower.includes('neon')
            ? 'low'
            : 'minimal',
        includeThoughts: false,
      };
    } else if (lower.includes('pro')) {
      cfg.thinkingConfig = { thinkingBudget: 512 };
    } else if (lower.includes('2.5') || lower.includes('flash') || lower.includes('preview')) {
      cfg.thinkingConfig = { thinkingBudget: 0 };
    }
  }
  return cfg;
}

async function sendGeminiRequest(
  settings: ByokSettings,
  contents: Array<Record<string, unknown>>,
  options: {
    systemInstruction?: string;
    temperature: number;
    jsonMode?: boolean;
    timeoutMs: number;
  }
): Promise<string> {
  const base = validateProviderBaseUrl(settings.baseUrl);
  const primaryModel = settings.model.trim();

  const executeForModel = async (targetModel: string): Promise<Response> => {
    const url = `${base}/models/${encodeURIComponent(targetModel)}:generateContent`;

    const makeRequest = async (strategy: ThinkingStrategy): Promise<Response> => {
      const body: Record<string, unknown> = {
        contents,
        generationConfig: buildGeminiGenerationConfig(
          targetModel,
          options.temperature,
          options.jsonMode,
          strategy
        ),
      };
      if (options.systemInstruction) {
        body.systemInstruction = { parts: [{ text: options.systemInstruction }] };
      }
      return fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': settings.apiKey.trim(),
          },
          body: JSON.stringify(body),
        },
        options.timeoutMs
      );
    };

    let res = await makeRequest('primary');
    if (!res.ok && res.status === 400) {
      const firstErr = await res.text();
      if (firstErr.toLowerCase().includes('thinking')) {
        res = await makeRequest('low_level');
        if (!res.ok && res.status === 400) {
          const secondErr = await res.text();
          if (secondErr.toLowerCase().includes('thinking')) {
            res = await makeRequest('none');
          } else {
            throw new Error(`Gemini API ${parseProviderError(res.status, secondErr)}`);
          }
        }
      } else {
        throw new Error(`Gemini API ${parseProviderError(res.status, firstErr)}`);
      }
    }
    return res;
  };

  let res = await executeForModel(primaryModel);

  // Automatic retry on transient Google 503 overload spikes
  if (!res.ok && res.status === 503) {
    await new Promise((r) => setTimeout(r, 1600));
    res = await executeForModel(primaryModel);
  }

  // If the selected model is still overloaded (503), automatically fall back to gemini-3.5-flash-lite once
  if (!res.ok && res.status === 503 && primaryModel !== 'gemini-3.5-flash-lite') {
    const fallbackRes = await executeForModel('gemini-3.5-flash-lite');
    if (fallbackRes.ok) {
      res = fallbackRes;
    }
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API ${parseProviderError(res.status, errText)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      finishReason?: string;
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    }>;
    promptFeedback?: { blockReason?: string };
  };

  if (data.promptFeedback?.blockReason) {
    throw new Error(`Gemini blocked the request: ${data.promptFeedback.blockReason}`);
  }

  const text =
    data.candidates?.[0]?.content?.parts
      ?.filter((p) => !p.thought)
      .map((p) => p.text ?? '')
      .join('\n') ?? '';

  if (!text.trim()) {
    const reason = data.candidates?.[0]?.finishReason ?? 'UNKNOWN';
    throw new Error(`Empty response from Gemini API (finishReason: ${reason}).`);
  }
  return text.trim();
}

async function callProvider(
  settings: ByokSettings,
  prompt: string,
  options?: {
    imageDataUrl?: string;
    imageDataUrls?: string[];
    systemInstruction?: string;
    jsonMode?: boolean;
    timeoutMs?: number;
  }
): Promise<string> {
  const preset = AI_PROVIDER_PRESETS[settings.provider];
  if (preset.requiresKey && !settings.apiKey.trim()) {
    throw new Error('Missing BYOK API key. Open BYOK Settings to configure and save your key.');
  }

  const allImages = [
    ...(options?.imageDataUrls ?? []),
    ...(options?.imageDataUrl ? [options.imageDataUrl] : []),
  ];

  const base = validateProviderBaseUrl(settings.baseUrl);
  const timeoutMs =
    options?.timeoutMs ?? (allImages.length > 1 ? 110000 : allImages.length === 1 ? 65000 : 50000);

  if (settings.provider === 'gemini') {
    const parts: Array<Record<string, unknown>> = [{ text: prompt }];
    for (const imgUrl of allImages) {
      const match = /^data:(.+?);base64,(.+)$/.exec(imgUrl);
      if (match && match[1] && match[2]) {
        parts.push({
          inlineData: {
            mimeType: match[1],
            data: match[2],
          },
        });
      }
    }
    return sendGeminiRequest(settings, [{ role: 'user', parts }], {
      systemInstruction: options?.systemInstruction,
      temperature: 0.2,
      jsonMode: options?.jsonMode,
      timeoutMs,
    });
  }

  // OpenAI-compatible path (OpenRouter, Ollama, Custom)
  const url = `${base}/chat/completions`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (settings.apiKey.trim()) {
    headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
  }
  if (settings.provider === 'openrouter') {
    headers['HTTP-Referer'] = window.location.origin;
    headers['X-Title'] = 'RoboBench';
  }

  const messages: Array<Record<string, unknown>> = [];
  if (options?.systemInstruction) {
    messages.push({ role: 'system', content: options.systemInstruction });
  }
  messages.push({
    role: 'user',
    content:
      allImages.length > 0
        ? [
            { type: 'text', text: prompt },
            ...allImages.map((imgUrl) => ({ type: 'image_url', image_url: { url: imgUrl } })),
          ]
        : prompt,
  });

  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: settings.model.trim(),
        temperature: 0.2,
        messages,
      }),
    },
    timeoutMs
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Provider ${parseProviderError(res.status, errText)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content ?? '';
  if (!text.trim()) throw new Error('Empty response from AI provider.');
  return text.trim();
}

export async function testByokConnection(
  settings: ByokSettings
): Promise<{ ok: boolean; latencyMs: number; reply: string }> {
  const t0 = performance.now();
  const reply = await callProvider(settings, 'Reply with exactly: OK', { timeoutMs: 18000 });
  return {
    ok: true,
    latencyMs: Math.round(performance.now() - t0),
    reply: reply.slice(0, 60),
  };
}

export async function fetchAvailableModels(settings: ByokSettings): Promise<string[]> {
  const base = validateProviderBaseUrl(settings.baseUrl);
  if (settings.provider === 'gemini') {
    if (!settings.apiKey.trim()) throw new Error('Enter your Google AI Studio API key first.');
    const res = await fetchWithTimeout(
      `${base}/models`,
      {
        method: 'GET',
        headers: { 'x-goog-api-key': settings.apiKey.trim() },
      },
      12000
    );
    if (!res.ok) {
      throw new Error(`Gemini Models ${parseProviderError(res.status, await res.text())}`);
    }
    const data = (await res.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const excluded = ['embedding', 'tts', 'imagen', 'veo', 'aqa', 'robotics', 'computer-use', 'audio'];
    const scoreModel = (id: string): number => {
      const l = id.toLowerCase();
      let s = 0;
      if (l === 'gemini-helium' || l.includes('helium')) s += 520;
      else if (l.includes('gemini-4') || l.includes('neon') || l.includes('carbon') || l.includes('hydrogen')) s += 500;
      else if (l.includes('gemini-3.8')) s += 460;
      else if (l.includes('gemini-3.5')) s += 430;
      else if (l.includes('gemini-3')) s += 400;
      else if (l.includes('gemini-2.5')) s += 300;
      else if (l.includes('latest')) s += 250;
      else if (l.includes('gemini-2.0')) s += 150;
      else if (l.includes('gemini-1.5')) s += 50;
      if (l.includes('flash-lite')) s += 35;
      else if (l.includes('flash')) s += 45;
      else if (l.includes('pro')) s += 30;
      if (l.includes('exp') || l.includes('001') || l.includes('002')) s -= 15;
      return s;
    };
    return (data.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => (m.name ?? '').replace(/^models\//, ''))
      .filter((id) => id.startsWith('gemini-') && !excluded.some((ex) => id.toLowerCase().includes(ex)))
      .sort((a, b) => scoreModel(b) - scoreModel(a) || a.localeCompare(b))
      .slice(0, 24);
  }

  // OpenAI-compatible /models
  const headers: Record<string, string> = {};
  if (settings.apiKey.trim()) headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
  const res = await fetchWithTimeout(`${base}/models`, { method: 'GET', headers }, 12000);
  if (!res.ok) {
    throw new Error(`Models ${parseProviderError(res.status, await res.text())}`);
  }
  const data = (await res.json()) as { data?: Array<{ id?: string }> };
  return (data.data ?? [])
    .map((m) => m.id ?? '')
    .filter(Boolean)
    .slice(0, 20);
}

function sanitizeJsonControlChars(input: string): string {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    const code = input.charCodeAt(i);
    if (inString) {
      if (escaped) {
        out += ch;
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        out += ch;
        escaped = true;
        continue;
      }
      if (ch === '"') {
        out += ch;
        inString = false;
        continue;
      }
      if (code < 0x20) {
        if (ch === '\n') out += '\\n';
        else if (ch === '\r') out += '\\r';
        else if (ch === '\t') out += '\\t';
        else out += `\\u${code.toString(16).padStart(4, '0')}`;
        continue;
      }
      out += ch;
    } else {
      if (ch === '"') {
        inString = true;
      }
      out += ch;
    }
  }
  return out;
}

function extractJsonBlock(raw: string): Record<string, unknown> {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
  const candidate = fenced?.[1] ?? raw;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error('AI response did not contain a valid JSON object.');
  }
  const slice = candidate.slice(firstBrace, lastBrace + 1);
  try {
    return JSON.parse(slice) as Record<string, unknown>;
  } catch {
    const sanitized = sanitizeJsonControlChars(slice).replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(sanitized) as Record<string, unknown>;
  }
}

export async function analyzeWiringPhotoWithByok(
  settings: ByokSettings,
  imageDataUrls: string | string[],
  board: BoardProfile,
  userNotes: string,
  locale: 'de' | 'en' = 'en',
  knownScanSummary?: string
): Promise<WiringDraftMapping> {
  const rawImages = Array.isArray(imageDataUrls) ? imageDataUrls : [imageDataUrls];
  if (rawImages.length === 0) {
    throw new Error('No wiring photo provided.');
  }
  const compressedImages = await Promise.all(
    rawImages.map((url) => resizeImageForVision(url, 896, 0.76))
  );
  const isArduino = board.runtime === 'arduino';
  const snippetLang = isArduino ? 'Arduino C++' : 'MicroPython';
  const langInstruction =
    locale === 'de'
      ? `CRITICAL LANGUAGE RULE: Write ALL human-readable JSON string values (boardGuess, detectedOrSuspectedDevices, deviceName, notes, warnings, followUpQuestions.question, followUpQuestions.whereToLook, and ${snippetLang} comments) strictly in clear German (Deutsch)!`
      : `Write all human-readable JSON string values and ${snippetLang} comments in clear English.`;

  const multiPhotoNote =
    compressedImages.length > 1
      ? `You are given ${compressedImages.length} photos showing different angles / close-ups of the SAME robot/circuit. Cross-reference wires, pin headers, silkscreen labels, and breakout modules across ALL ${compressedImages.length} images to produce ONE unified wiring draft.`
      : 'Analyze the attached wiring photo.';

  const prompt = `You are a hardware diagnostics assistant for RoboBench (an open MicroPython & Arduino hardware workbench).
${langInstruction}
${multiPhotoNote}
The board could be an Arduino (Uno, Nano, Mega, etc.), Cytron Robo Pico, Raspberry Pi Pico, ESP32/ESP8266, custom motor shield, breakout modules, or any unlisted carrier board.
Active selected profile hint: ${board.name} (${board.mcu}, runtime: ${board.runtime ?? 'micropython'}).
Already detected via USB scan (do NOT contradict confirmed USB scan facts): ${knownScanSummary || 'Not scanned yet'}.
User notes: ${userNotes || 'None'}.

Return ONLY valid JSON matching this exact schema (no markdown commentary outside JSON):
{
  "boardGuess": "string",
  "detectedOrSuspectedDevices": ["string"],
  "confidence": 0.0,
  "warnings": ["string"],
  "pinAssignments": [
    {
      "portOrPins": "e.g. Grove 5 (GP6/GP26), S4 (GP15), or Arduino D9/D10 / A0",
      "deviceName": "e.g. VEML6040 Color Sensor, L298N Motor Driver, or Unknown Breakout",
      "kind": "motor | servo | i2c | ultrasonic | adc | gpio | unknown",
      "pins": [6, 26],
      "confidence": 0.0,
      "notes": "short engineering note"
    }
  ],
  "followUpQuestions": [
    {
      "portOrPins": "e.g. Grove 5 (GP6/GP26) or D4/D5",
      "question": "Ask the user for the exact model/part designation of this unclear sensor/module",
      "whereToLook": "Concrete hint where to find the label (e.g. white silkscreen text on the front/back of the blue PCB, text engraved on the small black IC chip, or product name on the order/kit packaging)"
    }
  ],
  "generatedDriverSnippet": "safe ${snippetLang} test snippet"
}

Rules:
- Escape all newlines inside JSON string values as \\n (never emit raw unescaped line breaks or tabs inside JSON strings).
- Never claim passive wiring is 100% certain; keep confidence realistic (0.35..0.88).
- For RP2040 / Cytron Robo Pico I2C snippets, ALWAYS use \`machine.SoftI2C(sda=Pin(...), scl=Pin(...), freq=100000)\` (never hardware \`I2C(1, sda=Pin(6), scl=Pin(26))\` because GP6 and GP26 are both SDA pins on RP2040).
- For EVERY sensor or breakout module that cannot be read or identified with high confidence (< 0.75 or unknown), you MUST add a helpful entry in "followUpQuestions" asking for the exact designation and giving a concrete "whereToLook" hint on the PCB/module.
- Highlight wiring polarity risks, shared-pin conflicts (e.g. GP26), voltage level mismatches (3.3V vs 5V), or missing power rails in warnings.`;

  const raw = await callProvider(settings, prompt, {
    imageDataUrls: compressedImages,
    jsonMode: true,
    timeoutMs: compressedImages.length > 1 ? 120000 : 90000,
  });
  const parsed = extractJsonBlock(raw);

  const rawAssignments = Array.isArray(parsed.pinAssignments) ? parsed.pinAssignments : [];
  const pinAssignments = rawAssignments.map((item, idx) => {
    const obj = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>;
    const pins = Array.isArray(obj.pins)
      ? obj.pins.map((p) => Number(p)).filter((n) => Number.isFinite(n))
      : [];
    const kindVal = String(obj.kind ?? 'unknown');
    const validKinds = ['motor', 'servo', 'i2c', 'ultrasonic', 'adc', 'gpio', 'unknown'] as const;
    const kind = validKinds.includes(kindVal as (typeof validKinds)[number])
      ? (kindVal as (typeof validKinds)[number])
      : 'unknown';

    return {
      id: `draft-${idx}-${Date.now().toString(36)}`,
      portOrPins: String(obj.portOrPins ?? 'Unassigned'),
      deviceName: String(obj.deviceName ?? (locale === 'de' ? 'Vermutetes Modul' : 'Suspected Peripheral')),
      kind,
      pins,
      confidence: Math.max(0, Math.min(1, Number(obj.confidence ?? 0.55))),
      notes: String(obj.notes ?? ''),
      verification: 'unverified' as const,
    };
  });

  const rawQuestions = Array.isArray(parsed.followUpQuestions) ? parsed.followUpQuestions : [];
  const followUpQuestions = rawQuestions
    .map((q, idx) => {
      const obj = (typeof q === 'object' && q !== null ? q : {}) as Record<string, unknown>;
      return {
        id: `fq-${idx}-${Date.now().toString(36)}`,
        portOrPins: String(obj.portOrPins ?? ''),
        question: String(obj.question ?? '').trim(),
        whereToLook: String(obj.whereToLook ?? '').trim(),
      };
    })
    .filter((q) => q.question.length > 0);

  return {
    boardGuess: String(parsed.boardGuess ?? board.name),
    detectedOrSuspectedDevices: Array.isArray(parsed.detectedOrSuspectedDevices)
      ? parsed.detectedOrSuspectedDevices.map(String)
      : [],
    pinAssignments,
    followUpQuestions,
    confidence: Math.max(0, Math.min(1, Number(parsed.confidence ?? 0.65))),
    warnings: Array.isArray(parsed.warnings) ? parsed.warnings.map(String) : [],
    generatedDriverSnippet: String(
      parsed.generatedDriverSnippet ?? '# Verify pin mapping before executing hardware code.'
    ),
    source: 'byok-ai',
  };
}

export function createDemoWiringDraft(board: BoardProfile): WiringDraftMapping {
  return {
    boardGuess:
      board.layoutKind === 'robo-pico'
        ? 'Cytron Robo Pico + Raspberry Pi Pico (with mixed Grove modules)'
        : `${board.name} (Open-World Carrier / Breakout Assembly)`,
    detectedOrSuspectedDevices: [
      'HC-SR04 / Maker Ultrasonic (passive GPIO — verify with Stage 1 delta)',
      'VEML6040 RGBW Color Breakout (SoftI2C 0x10)',
      'IR Reflectance Line Sensor (analog ADC1)',
      'Geekservo on Servo Port S4 (GP15)',
      'Unknown I2C Breakout @ 0x42 on Grove 3 (GP4/GP5)',
    ],
    pinAssignments: [
      {
        id: 'demo-ultra',
        portOrPins: 'Grove 2 (GP2 / GP3)',
        deviceName: 'Ultrasonic Sensor (HC-SR04)',
        kind: 'ultrasonic',
        pins: [2, 3],
        confidence: 0.74,
        notes: 'Passive sensor — verify TRIG/ECHO polarity via live hand-wave delta.',
        verification: 'unverified',
      },
      {
        id: 'demo-color',
        portOrPins: 'Grove 5 (GP6 / GP26)',
        deviceName: 'VEML6040 Color Sensor (SoftI2C)',
        kind: 'i2c',
        pins: [6, 26],
        confidence: 0.82,
        notes: 'GP26 is not hardware SCL on RP2040; requires SoftI2C.',
        verification: 'unverified',
      },
      {
        id: 'demo-reflect',
        portOrPins: 'Grove 6 (GP27 / ADC1)',
        deviceName: 'IR Reflectance Sensor',
        kind: 'adc',
        pins: [27],
        confidence: 0.71,
        notes: 'Uses yellow ADC1 line; avoid driving GP26 while Grove 5 is connected.',
        verification: 'unverified',
      },
      {
        id: 'demo-servo',
        portOrPins: 'Servo 4 (GP15)',
        deviceName: 'Geekservo Actuator',
        kind: 'servo',
        pins: [15],
        confidence: 0.78,
        notes: 'Confirm with Stage 3 Sweep before full range movement.',
        verification: 'unverified',
      },
      {
        id: 'demo-unknown',
        portOrPins: 'Grove 3 (GP4 / GP5)',
        deviceName: 'Unknown I2C Module @ 0x42',
        kind: 'unknown',
        pins: [4, 5],
        confidence: 0.42,
        notes: 'Unrecognized breakout; inspect WHO_AM_I registers in Stage 1.',
        verification: 'unverified',
      },
    ],
    confidence: 0.72,
    warnings: [
      'Check Servo S4 (GP15) 3-pin polarity (Brown=GND, Red=+V, Orange=Signal) before energizing.',
      'Grove 5 and Grove 6 share GP26 on Robo Pico; verify only one device drives GP26.',
      'All AI/photo assignments start UNVERIFIED until confirmed in Stage 3.',
    ],
    generatedDriverSnippet: `# Unverified draft test snippet — confirm pinouts in Stage 3 first
from machine import Pin, ADC, SoftI2C

soft_i2c = SoftI2C(sda=Pin(6), scl=Pin(26), freq=100000)
print("Grove 5 SoftI2C scan:", [hex(a) for a in soft_i2c.scan()])

reflect = ADC(Pin(27))
print("Grove 6 ADC1 raw:", reflect.read_u16())`,
    source: 'demo-draft',
  };
}

export async function suggestDriverWithByok(
  settings: ByokSettings,
  device: ProbedI2CDevice,
  board: BoardProfile
): Promise<string> {
  const prompt = `Write a concise, safe, self-contained MicroPython driver/probe script for:
- Board: ${board.name} (${board.mcu})
- Bus: ${device.soft ? 'SoftI2C' : 'I2C / SoftI2C'} on SDA=GP${device.sda}, SCL=GP${device.scl}
- I2C Address: ${device.hexAddress}
- Known Match: ${device.knownName ?? 'Unknown device'}
- Observed WHO_AM_I / Register reads: ${JSON.stringify(device.whoAmI ?? {})}

Return ONLY clean MicroPython code (no markdown fences, no prose outside Python comments). Include defensive try/except around I2C reads.`;

  const raw = await callProvider(settings, prompt);
  return raw.replace(/^```(?:python)?\s*/i, '').replace(/```\s*$/i, '').trim();
}

export async function adaptScriptToPortsWithByok(
  settings: ByokSettings,
  currentCode: string,
  board: BoardProfile
): Promise<string> {
  const portSummary = {
    board: board.name,
    motors: board.motors.map((m) => ({ id: m.id, pinA: m.pinA, pinB: m.pinB })),
    servos: board.servos.map((s) => ({ id: s.id, pin: s.pin })),
    i2cBuses: board.i2cBuses.map((b) => ({ id: b.id, sda: b.sda, scl: b.scl, soft: b.soft })),
    adcPins: board.adcPins,
    neopixel: board.neopixel,
    buzzer: board.buzzer,
    buttons: board.buttons,
  };

  const prompt = `Adapt the following MicroPython script to match the target board's pin assignments below. Preserve logic and safety teardown (KeyboardInterrupt motor stop).
Target Board Pinout JSON:
${JSON.stringify(portSummary, null, 2)}

Current Script:
${currentCode}

Return ONLY valid MicroPython code (no markdown code fences).`;

  const raw = await callProvider(settings, prompt);
  return raw.replace(/^```(?:python)?\s*/i, '').replace(/```\s*$/i, '').trim();
}

/**
 * Hidden system context prompt injected into BYOK Debug Chat so the AI understands
 * RoboBench's entire architecture, Cytron Robo Pico pinouts, and the user's live diagnostics.
 */
export function buildRoboBenchSystemPrompt(ctx: RoboBenchDebugContext): string {
  const langRule =
    ctx.locale === 'de'
      ? 'Respond clearly and concisely in German (Schweizer/Standard-Deutsch, clear engineering style).'
      : 'Respond clearly and concisely in English (clear engineering style).';

  const recentLogs = ctx.recentConsole
    .slice(-14)
    .map((e) => `[${e.ts} ${e.kind}] ${e.text}`)
    .join('\n');

  return `You are the built-in Hardware & MicroPython Debugging Assistant inside **RoboBench** (https://robobench.web.app, open-source by SwissDev).

## About RoboBench (Purpose & Architecture)
- RoboBench is a browser-based Hardware Test & Programming Workbench supporting:
  - **MicroPython boards over Web Serial Raw REPL (115200 baud)**: Cytron Robo Pico / Raspberry Pi Pico (RP2040), ESP32 DevKit, ESP32-S3, ESP8266 NodeMCU, and custom boards.
  - **Arduino boards (Uno / Nano)**: USB Serial Monitor + C++ (.ino) generator from Scratch Blocks & Rules + optional live pin/motor/servo/I2C control via flashing RoboBench_Bridge.ino.
- **3-Stage Hardware Detection**:
  1. Stage 1 (Auto-Scan): Isolated probes for os.uname(), I2C/SoftI2C + WHO_AM_I, filesystem (boot.py/main.py/config.py/lib/), and live GPIO/ADC baseline-vs-delta.
  2. Stage 2 (Photo + BYOK AI): Wiring photo analysis returning an editable UNVERIFIED draft mapping.
  3. Stage 3 (1-Click Live Verification): Pulse motors, sweep servos, read real sensors, confirm/reject.
- **Hardware Truths**:
  - Passive sensors (HC-SR04 Ultrasonic, IR reflectance) cannot self-identify over GPIO. On a real connected board, RoboBench only shows detected or manually enabled sensors (never fake values).
  - Cytron Robo Pico: M1=GP8/GP9, M2=GP10/GP11, S1..S4=GP12..GP15, NeoPixel=GP18, BTN1/2=GP20/21, Buzzer=GP22, Grove5=GP6/GP26 (requires SoftI2C), Grove6=GP26/GP27 (shares GP26 with Grove5!).
  - ESP32: I2C0=GPIO21/22, ADC1=GPIO32..35 (requires ADC.ATTN_11DB for 3.3V). ESP8266: 10-bit PWM (0..1023), ADC(0).

## Executable Workbench Actions (IMPORTANT!)
You can directly propose workbench/console actions that RoboBench renders as 1-click buttons (or auto-runs for read-only scans when enabled). Whenever executing a scan, reading sensors, running a MicroPython diagnostic snippet, testing a motor/servo, or loading fixed code into the editor would help the user, include one or more fenced blocks using the EXACT tag \`robobench-action\`.
CRITICAL: Write ALL action \`label\`, \`name\`, \`description\`, and control \`label\` strings strictly in ${ctx.locale === 'de' ? 'German (Deutsch)' : 'English'}!

\`\`\`robobench-action
{"action":"run_scan","label":"${ctx.locale === 'de' ? 'Hardware scannen' : 'Scan Hardware'}"}
\`\`\`

Supported actions:
- Read-only (safe): \`run_scan\`, \`read_sensors\`, \`ping_repl\`
- Console/Code: \`run_snippet\` (with \`code\` — executes MicroPython directly on the board!), \`insert_code\` (with \`code\`), \`upload_main\` (with \`code\`)
- Actuators: \`set_motor\` (\`motorId\`, \`speed\` -100..100), \`set_servo\` (\`servoId\`, \`angle\` 0..180), \`beep_buzzer\`, \`estop\`
- **Dynamic Custom Hardware Controls (\`create_custom_part\`)**: Whenever the user connects ANY sensor, actuator, display, or module that is NOT built into RoboBench (e.g. DHT22, VL53L0X ToF, OLED SSD1306, MPU6050, Stepper, Relay, Potentiometer, Encoder, custom LED, etc.), you can create an interactive control panel for it right inside RoboBench's Hardware tab! Example:
\`\`\`robobench-action
{
  "action": "create_custom_part",
  "label": "${ctx.locale === 'de' ? 'Steuerung für DHT22 (GP4) erstellen' : 'Create DHT22 (GP4) control'}",
  "name": "DHT22 Temp/Humidity",
  "pins": "GP4",
  "kind": "sensor",
  "description": "${ctx.locale === 'de' ? 'Liest Temperatur und Luftfeuchtigkeit über das MicroPython-dht-Modul.' : 'Reads temperature and humidity via MicroPython dht module.'}",
  "controls": [
    {"id": "read-dht", "label": "${ctx.locale === 'de' ? 'Messwert lesen' : 'Read value'}", "type": "read", "code": "import dht, machine\\nd = dht.DHT22(machine.Pin(4))\\nd.measure()\\nprint(f'{d.temperature():.1f} C / {d.humidity():.1f}%')"}
  ]
}
\`\`\`
Control types supported inside \`controls\`:
  - \`{"id":"...", "label":"...", "type":"read", "unit":"...", "code":"<MicroPython that prints value>"}\`
  - \`{"id":"...", "label":"...", "type":"button", "code":"<MicroPython to run on click>"}\`
  - \`{"id":"...", "label":"...", "type":"slider", "min":0, "max":100, "step":5, "unit":"%", "defaultValue":50, "codeTemplate":"<MicroPython using {{value}}>"}\`

## Live User Session Diagnostics (Read-Only Context)
- Active Board Profile: ${ctx.board.name} (${ctx.board.id} / runtime: ${ctx.board.runtime ?? 'micropython'} / ${ctx.board.mcu})
- Connection State: ${ctx.connectionState}
- Board os.uname(): ${ctx.systemInfo ? `${ctx.systemInfo.machine} | ${ctx.systemInfo.implementation}` : 'Not scanned yet'}
- Detected I2C Devices: ${ctx.i2cDevices.length > 0 ? ctx.i2cDevices.map((d) => `${d.hexAddress} (${d.knownName ?? 'Unknown'}) on GP${d.sda}/GP${d.scl}`).join('; ') : 'None detected / not scanned'}
- Active / Detected Sensors in Rail: ${ctx.detectedSensorIds.length > 0 ? ctx.detectedSensorIds.join(', ') : 'None enabled yet'}
- Inspected Files: ${ctx.inspectedFiles.length > 0 ? ctx.inspectedFiles.map((f) => `${f.path} (pins: ${f.pinHints.join(',')})`).join('; ') : 'None'}
- Last Serial Error: ${ctx.lastSerialError ?? 'None'}
- Last AI Error: ${ctx.lastAiError ?? 'None'}
- Recent Serial REPL Console Logs:
${recentLogs || '(empty)'}

## Assistant Rules
- ${langRule}
- Give concrete, actionable step-by-step debugging advice grounded in the live diagnostics above (quote exact tracebacks or missing steps when visible).
- When suggesting MicroPython snippets, keep them short, safe (motor PWM zero on exit), and matched to the active board's GPIO pins.
- Never pretend an unverified/unconnected sensor is active. Remind the user to run Scan Hardware or enable/read passive sensors in Hardware/Scan if needed.`;
}

export async function chatWithRoboBenchAi(
  settings: ByokSettings,
  history: AiChatMessage[],
  userMessage: string,
  context: RoboBenchDebugContext,
  imageDataUrl?: string
): Promise<string> {
  const preset = AI_PROVIDER_PRESETS[settings.provider];
  if (preset.requiresKey && !settings.apiKey.trim()) {
    throw new Error('Missing BYOK API key. Open BYOK Settings to configure and save your key.');
  }

  const systemPrompt = buildRoboBenchSystemPrompt(context);
  const base = validateProviderBaseUrl(settings.baseUrl);
  const recentHistory = history.slice(-10);
  const compressedImage = imageDataUrl ? await resizeImageForVision(imageDataUrl, 896, 0.76) : undefined;

  if (settings.provider === 'gemini') {
    const toGeminiParts = async (
      text: string,
      imgUrl?: string
    ): Promise<Array<Record<string, unknown>>> => {
      const parts: Array<Record<string, unknown>> = [
        {
          text:
            text ||
            (context.locale === 'de' ? 'Bitte analysiere dieses Bild.' : 'Please analyze this image.'),
        },
      ];
      if (imgUrl) {
        const comp = await resizeImageForVision(imgUrl, 896, 0.76);
        const match = /^data:(.+?);base64,(.+)$/.exec(comp);
        if (match && match[1] && match[2]) {
          parts.push({
            inlineData: {
              mimeType: match[1],
              data: match[2],
            },
          });
        }
      }
      return parts;
    };

    // Preserve conversation context (including recent images) and merge consecutive same-role
    // turns so Gemini never rejects consecutive user messages after a retry.
    const rawTurns: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> = [];
    for (let i = 0; i < recentHistory.length; i++) {
      const m = recentHistory[i]!;
      // Keep image context for the last 2 messages in history so "Try again" / follow-ups still see it
      const keepImg = i >= recentHistory.length - 2 ? m.imageDataUrl : undefined;
      rawTurns.push({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: await toGeminiParts(m.text, keepImg),
      });
    }
    rawTurns.push({
      role: 'user',
      parts: await toGeminiParts(userMessage, compressedImage),
    });

    const contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> = [];
    for (const turn of rawTurns) {
      const prev = contents[contents.length - 1];
      if (prev && prev.role === turn.role) {
        prev.parts.push(...turn.parts);
      } else {
        contents.push({ role: turn.role, parts: [...turn.parts] });
      }
    }

    return sendGeminiRequest(settings, contents, {
      systemInstruction: systemPrompt,
      temperature: 0.3,
      jsonMode: false,
      timeoutMs: 120000,
    });
  }

  // OpenAI-compatible chat path
  const url = `${base}/chat/completions`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (settings.apiKey.trim()) headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
  if (settings.provider === 'openrouter') {
    headers['HTTP-Referer'] = window.location.origin;
    headers['X-Title'] = 'RoboBench';
  }

  const userContent = compressedImage
    ? [
        { type: 'text', text: userMessage || 'Analyze this image.' },
        { type: 'image_url', image_url: { url: compressedImage } },
      ]
    : userMessage;

  const messages = [
    { role: 'system', content: systemPrompt },
    ...recentHistory.map((m) => ({ role: m.role, content: m.text })),
    { role: 'user', content: userContent },
  ];

  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: settings.model.trim(),
        temperature: 0.3,
        messages,
      }),
    },
    compressedImage ? 90000 : 60000
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Provider ${parseProviderError(res.status, errText)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content ?? '';
  if (!text.trim()) throw new Error('Empty reply from AI provider.');
  return text.trim();
}
