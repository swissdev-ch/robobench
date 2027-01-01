import type {
  BoardProfile,
  BoardSystemInfo,
  InspectedFileInfo,
  ProbedI2CDevice,
} from '../boards/types';
import { matchKnownI2CDevice } from '../probes/i2cRegistry';
import type { LiveSensorProbeConfig } from '../probes/probeScripts';
import type {
  LiveSensorReadout,
  MicroPythonTransport,
  RawPinSample,
  TransportCallbacks,
} from './types';

interface WebSerialPort {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
}

interface NavigatorWithSerial extends Navigator {
  serial?: {
    requestPort(): Promise<WebSerialPort>;
  };
}

/**
 * Lightweight Arduino Bridge Sketch (flash once via Arduino IDE).
 * Enables live motor, servo, I2C scan, ultrasonic, ADC, buzzer, and E-STOP control from RoboBench.
 */
export const ARDUINO_BRIDGE_INO_SKETCH = `/*
 * RoboBench Arduino Live Bridge (115200 baud)
 * Flash once via Arduino IDE to enable live Web Serial control in RoboBench.
 * Protocol: newline-delimited commands -> __RB_A__<JSON>
 */
#include <Wire.h>
#include <Servo.h>

Servo rbServo;
int rbServoPin = -1;

void sendResp(const String& json) {
  Serial.print("__RB_A__");
  Serial.println(json);
}

void setup() {
  Serial.begin(115200);
  Wire.begin();
  delay(200);
  sendResp("{\\"ready\\":true,\\"board\\":\\"Arduino Bridge\\"}");
}

void handleLine(String line) {
  line.trim();
  if (line == "PING") {
    sendResp("{\\"pong\\":true}");
    return;
  }
  if (line == "INFO") {
    sendResp("{\\"sysname\\":\\"arduino\\",\\"machine\\":\\"Arduino Live Bridge\\",\\"release\\":\\"1.0\\"}");
    return;
  }
  if (line == "I2C") {
    String out = "{\\"addrs\\":[";
    bool first = true;
    for (byte a = 1; a < 127; a++) {
      Wire.beginTransmission(a);
      if (Wire.endTransmission() == 0) {
        if (!first) out += ",";
        out += String(a);
        first = false;
      }
    }
    out += "]}";
    sendResp(out);
    return;
  }
  if (line.startsWith("M ")) {
    // M <pinA> <pinB> <pct -100..100>
    int pA, pB, pct;
    if (sscanf(line.c_str(), "M %d %d %d", &pA, &pB, &pct) == 3) {
      pinMode(pA, OUTPUT); pinMode(pB, OUTPUT);
      int pwm = map(abs(constrain(pct, -100, 100)), 0, 100, 0, 255);
      if (pct > 0) { analogWrite(pA, pwm); analogWrite(pB, 0); }
      else if (pct < 0) { analogWrite(pA, 0); analogWrite(pB, pwm); }
      else { analogWrite(pA, 0); analogWrite(pB, 0); }
      sendResp("{\\"ok\\":true}");
    }
    return;
  }
  if (line.startsWith("S ")) {
    // S <pin> <angle 0..180>
    int pin, deg;
    if (sscanf(line.c_str(), "S %d %d", &pin, &deg) == 2) {
      if (rbServoPin != pin) { rbServo.attach(pin); rbServoPin = pin; }
      rbServo.write(constrain(deg, 0, 180));
      sendResp("{\\"ok\\":true}");
    }
    return;
  }
  if (line.startsWith("B ")) {
    int pin, hz, ms;
    if (sscanf(line.c_str(), "B %d %d %d", &pin, &hz, &ms) == 3) {
      tone(pin, hz, ms);
      sendResp("{\\"ok\\":true}");
    }
    return;
  }
  if (line.startsWith("ADC ")) {
    int pin;
    if (sscanf(line.c_str(), "ADC %d", &pin) == 1) {
      int val = analogRead(pin) * 64;
      sendResp("{\\"adc\\":" + String(val) + "}");
    }
    return;
  }
  if (line.startsWith("ULTRA ")) {
    int trig, echo;
    if (sscanf(line.c_str(), "ULTRA %d %d", &trig, &echo) == 2) {
      pinMode(trig, OUTPUT); pinMode(echo, INPUT);
      digitalWrite(trig, LOW); delayMicroseconds(2);
      digitalWrite(trig, HIGH); delayMicroseconds(10);
      digitalWrite(trig, LOW);
      long dur = pulseIn(echo, HIGH, 25000);
      if (dur <= 0) sendResp("{\\"cm\\":null}");
      else sendResp("{\\"cm\\":" + String((dur * 0.0343) / 2.0, 1) + "}");
    }
    return;
  }
  if (line == "ESTOP") {
    for (int p : {3, 5, 6, 9, 10, 11}) { analogWrite(p, 0); }
    sendResp("{\\"estop\\":true}");
    return;
  }
}

String buf = "";
void loop() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\\n') {
      handleLine(buf);
      buf = "";
    } else if (c != '\\r') {
      buf += c;
    }
  }
}
`;

