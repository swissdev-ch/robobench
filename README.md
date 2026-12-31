# RoboBench

**Browser-based Hardware Test & MicroPython Workbench** for the **Cytron Robo Pico**, **Raspberry Pi Pico**, and any extensible MicroPython/Serial board.

> **Live Web App (Hosted on Firebase):** **[https://robobench.web.app](https://robobench.web.app)**

Built as a flat, high-contrast engineering instrument — zero tracking, local-first USB Web Serial communication, bilingual **German (`DE`) / English (`EN`)** UI, and an open 3-stage hardware discovery workflow.

- **Live App:** [https://robobench.web.app](https://robobench.web.app)
- **Repository:** [github.com/swissdev-ch/robobench](https://github.com/swissdev-ch/robobench)
- **Maintainer:** SwissDev (`swissdev.ch@gmail.com`)
- **License:** [CC BY-NC-SA 4.0](LICENSE) (Personal / Educational / Non-Commercial Open Source with Attribution & ShareAlike)
- **Built with:** Developed with the assistance of **Google Antigravity**

---

## Core Architecture

### 1. Open `BoardProfile` System (`src/boards/`)
- **`Cytron Robo Pico`** (`roboPicoProfile.ts`): Default reference preset with `M1` (`GP8`/`GP9`), `M2` (`GP10`/`GP11`), Servos `S1`–`S4` (`GP12`–`GP15`), NeoPixel (`GP18`), Buttons (`GP20`/`GP21`), Buzzer (`GP22`), Grove 1–7, Maker Port, SoftI2C support, and shared-pin (`GP26`) conflict warnings.
- **`Generic MicroPython / RP2040`** (`genericPicoProfile.ts`): Auto-populated at runtime from `os.uname()` and `sys.implementation`.
- **Custom Boards** (`boardStore.ts`): Create, duplicate, edit, import/export JSON, and persist custom motor, servo, I2C, and ADC pinouts locally in the browser.

### 2. Three-Stage Hardware Detection (`src/probes/`)
Passive sensors and actuators (DC motors, servos, HC-SR04 ultrasonic, analog line sensors) cannot self-identify over GPIOs. RoboBench combines three stages:
1. **Stage 1 — Isolated USB / MicroPython Auto-Scan**: Uses Raw REPL (`Ctrl-C` -> motor-safe PWM zero -> `Ctrl-A` / `Ctrl-D`) with sentinel-framed JSON (`__RB_BEGIN__`…`__RB_END__`) so probe traffic never pollutes user console output:
   - I2C & SoftI2C bus scan + `WHO_AM_I` signature lookup (known chips + `"Unknown I2C device @ 0x.."` safe register probing)
   - Filesystem & import inspection (`boot.py`, `main.py`, `config.py`, `lib/`)
   - Live GPIO / ADC baseline vs. delta activity scanner
2. **Stage 2 — Wiring Photo & BYOK AI Open-World Fallback**: Upload a photo of any board/shield/breakout to produce an editable draft mapping. Every AI guess starts strictly tagged **`UNVERIFIED`**. Includes a zero-key **Demo Draft** for testing in Simulated Mode.
3. **Stage 3 — 1-Click Live Verification**: Safely pulse motors (`320ms`), sweep servos, beep buzzer, toggle NeoPixel, or watch live sensor deltas to confirm or reject each port mapping.

### 3. Rules Mode, MicroPython IDE & Simulated Pico Mode
- **Rules Mode**: Visual `IF … THEN … ELSE …` builder that syncs cleanly into standalone MicroPython `main.py` (with an explicit **Detach & Edit Manually** lock so hand edits are never overwritten).
- **Simulated Pico Mode**: Multi-scenario virtual bench (`Cytron Robo Pico WRO Kit` + `Generic RP2040`) with interactive virtual sensors and a live simulated rule execution loop so every UI flow works without hardware.

---

## Web Serial API Requirements

- **Live Hosted App:** Open **[https://robobench.web.app](https://robobench.web.app)** directly in **Google Chrome**, **Microsoft Edge**, **Opera**, or **Brave** (HTTPS is enabled by default for Web Serial access).
- **Unsupported Browsers:** RoboBench automatically detects unsupported browsers or insecure contexts and offers **Simulated Mode** so all UI, scanning, rule generation, and verification flows remain usable.

---

## Local Development & Firebase Hosting Deployment

```bash
npm install
npm run dev
```

Build, typecheck, and deploy updates to Firebase Hosting (project ID `robobench` configured in [`.firebaserc`](.firebaserc)):

```bash
npm run typecheck
npm run build
npx -y firebase-tools@latest deploy --only hosting
```

Security headers (`Permissions-Policy: serial=(self)`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`) are preconfigured in [`firebase.json`](firebase.json).

---

## Privacy & BYOK AI Security (Swiss FADP / GDPR)

- **Zero Tracking:** No analytics scripts, no third-party tracking cookies, no telemetry sent to SwissDev.
- **BYOK AI (Optional):** Built-in provider presets for **Google AI Studio (Gemini 2.5 Flash direct CORS)**, **OpenRouter**, **Local Ollama (`localhost:11434`)**, and **Custom OpenAI-compatible endpoints**.
- **Key Storage:** API keys default to `sessionStorage` (cleared automatically when closing the browser tab). Optional `localStorage` persistence is gated behind an explicit security warning. Always use a key with strict quota/budget limits.
- **Contact:** `swissdev.ch@gmail.com`

---

## Acknowledgments

This project was created and iterated with **Google Antigravity** (AI-assisted engineering).

## Future Roadmap

- Community-contributed `BoardProfile` JSON library (Maker Pi RP2040, ESP32-S3, Pico 2 W)
- Optional Firebase Cloud Functions proxy for CORS-restricted AI providers
- Optional Tauri / Electron desktop wrapper for native `mpremote`, `esptool`, and local Ollama integration
