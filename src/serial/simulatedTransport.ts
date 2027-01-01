import type {
  BoardProfile,
  BoardSystemInfo,
  InspectedFileInfo,
  ProbedI2CDevice,
} from '../boards/types';
import { matchKnownI2CDevice } from '../probes/i2cRegistry';
import { parsePythonHints, type LiveSensorProbeConfig } from '../probes/probeScripts';
import type {
  LiveSensorReadout,
  LiveTelemetry,
  MicroPythonTransport,
  RawPinSample,
  SimScenarioId,
  TransportCallbacks,
} from './types';

function classifyColor(rgb: [number, number, number]): 'blue' | 'red' | 'green' | 'neutral' {
  const [r, g, b] = rgb;
  if (b > 95 && b > r * 1.25 && b > g * 1.2) return 'blue';
  if (r > 95 && r > g * 1.25 && r > b * 1.25) return 'red';
  if (g > 95 && g > r * 1.2 && g > b * 1.2) return 'green';
  return 'neutral';
}

const VIRTUAL_FILES_ROBO_PICO: Array<{ path: string; snippet: string }> = [
  {
    path: 'config.py',
    snippet: `MOTOR1_PIN_A = 8
MOTOR1_PIN_B = 9
MOTOR2_PIN_A = 10
MOTOR2_PIN_B = 11
SERVO_PIN = 15
ULTRASONIC_TRIG_PIN = 3
ULTRASONIC_ECHO_PIN = 2
COLOR_SDA_PIN = 6
COLOR_SCL_PIN = 26
REFLECT_ADC_PIN = 27
NEOPIXEL_PIN = 18`,
  },
  {
    path: 'sensors.py',
    snippet: `from machine import Pin, ADC, SoftI2C, time_pulse_us
import config
# Ultrasonic HC-SR04 (GP2/GP3), VEML6040 Color (SoftI2C GP6/GP26 @ 0x10), Reflectance ADC (GP27)`,
  },
  {
    path: 'motors.py',
    snippet: `from machine import Pin, PWM
import config
# Dual N20 DC motor driver (GP8/9, GP10/11) + Geekservo (GP15)`,
  },
  {
    path: 'main.py',
    snippet: `import time
import config
from sensors import UltrasonicSensor, ColorSensorVEML6040, ReflectanceSensor
from motors import Motor, Servo
print("RoboBench Sensor Test Loop ready")`,
  },
];

const VIRTUAL_FILES_GENERIC: Array<{ path: string; snippet: string }> = [
  {
    path: 'boot.py',
    snippet: `import machine
# Generic RP2040 boot script`,
  },
  {
    path: 'main.py',
    snippet: `from machine import Pin, ADC, SoftI2C
i2c = SoftI2C(sda=Pin(4), scl=Pin(5), freq=100000)
pot = ADC(Pin(28))
print("Generic RP2040 monitor active")`,
  },
];

export class SimulatedPicoTransport implements MicroPythonTransport {
  readonly mode = 'simulated' as const;

  private scenario: SimScenarioId = 'robo-pico-wro';
  private callbacks: TransportCallbacks;
  private virtualFiles = new Map<string, string>();
  private telemetry: LiveTelemetry = {
    ultrasonicCm: 34.0,
    colorRgb: [48, 72, 196],
    colorLabel: 'blue',
    reflectanceAdc: 14200,
    reflectanceIsBlack: false,
    buttons: { BTN1: false, BTN2: false },
    motors: { M1: 0, M2: 0 },
    servos: { S1: 90, S2: 90, S3: 90, S4: 90 },
    neopixel: [0, 48, 96],
    buzzerActive: false,
    buzzerFreq: 0,
  };

  constructor(callbacks: TransportCallbacks, scenario: SimScenarioId = 'robo-pico-wro') {
    this.callbacks = callbacks;
    this.setScenario(scenario);
  }

  getScenario(): SimScenarioId {
    return this.scenario;
  }

  setScenario(next: SimScenarioId): void {
    this.scenario = next;
    this.virtualFiles.clear();
    const seed = next === 'robo-pico-wro' ? VIRTUAL_FILES_ROBO_PICO : VIRTUAL_FILES_GENERIC;
    for (const f of seed) {
      this.virtualFiles.set(f.path, f.snippet);
    }
    this.emitTelemetry();
  }

