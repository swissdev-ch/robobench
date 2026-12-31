import type { BoardProfile, ProbedI2CDevice, WiringDraftMapping } from '../boards/types';
import { AI_PROVIDER_PRESETS, type ByokSettings } from './providers';

async function callProvider(
  settings: ByokSettings,
  prompt: string,
  imageDataUrl?: string
): Promise<string> {
  const preset = AI_PROVIDER_PRESETS[settings.provider];
  if (preset.requiresKey && !settings.apiKey.trim()) {
    throw new Error('Missing BYOK API key. Open BYOK Settings to configure a key.');
  }

  const base = settings.baseUrl.replace(/\/+$/, '');

  if (settings.provider === 'gemini') {
    const url = `${base}/models/${encodeURIComponent(settings.model)}:generateContent`;
    const parts: Array<Record<string, unknown>> = [{ text: prompt }];

    if (imageDataUrl) {
      const match = /^data:(.+?);base64,(.+)$/.exec(imageDataUrl);
      if (match && match[1] && match[2]) {
        parts.push({
          inline_data: {
            mime_type: match[1],
            data: match[2],
          },
        });
      }
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': settings.apiKey.trim(),
      },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { temperature: 0.2 },
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API HTTP ${res.status}: ${errText.slice(0, 220)}`);
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('\n') ?? '';
    if (!text.trim()) throw new Error('Empty response from Gemini API.');
    return text.trim();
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

  const content = imageDataUrl
    ? [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: imageDataUrl } },
      ]
    : prompt;

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: settings.model,
      temperature: 0.2,
      messages: [{ role: 'user', content }],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Provider HTTP ${res.status}: ${errText.slice(0, 220)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content ?? '';
  if (!text.trim()) throw new Error('Empty response from AI provider.');
  return text.trim();
}

function extractJsonBlock(raw: string): Record<string, unknown> {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
  const candidate = fenced?.[1] ?? raw;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error('AI response did not contain a valid JSON object.');
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
}

export async function analyzeWiringPhotoWithByok(
  settings: ByokSettings,
  imageDataUrl: string,
  board: BoardProfile,
  userNotes: string
): Promise<WiringDraftMapping> {
  const prompt = `You are a hardware diagnostics assistant for RoboBench (an open MicroPython workbench).
Analyze the attached wiring photo. The board could be a Cytron Robo Pico, Raspberry Pi Pico, custom shield, breakout modules, or any unlisted MicroPython carrier board.
Active selected profile hint: ${board.name} (${board.mcu}).
User notes: ${userNotes || 'None'}.

Return ONLY valid JSON matching this exact schema (no markdown commentary outside JSON):
{
  "boardGuess": "string",
  "detectedOrSuspectedDevices": ["string"],
  "confidence": 0.0,
  "warnings": ["string"],
  "pinAssignments": [
    {
      "portOrPins": "e.g. Grove 5 (GP6/GP26) or S4 (GP15)",
      "deviceName": "e.g. VEML6040 Color Sensor or Unknown Breakout",
      "kind": "motor | servo | i2c | ultrasonic | adc | gpio | unknown",
      "pins": [6, 26],
      "confidence": 0.0,
      "notes": "short engineering note"
    }
  ],
  "generatedDriverSnippet": "safe MicroPython test snippet"
}

Rules:
- Never claim passive wiring is 100% certain; keep confidence realistic (0.35..0.88).
- Highlight wiring polarity risks, shared-pin conflicts (e.g. GP26), or missing power rails in warnings.`;

  const raw = await callProvider(settings, prompt, imageDataUrl);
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
      deviceName: String(obj.deviceName ?? 'Suspected Peripheral'),
      kind,
      pins,
      confidence: Math.max(0, Math.min(1, Number(obj.confidence ?? 0.55))),
      notes: String(obj.notes ?? ''),
      // Critical invariant: AI guesses NEVER start verified
      verification: 'unverified' as const,
    };
  });

  return {
    boardGuess: String(parsed.boardGuess ?? board.name),
    detectedOrSuspectedDevices: Array.isArray(parsed.detectedOrSuspectedDevices)
      ? parsed.detectedOrSuspectedDevices.map(String)
      : [],
    pinAssignments,
    confidence: Math.max(0, Math.min(1, Number(parsed.confidence ?? 0.65))),
    warnings: Array.isArray(parsed.warnings) ? parsed.warnings.map(String) : [],
    generatedDriverSnippet: String(
      parsed.generatedDriverSnippet ?? '# Verify pin mapping in Stage 3 before executing hardware code.'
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
