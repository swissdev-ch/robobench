<div align="center">
  <img src="public/favicon.svg" alt="RoboBench Logo" width="76" height="76" />
  <h1>RoboBench</h1>
  <p><strong>Browser-based Hardware Test, MicroPython &amp; Arduino Workbench</strong></p>
  <p>
    <a href="https://robobench.web.app"><strong>Live Web App</strong></a> ·
    <a href="https://github.com/swissdev-ch/robobench/issues">Report a Bug</a> ·
    <a href="LICENSE">GNU AGPLv3 License</a>
  </p>
</div>

---

Flat, high-contrast engineering workbench in the browser — zero tracking, local-first USB Web Serial communication, bilingual **German (`DE`) / English (`EN`)** UI, and an open 3-stage hardware discovery workflow.

**Supported boards:** Cytron Robo Pico, Raspberry Pi Pico (RP2040), ESP32 / ESP32-S3, ESP8266, Arduino (Uno / Nano), and custom `BoardProfile` definitions.

---

## Core Architecture

### 1. Open `BoardProfile` System (`src/boards/`)
- **Built-in profiles**: `Cytron Robo Pico` (reference preset with `M1`/`M2`, `S1`–`S4`, NeoPixel, buttons, buzzer, Grove 1–7, SoftI2C, and shared-pin `GP26` warnings), `Generic MicroPython / RP2040` (auto-populated from `os.uname()`), ESP32/ESP8266, and Arduino profiles.
- **Custom Boards** (`boardStore.ts`): Create, duplicate, edit, import/export JSON, and persist custom motor, servo, I2C, and ADC pinouts locally in the browser.

### 2. Three-Stage Hardware Detection (`src/probes/`)
Passive sensors and actuators (DC motors, servos, HC-SR04 ultrasonic, analog line sensors) cannot self-identify over GPIOs. RoboBench combines three stages:
1. **Stage 1 — Isolated USB / MicroPython Auto-Scan**: Raw REPL probes (`__RB_BEGIN__`…`__RB_END__`) scan I2C/SoftI2C buses + `WHO_AM_I` registers, inspect onboard files (`boot.py`, `main.py`, `config.py`, `lib/`), and capture GPIO/ADC baseline-vs-delta activity without polluting the console.
2. **Stage 2 — Multi-Photo Wiring Draft (Optional BYOK AI)**: Upload up to **6 photos** (drag & drop, file picker, or `Ctrl+V`) from multiple angles to cross-reference wiring and generate an editable draft mapping. Every AI guess starts strictly tagged **`UNVERIFIED`**. Includes a zero-key **Demo Draft** for testing.
3. **Stage 3 — 1-Click Live Verification**: Pulse motors, sweep servos, beep the buzzer, toggle NeoPixel, or read live sensor values to confirm or reject each port mapping.

### 3. Blocks, Rules, Code & Simulated Mode
- **Visual Blocks & Rules Mode**: Build programs visually with Scratch-style blocks or `IF … THEN … ELSE …` rules that compile cleanly to MicroPython (`main.py`) or Arduino C++ (`.ino`), with an explicit manual-edit lock so hand edits are never overwritten.
- **Simulated Mode**: Virtual testbench with interactive sensors and a live execution loop so every UI flow works without physical hardware.

---

## Browser Requirements (Web Serial API)

- Open **[robobench.web.app](https://robobench.web.app)** in **Google Chrome**, **Microsoft Edge**, **Opera**, or **Brave** (HTTPS is required for Web Serial).
- Unsupported browsers or insecure contexts automatically fall back to **Simulated Mode**.

---

## Local Development

```bash
npm install
npm run dev
```

Typecheck and build for production:

```bash
npm run typecheck
npm run build
```

The production build outputs static files to `dist/` and can be hosted on any HTTPS static host. If you self-host on Firebase Hosting, [`firebase.json`](firebase.json) already includes security headers (`Permissions-Policy: serial=(self)`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, and CSP).

---

## Privacy & BYOK AI Security (Swiss FADP / GDPR)

- **Zero Tracking**: No analytics scripts, no tracking cookies, and no telemetry.
- **Optional BYOK AI**: Presets for **Google AI Studio (Gemini)**, **OpenRouter**, **Local Ollama (`localhost:11434`)**, and custom OpenAI-compatible endpoints.
- **Local Key Storage**: API keys stay in your browser (`sessionStorage` by default, cleared when closing the tab). Always use a key with strict quota/budget limits.

---

## License & Contact

- **License:** [GNU AGPLv3](LICENSE) — modified hosted or redistributed versions must also publish their source code under AGPLv3.
- **Maintainer:** SwissDev (`swissdev.ch@gmail.com`)
- **Acknowledgments:** Developed with the assistance of **Google Antigravity**.