const PREFIX = '__RB_A__';

export class ArduinoBridgeTransport implements MicroPythonTransport {
  readonly mode = 'serial' as const;

  private port: WebSerialPort | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private encoder = new TextEncoder();
  private decoder = new TextDecoder();
  private reading = false;
  private lineBuffer = '';
  private pendingResolve: ((json: string) => void) | null = null;
  private opChain: Promise<unknown> = Promise.resolve();
  private callbacks: TransportCallbacks;

  constructor(callbacks: TransportCallbacks) {
    this.callbacks = callbacks;
  }

  async connect(): Promise<void> {
    const serial = (navigator as NavigatorWithSerial).serial;
    if (!serial) throw new Error('Web Serial API is not supported in this browser.');

    const port = await serial.requestPort();
    await port.open({ baudRate: 115200 });
    this.port = port;
    if (!port.readable || !port.writable) {
      await port.close();
      this.port = null;
      throw new Error('Serial streams unavailable.');
    }

    this.writer = port.writable.getWriter();
    this.reader = port.readable.getReader();
    this.reading = true;
    void this.readLoop();

    this.callbacks.onConsole({
      kind: 'sys',
      text: 'Arduino Serial connected at 115200 baud. Waiting 1.6s for Arduino auto-reset... (Works as Serial Monitor; flash RoboBench_Bridge.ino for live pin control).',
    });
    await new Promise((r) => setTimeout(r, 1600));
  }