  getTelemetry(): LiveTelemetry {
    return {
      ...this.telemetry,
      colorRgb: [...this.telemetry.colorRgb],
      neopixel: [...this.telemetry.neopixel],
      buttons: { ...this.telemetry.buttons },
      motors: { ...this.telemetry.motors },
      servos: { ...this.telemetry.servos },
    };
  }

  updateVirtualSensor(patch: {
    ultrasonicCm?: number;
    colorRgb?: [number, number, number];
    reflectanceAdc?: number;
    buttonId?: string;
    buttonPressed?: boolean;
  }): void {
    if (patch.ultrasonicCm !== undefined) {
      this.telemetry.ultrasonicCm = patch.ultrasonicCm;
    }
    if (patch.colorRgb !== undefined) {
      this.telemetry.colorRgb = patch.colorRgb;
      this.telemetry.colorLabel = classifyColor(patch.colorRgb);
    }
    if (patch.reflectanceAdc !== undefined) {
      this.telemetry.reflectanceAdc = patch.reflectanceAdc;
      this.telemetry.reflectanceIsBlack = patch.reflectanceAdc >= 32768;
    }
    if (patch.buttonId !== undefined && patch.buttonPressed !== undefined) {
      this.telemetry.buttons[patch.buttonId] = patch.buttonPressed;
    }
    this.emitTelemetry();
  }

  private emitTelemetry(): void {
    this.callbacks.onTelemetry?.(this.getTelemetry());
  }

  async connect(): Promise<void> {
    await new Promise((r) => setTimeout(r, 140));
    this.callbacks.onConsole({
      kind: 'sys',
      text: `Simulated MicroPython REPL ready [${this.scenario}]. Isolated probe channel active.`,
    });
    this.emitTelemetry();
  }

  async disconnect(): Promise<void> {
    this.callbacks.onConsole({
      kind: 'sys',
      text: 'Simulated Pico session closed.',
    });
    this.callbacks.onDisconnect();
  }

  async emergencyStop(): Promise<void> {
    for (const k of Object.keys(this.telemetry.motors)) {
      this.telemetry.motors[k] = 0;
    }
    this.telemetry.buzzerActive = false;
    this.telemetry.buzzerFreq = 0;
    this.emitTelemetry();
    this.callbacks.onConsole({
      kind: 'sys',
      text: '[SIM] E-STOP: All motor PWMs and buzzer outputs zeroed.',
    });
  }

  async softReset(): Promise<void> {
    this.callbacks.onConsole({
      kind: 'sys',
      text: '[SIM] MP: soft reboot -> executing main.py (simulated)',
    });
    this.callbacks.onConsole({
      kind: 'out',
      text: `Telemetry: dist=${this.telemetry.ultrasonicCm.toFixed(1)}cm color=${this.telemetry.colorLabel} adc=${this.telemetry.reflectanceAdc}`,
    });
  }

