import type {
  BoardProfile,
  BoardSystemInfo,
  InspectedFileInfo,
  ProbedI2CDevice,
} from '../boards/types';
import { matchKnownI2CDevice } from '../probes/i2cRegistry';
import {
  buildBuzzerBeepScript,
  buildDeleteFileProbe,
  buildFilesystemProbe,
  buildI2CScanProbe,
  buildLiveSensorReadProbe,
  buildMotorPulseVerifyScript,
  buildMotorSafeZeroScript,
  buildMotorSetScript,
  buildNeoPixelSetScript,
  buildPinSampleProbe,
  buildReadFileProbe,
  buildReplPingProbe,
  buildServoSetScript,
  buildServoSweepVerifyScript,
  buildSingleI2CRegProbe,
  buildSystemInfoProbe,
  parsePythonHints,
  PROBE_END_MARKER,
  PROBE_START_MARKER,
  type LiveSensorProbeConfig,
} from '../probes/probeScripts';
import type { LiveSensorReadout, MicroPythonTransport, RawPinSample, TransportCallbacks } from './types';

interface WebSerialPort {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  setSignals?(signals: { dataTerminalReady?: boolean; requestToSend?: boolean }): Promise<void>;
  getInfo?(): { usbVendorId?: number; usbProductId?: number };
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
}

interface NavigatorWithSerial extends Navigator {
  serial?: {
    requestPort(options?: { filters?: Array<{ usbVendorId?: number }> }): Promise<WebSerialPort>;
    getPorts?(): Promise<WebSerialPort[]>;
  };
}

export type SerialErrorCode =
  | 'cancelled'
  | 'port_busy'
  | 'unsupported'
  | 'repl_timeout'
  | 'unknown';

export interface ClassifiedSerialError {
  code: SerialErrorCode;
  rawMessage: string;
}

export function classifySerialError(err: unknown): ClassifiedSerialError {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();

  if (name === 'NotFoundError' || lower.includes('no port selected') || lower.includes('user cancelled')) {
    return { code: 'cancelled', rawMessage: msg };
  }
  if (
    name === 'NetworkError' ||
    name === 'InvalidStateError' ||
    lower.includes('failed to open') ||
    lower.includes('access denied') ||
    lower.includes('already open') ||
    lower.includes('in use')
  ) {
    return { code: 'port_busy', rawMessage: msg };
  }
  if (lower.includes('timeout')) {
    return { code: 'repl_timeout', rawMessage: msg };
  }
  if (lower.includes('not supported') || name === 'SecurityError') {
    return { code: 'unsupported', rawMessage: msg };
  }
  return { code: 'unknown', rawMessage: msg };
}

const CTRL_A = '\x01';
const CTRL_B = '\x02';
const CTRL_C = '\x03';
const CTRL_D = '\x04';

export class WebSerialTransport implements MicroPythonTransport {
  readonly mode = 'serial' as const;

  private port: WebSerialPort | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private encoder = new TextEncoder();
  private decoder = new TextDecoder();
  private reading = false;
  private rawModeActive = false;
  private rawBuffer = '';
  private lineBuffer = '';
  private opChain: Promise<unknown> = Promise.resolve();
  private callbacks: TransportCallbacks;

  constructor(callbacks: TransportCallbacks) {
    this.callbacks = callbacks;
  }