  async disconnect(): Promise<void> {
    this.reading = false;
    try { await this.reader?.cancel(); } catch { /* ignore */ }
    try { this.reader?.releaseLock(); } catch { /* ignore */ }
    try { this.writer?.releaseLock(); } catch { /* ignore */ }
    try { await this.port?.close(); } catch { /* ignore */ }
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
        this.lineBuffer += this.decoder.decode(value, { stream: true });
        const lines = this.lineBuffer.split(/\r?\n/);
        this.lineBuffer = lines.pop() ?? '';
        for (const line of lines) {
          if (line.startsWith(PREFIX)) {
            const payload = line.slice(PREFIX.length);
            if (this.pendingResolve) {
              const res = this.pendingResolve;
              this.pendingResolve = null;
              res(payload);
            }
          } else if (line.trim()) {
            this.callbacks.onConsole({ kind: 'out', text: line });
          }
        }
      } catch (err) {
        if (this.reading) {
          this.callbacks.onConsole({
            kind: 'err',
            text: `Arduino serial error: ${err instanceof Error ? err.message : String(err)}`,
          });
          await this.disconnect();
        }
        break;
      }
    }
  }

  private sendBridgeCmd<T>(cmd: string, timeoutMs = 2500): Promise<T> {
    const run = () =>
      new Promise<T>((resolve, reject) => {
        if (!this.writer) {
          reject(new Error('Arduino serial port not connected.'));
          return;
        }
        const timer = window.setTimeout(() => {
          this.pendingResolve = null;
          reject(
            new Error(
              'No RoboBench_Bridge.ino response. Flash RoboBench_Bridge.ino (from Help) for live Arduino pin control, or use the Serial Monitor directly.'
            )
          );
        }, timeoutMs);

        this.pendingResolve = (jsonStr) => {
          window.clearTimeout(timer);
          try {
            resolve(JSON.parse(jsonStr) as T);
          } catch {
            reject(new Error(`Malformed Arduino bridge JSON: ${jsonStr}`));
          }
        };

        void this.writer.write(this.encoder.encode(`${cmd}\n`)).catch((err) => {
          window.clearTimeout(timer);
          this.pendingResolve = null;
          reject(err);
        });
      });

    const next = this.opChain.then(run, run);
    this.opChain = next.catch(() => undefined);
    return next;
  }

  async emergencyStop(): Promise<void> {
    await this.sendBridgeCmd('ESTOP');
    this.callbacks.onConsole({ kind: 'sys', text: 'Arduino Bridge E-STOP executed.' });
  }

  async softReset(): Promise<void> {
    this.callbacks.onConsole({
      kind: 'sys',
      text: 'Press physical RESET on Arduino (or reconnect serial) to restart sketch.',
    });
  }

  async sendReplCommand(line: string): Promise<void> {
    if (!this.writer) throw new Error('Arduino serial not connected.');
    this.callbacks.onConsole({ kind: 'in', text: `> ${line}` });
    await this.writer.write(this.encoder.encode(`${line}\n`));
  }

  async runSnippet(): Promise<string> {
    throw new Error(
      'Arduino runs compiled C++ (.ino), not an interpreted REPL. Download the generated .ino file from Code and flash it via Arduino IDE.'
    );
  }

  async uploadFile(): Promise<void> {
    throw new Error(
      'Arduino sketches must be compiled & flashed with Arduino IDE or arduino-cli. Use Download .ino in the Code tab.'
    );
  }

  async readFile(): Promise<string> {
    throw new Error('Arduino boards do not expose a MicroPython filesystem over serial.');
  }

  async deleteFile(): Promise<void> {
    throw new Error('Arduino boards do not expose a MicroPython filesystem over serial.');
  }

  async pingRepl(): Promise<{ ok: boolean; latencyMs: number }> {
    const t0 = performance.now();
    const res = await this.sendBridgeCmd<{ pong?: boolean }>('PING');
    return { ok: Boolean(res.pong), latencyMs: Math.round(performance.now() - t0) };
  }

  async readSystemInfo(): Promise<BoardSystemInfo> {
    const info = await this.sendBridgeCmd<{ sysname?: string; machine?: string; release?: string }>('INFO');
    return {
      sysname: info.sysname ?? 'arduino',
      nodename: 'arduino',
      release: info.release ?? '1.0',
      version: 'RoboBench Arduino Live Bridge',
      machine: info.machine ?? 'Arduino Board',
      implementation: 'Arduino C++ Bridge',
    };
  }

  async scanI2C(board: BoardProfile): Promise<ProbedI2CDevice[]> {
    const res = await this.sendBridgeCmd<{ addrs?: number[] }>('I2C', 3500);
    const bus = board.i2cBuses[0] ?? { id: 'wire', sda: 18, scl: 19, soft: false };
    return (res.addrs ?? []).map((address) => {
      const hexAddress = `0x${address.toString(16).toUpperCase().padStart(2, '0')}`;
      const matched = matchKnownI2CDevice(address, bus.sda, bus.scl);
      return {
        busId: bus.id,
        sda: bus.sda,
        scl: bus.scl,
        soft: false,
        address,
        hexAddress,
        knownName: matched.knownName,
        category: matched.category,
        verification: matched.knownName ? 'confirmed' : 'unknown',
        suggestedDriver: matched.driverSnippet,
      };
    });
  }

  async probeI2CRegisters(): Promise<Record<string, string>> {
    return {};
  }

  async inspectFilesystem(): Promise<InspectedFileInfo[]> {
    return [];
  }

  async samplePins(board: BoardProfile): Promise<RawPinSample[]> {
    const out: RawPinSample[] = [];
    for (const pin of board.adcPins.slice(0, 4)) {
      try {
        const r = await this.sendBridgeCmd<{ adc: number }>(`ADC ${pin}`, 1200);
        out.push({ pin, mode: 'ADC', value: r.adc });
      } catch {
        break;
      }
    }
    return out;
  }

  async readLiveSensors(cfg: LiveSensorProbeConfig): Promise<LiveSensorReadout> {
    const out: LiveSensorReadout = { buttons: {} };
    if (cfg.ultrasonic) {
      const trig = cfg.ultrasonic.trig ?? 7;
      const echo = cfg.ultrasonic.echo ?? 4;
      const r = await this.sendBridgeCmd<{ cm: number | null }>(`ULTRA ${trig} ${echo}`, 1500);
      out.ultrasonicCm = r.cm;
    }
    if (cfg.reflectance) {
      const adcPin = cfg.reflectance.adcPin ?? 14;
      const r = await this.sendBridgeCmd<{ adc: number }>(`ADC ${adcPin}`, 1500);
      out.reflectanceAdc = r.adc;
    }
    return out;
  }

  async setMotor(_id: string, pinA: number, pinB: number, speedPct: number): Promise<void> {
    await this.sendBridgeCmd(`M ${pinA} ${pinB} ${Math.round(speedPct)}`);
  }

  async pulseMotorVerify(_id: string, pinA: number, pinB: number): Promise<void> {
    await this.sendBridgeCmd(`M ${pinA} ${pinB} 50`);
    await new Promise((r) => setTimeout(r, 320));
    await this.sendBridgeCmd(`M ${pinA} ${pinB} 0`);
  }

  async setServo(_id: string, pin: number, angle: number): Promise<void> {
    await this.sendBridgeCmd(`S ${pin} ${Math.round(angle)}`);
  }

  async sweepServoVerify(_id: string, pin: number): Promise<void> {
    for (const deg of [75, 115, 90]) {
      await this.sendBridgeCmd(`S ${pin} ${deg}`);
      await new Promise((r) => setTimeout(r, 240));
    }
  }

  async beepBuzzer(pin: number, freq = 1760, ms = 140): Promise<void> {
    await this.sendBridgeCmd(`B ${pin} ${freq} ${ms}`);
  }

  async setNeoPixel(): Promise<void> {
    this.callbacks.onConsole({
      kind: 'sys',
      text: 'NeoPixel live control requires FastLED/Adafruit_NeoPixel in Arduino sketch.',
    });
  }
}
