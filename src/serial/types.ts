import type {
  BoardProfile,
  BoardSystemInfo,
  InspectedFileInfo,
  ProbedI2CDevice,
} from '../boards/types';
import type { LiveSensorProbeConfig } from '../probes/probeScripts';

export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'simulated';
export type SimScenarioId = 'robo-pico-wro' | 'generic-rp2040';

export interface LiveSensorReadout {
  ultrasonicCm?: number | null;
  colorRaw?: [number, number, number] | null;
  reflectanceAdc?: number | null;
  buttons: Record<string, boolean>;
}

export interface ConsoleEntry {
  id: string;
  ts: string;
  kind: 'out' | 'in' | 'sys' | 'err';
  text: string;
}

export interface LiveTelemetry {
  ultrasonicCm: number;
  colorRgb: [number, number, number];
  colorLabel: 'blue' | 'red' | 'green' | 'neutral';
  reflectanceAdc: number;
  reflectanceIsBlack: boolean;
  buttons: Record<string, boolean>;
  motors: Record<string, number>;
  servos: Record<string, number>;
  neopixel: [number, number, number];
  buzzerActive: boolean;
  buzzerFreq: number;
}

export interface RawPinSample {
  pin: number;
  mode: 'ADC' | 'GPIO';
  value: number;
}

export interface Stage1ScanResult {
  systemInfo: BoardSystemInfo;
  i2cDevices: ProbedI2CDevice[];
  files: InspectedFileInfo[];
}

export interface TransportCallbacks {
  onConsole: (entry: Omit<ConsoleEntry, 'id' | 'ts'>) => void;
  onDisconnect: () => void;
  onTelemetry?: (telemetry: LiveTelemetry) => void;
}

export interface MicroPythonTransport {
  readonly mode: 'serial' | 'simulated';
  connect(board: BoardProfile): Promise<void>;
  disconnect(): Promise<void>;
  emergencyStop(board: BoardProfile): Promise<void>;
  softReset(): Promise<void>;
  sendReplCommand(line: string): Promise<void>;
  runSnippet(code: string): Promise<string>;
  uploadFile(path: string, content: string): Promise<void>;
  readFile(path: string): Promise<string>;
  deleteFile(path: string): Promise<void>;
  readSystemInfo(): Promise<BoardSystemInfo>;
  pingRepl(): Promise<{ ok: boolean; latencyMs: number }>;
  readLiveSensors(cfg: LiveSensorProbeConfig): Promise<LiveSensorReadout>;
  scanI2C(board: BoardProfile): Promise<ProbedI2CDevice[]>;
  probeI2CRegisters(sda: number, scl: number, address: number): Promise<Record<string, string>>;
  inspectFilesystem(): Promise<InspectedFileInfo[]>;
  samplePins(board: BoardProfile): Promise<RawPinSample[]>;
  setMotor(motorId: string, pinA: number, pinB: number, speedPct: number, freq?: number): Promise<void>;
  pulseMotorVerify(motorId: string, pinA: number, pinB: number, freq?: number): Promise<void>;
  setServo(servoId: string, pin: number, angle: number): Promise<void>;
  sweepServoVerify(servoId: string, pin: number): Promise<void>;
  beepBuzzer(pin: number, freq?: number, ms?: number): Promise<void>;
  setNeoPixel(pin: number, count: number, rgb: [number, number, number]): Promise<void>;
}

export interface WebSerialCapability {
  supported: boolean;
  secureContext: boolean;
}

export function checkWebSerialCapability(): WebSerialCapability {
  const secureContext = typeof window !== 'undefined' ? window.isSecureContext : false;
  const supported =
    typeof navigator !== 'undefined' &&
    'serial' in navigator &&
    typeof (navigator as Navigator & { serial?: unknown }).serial === 'object';
  return { supported, secureContext };
}