  async connect(board: BoardProfile): Promise<void> {
    const serial = (navigator as NavigatorWithSerial).serial;
    if (!serial) {
      throw new Error('Web Serial API is not supported in this browser.');
    }

    const port = await serial.requestPort();

    // If this port (or a stale handle from a previous attempt/reload) is already open, close it cleanly first
    if (port.readable || port.writable) {
      try {
        await port.close();
        await new Promise((r) => setTimeout(r, 140));
      } catch {
        // Ignore stale close errors
      }
    }

    try {
      await port.open({ baudRate: 115200 });
    } catch (firstErr) {
      // Defensive retry: close any other stale granted ports in this browser tab and retry once
      if (typeof serial.getPorts === 'function') {
        try {
          const granted = await serial.getPorts();
          for (const p of granted) {
            if (p.readable || p.writable) {
              await p.close().catch(() => undefined);
            }
          }
          await new Promise((r) => setTimeout(r, 200));
          await port.open({ baudRate: 115200 });
        } catch {
          throw firstErr;
        }
      } else {
        throw firstErr;
      }
    }

    // Critical for Raspberry Pi Pico (RP2040) & ESP32-S3 Native USB CDC:
    // TinyUSB CDC ignores host TX/RX until DTR is asserted.
    // On classic ESP32/ESP8266 USB-UART auto-reset circuits (CP2102/CH340), keep DTR/RTS low.
    const isNativeUsbCdc =
      board.mcuFamily === 'rp2040' ||
      board.id === 'esp32-s3-devkit' ||
      board.mcu.toLowerCase().includes('native usb');
    const assertDtr =
      isNativeUsbCdc || (board.mcuFamily !== 'esp32' && board.mcuFamily !== 'esp8266');

    if (typeof port.setSignals === 'function') {
      try {
        await port.setSignals({ dataTerminalReady: assertDtr, requestToSend: false });
      } catch {
        // Some USB-UART bridges ignore setSignals
      }
    }

    this.port = port;

    if (!port.readable || !port.writable) {
      await port.close();
      this.port = null;
      throw new Error('Serial port streams unavailable.');
    }

    this.writer = port.writable.getWriter();
    this.reader = port.readable.getReader();
    this.reading = true;
    void this.readLoop();

    const info = typeof port.getInfo === 'function' ? port.getInfo() : {};
    const vidStr = info.usbVendorId ? `VID:0x${info.usbVendorId.toString(16).toUpperCase()}` : 'USB Serial';

    this.callbacks.onConsole({
      kind: 'sys',
      text: `Web Serial open (${vidStr}, 115200 baud, DTR=${assertDtr ? 'HIGH' : 'LOW'}). Waking MicroPython REPL...`,
    });

    // Give RP2040 USB CDC a brief settle moment, then send non-fatal wake/interrupt
    await new Promise((r) => setTimeout(r, 140));
    try {
      await this.writeRaw(`${CTRL_C}${CTRL_C}\r\n`);
      await new Promise((r) => setTimeout(r, 120));
      await this.emergencyStop(board);
    } catch (err) {
      // Keep the serial link open even if main.py did not answer immediately so the user can inspect or press Force Interrupt
      this.callbacks.onConsole({
        kind: 'err',
        text: `Port opened, but MicroPython REPL did not respond immediately (${err instanceof Error ? err.message : String(err)}). Check Troubleshooting or try E-STOP / Soft-Reset.`,
      });
    }
  }

  async disconnect(): Promise<void> {
    this.reading = false;
    try {
      await this.reader?.cancel();
    } catch {
      // Ignore cancel errors
    }
    try {
      this.reader?.releaseLock();
    } catch {
      // Ignore
    }
    try {
      this.writer?.releaseLock();
    } catch {
      // Ignore
    }
    try {
      await this.port?.close();
    } catch {
      // Ignore
    }
    this.reader = null;
    this.writer = null;
    this.port = null;
    this.callbacks.onDisconnect();
  }

  private async readLoop(): Promise<void> {
    while (this.reading && this.reader) {
      try {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (!value) continue;
        const chunk = this.decoder.decode(value, { stream: true });

        if (this.rawModeActive) {
          this.rawBuffer += chunk;
        } else {
          this.lineBuffer += chunk;
          const lines = this.lineBuffer.split(/\r?\n/);
          this.lineBuffer = lines.pop() ?? '';
          for (const line of lines) {
            if (line.includes(PROBE_START_MARKER) || line.includes(PROBE_END_MARKER)) {
              continue;
            }
            if (line.trim().length > 0) {
              this.callbacks.onConsole({ kind: 'out', text: line });
            }
          }
        }
      } catch (err) {
        if (this.reading) {
          this.callbacks.onConsole({
            kind: 'err',
            text: `Serial disconnected: ${err instanceof Error ? err.message : String(err)}`,
          });
          await this.disconnect();
        }
        break;
      }
    }
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.opChain.then(fn, fn);
    this.opChain = next.catch(() => undefined);
    return next;
  }