  async sendReplCommand(line: string): Promise<void> {
    this.callbacks.onConsole({ kind: 'in', text: `>>> ${line}` });
    await new Promise((r) => setTimeout(r, 60));
    const trimmed = line.trim();
    if (trimmed === 'os.uname()' || trimmed === 'import os; os.uname()') {
      const info = await this.readSystemInfo();
      this.callbacks.onConsole({
        kind: 'out',
        text: `(sysname='${info.sysname}', nodename='${info.nodename}', release='${info.release}', version='${info.version}', machine='${info.machine}')`,
      });
      return;
    }
    if (trimmed.startsWith('print(') && trimmed.endsWith(')')) {
      this.callbacks.onConsole({
        kind: 'out',
        text: trimmed.slice(6, -1).replace(/^['"]|['"]$/g, ''),
      });
      return;
    }
    this.callbacks.onConsole({
      kind: 'out',
      text: `[SIM] Evaluated: ${trimmed}`,
    });
  }

  async runSnippet(code: string): Promise<string> {
    await new Promise((r) => setTimeout(r, 120));
    const firstLine = code.split('\n').find((l) => l.trim() && !l.trim().startsWith('#')) ?? 'pass';
    const msg = `[SIM] Executed ${code.split('\n').length} lines (entry: ${firstLine.trim().slice(0, 60)})`;
    this.callbacks.onConsole({ kind: 'out', text: msg });
    return msg;
  }

  async uploadFile(path: string, content: string): Promise<void> {
    await new Promise((r) => setTimeout(r, 140));
    this.virtualFiles.set(path, content);
    this.callbacks.onConsole({
      kind: 'sys',
      text: `[SIM] Wrote ${path} (${new TextEncoder().encode(content).length} bytes) to virtual flash.`,
    });
  }

  async readFile(path: string): Promise<string> {
    await new Promise((r) => setTimeout(r, 80));
    const content = this.virtualFiles.get(path);
    if (content === undefined) throw new Error(`File not found: ${path}`);
    return content;
  }

  async deleteFile(path: string): Promise<void> {
    await new Promise((r) => setTimeout(r, 80));
    this.virtualFiles.delete(path);
    this.callbacks.onConsole({
      kind: 'sys',
      text: `[SIM] Deleted ${path} from virtual flash.`,
    });
  }

  async readSystemInfo(): Promise<BoardSystemInfo> {
    await new Promise((r) => setTimeout(r, 90));
    if (this.scenario === 'robo-pico-wro') {
      return {
        sysname: 'rp2',
        nodename: 'rp2',
        release: '1.24.1',
        version: 'v1.24.1 on 2025-11-29 (GNU 13.2.0 MinSizeRel)',
        machine: 'Raspberry Pi Pico with RP2040',
        implementation: 'micropython 1.24.1',
      };
    }
    return {
      sysname: 'rp2',
      nodename: 'rp2',
      release: '1.25.0',
      version: 'v1.25.0-preview on 2026-04-12',
      machine: 'Generic RP2040 Carrier Board',
      implementation: 'micropython 1.25.0',
    };
  }

  async pingRepl(): Promise<{ ok: boolean; latencyMs: number }> {
    await new Promise((r) => setTimeout(r, 45));
    return { ok: true, latencyMs: 45 };
  }

  async readLiveSensors(cfg: LiveSensorProbeConfig): Promise<LiveSensorReadout> {
    await new Promise((r) => setTimeout(r, 40));
    return {
      ultrasonicCm: cfg.ultrasonic ? this.telemetry.ultrasonicCm : undefined,
      colorRaw: cfg.veml6040
        ? [
            this.telemetry.colorRgb[0] * 12,
            this.telemetry.colorRgb[1] * 12,
            this.telemetry.colorRgb[2] * 12,
          ]
        : undefined,
      reflectanceAdc: cfg.reflectance ? this.telemetry.reflectanceAdc : undefined,
      buttons: { ...this.telemetry.buttons },
    };
  }

  async scanI2C(): Promise<ProbedI2CDevice[]> {
    await new Promise((r) => setTimeout(r, 220));
    const rawDevices: Array<{
      busId: string;
      sda: number;
      scl: number;
      soft: boolean;
      address: number;
      whoAmI: Record<string, string>;
    }> =
      this.scenario === 'robo-pico-wro'
        ? [
            {
              busId: 'softi2c-g5',
              sda: 6,
              scl: 26,
              soft: true,
              address: 0x10,
              whoAmI: { '0x00': '0x00', '0x08': '0x30', '0x0A': '0xC4' },
            },
            {
              busId: 'i2c0-g3',
              sda: 4,
              scl: 5,
              soft: false,
              address: 0x42,
              whoAmI: { '0x00': '0xA7', '0x0F': '0x42' },
            },
          ]
        : [
            {
              busId: 'i2c0',
              sda: 4,
              scl: 5,
              soft: false,
              address: 0x68,
              whoAmI: { '0x75': '0x68' },
            },
            {
              busId: 'softi2c',
              sda: 6,
              scl: 7,
              soft: true,
              address: 0x55,
              whoAmI: { '0x00': '0x19', '0x0F': '0x55' },
            },
          ];

    return rawDevices.map((d) => {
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
        verification: matched.knownName ? 'confirmed' : 'unknown',
        suggestedDriver: matched.driverSnippet,
      };
    });
  }

  async probeI2CRegisters(_sda: number, _scl: number, address: number): Promise<Record<string, string>> {
    await new Promise((r) => setTimeout(r, 150));
    if (address === 0x42) {
      return { '0x00': '0xA7', '0x01': '0x03', '0x0F': '0x42', '0x10': '0xFF' };
    }
    if (address === 0x55) {
      return { '0x00': '0x19', '0x02': '0x80', '0x0F': '0x55' };
    }
    return { '0x00': '0x00', '0x0F': `0x${address.toString(16).toUpperCase().padStart(2, '0')}` };
  }

  async inspectFilesystem(): Promise<InspectedFileInfo[]> {
    await new Promise((r) => setTimeout(r, 130));
    const list: InspectedFileInfo[] = [];
    for (const [path, snippet] of this.virtualFiles.entries()) {
      const { imports, pinHints } = parsePythonHints(snippet);
      list.push({
        path,
        size: new TextEncoder().encode(snippet).length,
        imports,
        pinHints,
        snippet,
      });
    }
    return list;
  }

  async samplePins(board: BoardProfile): Promise<RawPinSample[]> {
    await new Promise((r) => setTimeout(r, 90));
    const samples: RawPinSample[] = [];
    for (const pin of board.adcPins) {
      let value = 8400;
      if (pin === 27) value = this.telemetry.reflectanceAdc;
      else if (pin === 26) value = Math.round((this.telemetry.colorRgb[2] / 255) * 48000);
      else if (pin === 28) value = Math.round((this.telemetry.ultrasonicCm / 120) * 60000);
      samples.push({ pin, mode: 'ADC', value });
    }
    const digitalCandidates = board.digitalPins.filter((p) => !board.adcPins.includes(p)).slice(0, 12);
    for (const pin of digitalCandidates) {
      let value = 0;
      if (pin === 20) value = this.telemetry.buttons.BTN1 ? 0 : 1;
      else if (pin === 21) value = this.telemetry.buttons.BTN2 ? 0 : 1;
      else if (pin === 2) value = this.telemetry.ultrasonicCm < 20 ? 1 : 0;
      samples.push({ pin, mode: 'GPIO', value });
    }
    return samples;
  }

  async setMotor(motorId: string, _pinA: number, _pinB: number, speedPct: number): Promise<void> {
    this.telemetry.motors[motorId] = Math.max(-100, Math.min(100, Math.round(speedPct)));
    this.emitTelemetry();
  }

  async pulseMotorVerify(motorId: string): Promise<void> {
    this.telemetry.motors[motorId] = 45;
    this.emitTelemetry();
    this.callbacks.onConsole({ kind: 'sys', text: `[SIM] Stage 3 pulse verify on ${motorId} (+45%, 320ms)` });
    await new Promise((r) => setTimeout(r, 340));
    this.telemetry.motors[motorId] = 0;
    this.emitTelemetry();
  }

  async setServo(servoId: string, _pin: number, angle: number): Promise<void> {
    this.telemetry.servos[servoId] = Math.max(0, Math.min(180, Math.round(angle)));
    this.emitTelemetry();
  }

  async sweepServoVerify(servoId: string): Promise<void> {
    this.callbacks.onConsole({ kind: 'sys', text: `[SIM] Stage 3 sweep verify on ${servoId} (75° -> 115° -> 90°)` });
    for (const a of [75, 115, 90]) {
      this.telemetry.servos[servoId] = a;
      this.emitTelemetry();
      await new Promise((r) => setTimeout(r, 240));
    }
  }

  async beepBuzzer(_pin: number, freq = 1760, ms = 160): Promise<void> {
    this.telemetry.buzzerActive = true;
    this.telemetry.buzzerFreq = freq;
    this.emitTelemetry();
    this.callbacks.onConsole({ kind: 'sys', text: `[SIM] Buzzer beep ${freq} Hz (${ms} ms)` });
    await new Promise((r) => setTimeout(r, ms));
    this.telemetry.buzzerActive = false;
    this.emitTelemetry();
  }

  async setNeoPixel(_pin: number, _count: number, rgb: [number, number, number]): Promise<void> {
    this.telemetry.neopixel = [...rgb];
    this.emitTelemetry();
  }
}