  private async writeRaw(data: string): Promise<void> {
    if (!this.writer) throw new Error('Serial port is not connected.');
    await this.writer.write(this.encoder.encode(data));
  }

  private async waitForBuffer(predicate: (buf: string) => boolean, timeoutMs: number): Promise<string> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (predicate(this.rawBuffer)) return this.rawBuffer;
      await new Promise((r) => setTimeout(r, 18));
    }
    throw new Error(`MicroPython Raw REPL timeout after ${timeoutMs}ms.`);
  }

  private execRawRepl(code: string, timeoutMs = 5500): Promise<{ stdout: string; stderr: string }> {
    return this.enqueue(async () => {
      if (!this.writer) throw new Error('Not connected to a serial device.');
      this.rawModeActive = true;
      this.rawBuffer = '';

      try {
        // Send triple Ctrl-C to reliably break out of tight MicroPython loops
        await this.writeRaw(`${CTRL_C}${CTRL_C}${CTRL_C}`);
        await new Promise((r) => setTimeout(r, 90));
        this.rawBuffer = '';
        await this.writeRaw(CTRL_A);
        await this.waitForBuffer((b) => b.includes('raw REPL') || b.endsWith('>'), 2000).catch(() => '');

        // Transmit script in small chunks to prevent UART RX FIFO overrun on RP2040
        this.rawBuffer = '';
        const chunkSize = 160;
        for (let i = 0; i < code.length; i += chunkSize) {
          await this.writeRaw(code.slice(i, i + chunkSize));
          await new Promise((r) => setTimeout(r, 12));
        }
        await this.writeRaw(CTRL_D);

        // MicroPython Raw REPL response format: OK<stdout>\x04<stderr>\x04>
        const raw = await this.waitForBuffer((b) => {
          const firstEot = b.indexOf(CTRL_D);
          if (firstEot === -1) return false;
          const secondEot = b.indexOf(CTRL_D, firstEot + 1);
          return secondEot !== -1;
        }, timeoutMs);

        const okIdx = raw.indexOf('OK');
        const payload = okIdx >= 0 ? raw.slice(okIdx + 2) : raw;
        const parts = payload.split(CTRL_D);
        const stdout = parts[0] ?? '';
        const stderr = parts[1] ?? '';

        return { stdout, stderr };
      } finally {
        try {
          await this.writeRaw(CTRL_B);
          await new Promise((r) => setTimeout(r, 45));
        } catch {
          // Ignore exit errors
        }
        this.rawBuffer = '';
        this.rawModeActive = false;
      }
    });
  }

  private async execJsonProbe<T>(script: string, timeoutMs = 6000): Promise<T> {
    const { stdout, stderr } = await this.execRawRepl(script, timeoutMs);
    if (stderr.trim()) {
      throw new Error(stderr.trim());
    }
    const startIdx = stdout.indexOf(PROBE_START_MARKER);
    const endIdx = stdout.indexOf(PROBE_END_MARKER);
    if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
      throw new Error('Malformed probe frame from MicroPython REPL.');
    }
    const jsonText = stdout.slice(startIdx + PROBE_START_MARKER.length, endIdx);
    return JSON.parse(jsonText) as T;
  }

  async emergencyStop(board: BoardProfile): Promise<void> {
    const script = buildMotorSafeZeroScript(board);
    await this.execRawRepl(script, 3000);
    this.callbacks.onConsole({
      kind: 'sys',
      text: 'E-STOP executed: active loop interrupted and PWM outputs zeroed.',
    });
  }

  async softReset(): Promise<void> {
    await this.enqueue(async () => {
      await this.writeRaw(`${CTRL_C}${CTRL_B}\r\n${CTRL_D}`);
    });
    this.callbacks.onConsole({
      kind: 'sys',
      text: 'Soft Reset (Ctrl-D) sent. Board restarting main.py...',
    });
  }

  async sendReplCommand(line: string): Promise<void> {
    this.callbacks.onConsole({ kind: 'in', text: `>>> ${line}` });
    await this.enqueue(async () => {
      await this.writeRaw(`${line}\r\n`);
    });
  }

  async runSnippet(code: string): Promise<string> {
    const { stdout, stderr } = await this.execRawRepl(code, 9000);
    if (stdout.trim()) {
      this.callbacks.onConsole({ kind: 'out', text: stdout.trimEnd() });
    }
    if (stderr.trim()) {
      this.callbacks.onConsole({ kind: 'err', text: stderr.trimEnd() });
      throw new Error(stderr.trim());
    }
    return stdout;
  }

  async uploadFile(path: string, content: string): Promise<void> {
    const bytes = new TextEncoder().encode(content);
    let binary = '';
    for (const b of bytes) binary += String.fromCharCode(b);
    const b64 = btoa(binary);
    const chunks: string[] = [];
    for (let i = 0; i < b64.length; i += 220) {
      chunks.push(b64.slice(i, i + 220));
    }

    const lines = [
      'import binascii',
      `with open(${JSON.stringify(path)}, "wb") as _f:`,
      ...chunks.map((c) => `    _f.write(binascii.a2b_base64(${JSON.stringify(c)}))`),
    ];
    const { stderr } = await this.execRawRepl(lines.join('\n'), 10000);
    if (stderr.trim()) {
      throw new Error(stderr.trim());
    }
    this.callbacks.onConsole({
      kind: 'sys',
      text: `Uploaded ${path} (${bytes.length} bytes) via Raw REPL.`,
    });
  }

  async readFile(path: string): Promise<string> {
    const res = await this.execJsonProbe<{ b64?: string }>(buildReadFileProbe(path), 12000);
    const cleanB64 = (res.b64 ?? '').replace(/\s+/g, '');
    if (!cleanB64) return '';
    const binary = atob(cleanB64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  async deleteFile(path: string): Promise<void> {
    await this.execJsonProbe<{ deleted: boolean }>(buildDeleteFileProbe(path), 4500);
    this.callbacks.onConsole({
      kind: 'sys',
      text: `Deleted ${path} from board flash.`,
    });
  }

  async readSystemInfo(): Promise<BoardSystemInfo> {
    return this.execJsonProbe<BoardSystemInfo>(buildSystemInfoProbe(), 4500);
  }

  async pingRepl(): Promise<{ ok: boolean; latencyMs: number }> {
    const t0 = performance.now();
    const res = await this.execJsonProbe<{ pong?: boolean }>(buildReplPingProbe(), 4000);
    return { ok: Boolean(res.pong), latencyMs: Math.round(performance.now() - t0) };
  }

  async readLiveSensors(cfg: LiveSensorProbeConfig): Promise<LiveSensorReadout> {
    return this.execJsonProbe<LiveSensorReadout>(buildLiveSensorReadProbe(cfg), 4500);
  }

  async scanI2C(board: BoardProfile): Promise<ProbedI2CDevice[]> {
    const res = await this.execJsonProbe<{
      devices: Array<{
        busId: string;
        sda: number;
        scl: number;
        soft: boolean;
        address: number;
        whoAmI?: Record<string, string>;
      }>;
      skipped?: Array<{ busId: string; reason: string; count?: number }>;
    }>(buildI2CScanProbe(board), 8500);

    if (res.skipped && res.skipped.length > 0) {
      this.callbacks.onConsole({
        kind: 'sys',
        text: `I2C scan skipped idle/unconnected buses: ${res.skipped.map((s) => `${s.busId} (${s.reason})`).join(', ')}`,
      });
    }

    // Defensive frontend guard: never allow >12 devices from a single bus (stuck-low SDA fault)
    const countByBus = new Map<string, number>();
    for (const d of res.devices) {
      countByBus.set(d.busId, (countByBus.get(d.busId) ?? 0) + 1);
    }

    const validDevices = res.devices.filter((d) => (countByBus.get(d.busId) ?? 0) <= 12);

    return validDevices.map((d) => {
      const hexAddress = `0x${d.address.toString(16).toUpperCase().padStart(2, '0')}`;
      const matched = matchKnownI2CDevice(d.address, d.sda, d.scl, d.whoAmI);
      return {
        busId: d.busId,
        sda: d.sda,
        scl: d.scl,
        soft: d.soft,
        address: d.address,
        hexAddress,
        knownName: matched.knownName,
        category: matched.category,
        whoAmI: d.whoAmI,
        verification:
          matched.knownName && matched.whoAmIMatched !== false
            ? 'confirmed'
            : matched.knownName
              ? 'unverified'
              : 'unknown',
        suggestedDriver: matched.driverSnippet,
      };
    });
  }

  async probeI2CRegisters(sda: number, scl: number, address: number): Promise<Record<string, string>> {
    const res = await this.execJsonProbe<{ regs: Record<string, string> }>(
      buildSingleI2CRegProbe(sda, scl, address),
      4500
    );
    return res.regs;
  }

  async inspectFilesystem(): Promise<InspectedFileInfo[]> {
    const res = await this.execJsonProbe<{
      files: Array<{ path: string; size: number; snippet: string }>;
    }>(buildFilesystemProbe(), 5500);

    return res.files.map((f) => {
      const { imports, pinHints } = parsePythonHints(f.snippet);
      return {
        path: f.path,
        size: f.size,
        imports,
        pinHints,
        snippet: f.snippet,
      };
    });
  }

  async samplePins(board: BoardProfile): Promise<RawPinSample[]> {
    const res = await this.execJsonProbe<{ samples: RawPinSample[] }>(
      buildPinSampleProbe(board),
      4500
    );
    return res.samples;
  }

  async setMotor(_motorId: string, pinA: number, pinB: number, speedPct: number, freq = 1000): Promise<void> {
    const { stderr } = await this.execRawRepl(buildMotorSetScript(pinA, pinB, speedPct, freq), 3500);
    if (stderr.trim()) throw new Error(stderr.trim());
  }

  async pulseMotorVerify(_motorId: string, pinA: number, pinB: number, freq = 1000): Promise<void> {
    const { stderr } = await this.execRawRepl(buildMotorPulseVerifyScript(pinA, pinB, freq), 4000);
    if (stderr.trim()) throw new Error(stderr.trim());
  }

  async setServo(_servoId: string, pin: number, angle: number): Promise<void> {
    const { stderr } = await this.execRawRepl(buildServoSetScript(pin, angle), 3500);
    if (stderr.trim()) throw new Error(stderr.trim());
  }

  async sweepServoVerify(_servoId: string, pin: number): Promise<void> {
    const { stderr } = await this.execRawRepl(buildServoSweepVerifyScript(pin), 4000);
    if (stderr.trim()) throw new Error(stderr.trim());
  }

  async beepBuzzer(pin: number, freq = 1760, ms = 140): Promise<void> {
    const { stderr } = await this.execRawRepl(buildBuzzerBeepScript(pin, freq, ms), 3500);
    if (stderr.trim()) throw new Error(stderr.trim());
  }

  async setNeoPixel(pin: number, count: number, rgb: [number, number, number]): Promise<void> {
    const { stderr } = await this.execRawRepl(buildNeoPixelSetScript(pin, count, rgb[0], rgb[1], rgb[2]), 3500);
    if (stderr.trim()) throw new Error(stderr.trim());
  }
}
