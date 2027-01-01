export type VerificationState = 'confirmed' | 'unverified' | 'unknown';
export type BoardRuntime = 'micropython' | 'arduino';
export type McuFamily = 'rp2040' | 'esp32' | 'esp8266' | 'avr' | 'renesas';

export function formatPinLabel(board: Pick<BoardProfile, 'pinPrefix'>, pin: number): string {
  const prefix = board.pinPrefix ?? 'GP';
  if (prefix === 'D' && pin >= 14 && pin <= 21) {
    return `A${pin - 14}`;
  }
  return `${prefix}${pin}`;
}

export interface MotorChannel {
  id: string;
  label: string;
  pinA: number;
  pinB: number;
  pwmFreq: number;
  verification: VerificationState;
}

export interface ServoChannel {
  id: string;
  label: string;
  pin: number;
  minAngle: number;
  maxAngle: number;
  defaultAngle: number;
  verification: VerificationState;
}

export interface I2CBusDef {
  id: string;
  label: string;
  sda: number;
  scl: number;
  soft: boolean;
  freq: number;
  portRef?: string;
}

export interface SpiBusDef {
  id: string;
  label: string;
  sck: number;
  mosi: number;
  miso: number;
  cs?: number;
}

export interface UartBusDef {
  id: string;
  label: string;
  tx: number;
  rx: number;
}

export interface GrovePortDef {
  id: string;
  label: string;
  pins: [number, number];
  capabilities: string[];
  sharedPinNote?: string;
  defaultDeviceHint?: string;
  verification: VerificationState;
}

export interface ButtonDef {
  id: string;
  label: string;
  pin: number;
  activeLow: boolean;
}

export interface NeoPixelDef {
  pin: number;
  count: number;
}

export interface BuzzerDef {
  pin: number;
}

export interface BoardProfile {
  id: string;
  name: string;
  kind: 'builtin' | 'generic' | 'custom';
  layoutKind: 'robo-pico' | 'generic-grid';
  runtime?: BoardRuntime;
  mcuFamily?: McuFamily;
  pinPrefix?: 'GP' | 'GPIO' | 'D';
  mcu: string;
  description: string;
  motors: MotorChannel[];
  servos: ServoChannel[];
  grovePorts: GrovePortDef[];
  i2cBuses: I2CBusDef[];
  spiBuses: SpiBusDef[];
  uartBuses: UartBusDef[];
  adcPins: number[];
  digitalPins: number[];
  buttons: ButtonDef[];
  neopixel?: NeoPixelDef;
  buzzer?: BuzzerDef;
}

export interface BoardSystemInfo {
  sysname: string;
  nodename: string;
  release: string;
  version: string;
  machine: string;
  implementation: string;
}

export interface ProbedI2CDevice {
  busId: string;
  sda: number;
  scl: number;
  soft: boolean;
  address: number;
  hexAddress: string;
  knownName: string | null;
  category: string;
  whoAmI?: Record<string, string>;
  verification: VerificationState;
  suggestedDriver?: string;
}

export interface InspectedFileInfo {
  path: string;
  size: number;
  imports: string[];
  pinHints: number[];
  snippet: string;
}

export interface PinDeltaSample {
  pin: number;
  mode: 'ADC' | 'GPIO';
  baseline: number;
  current: number;
  delta: number;
  reacting: boolean;
}

export interface DraftPinAssignment {
  id: string;
  portOrPins: string;
  deviceName: string;
  kind: 'motor' | 'servo' | 'i2c' | 'ultrasonic' | 'adc' | 'gpio' | 'unknown';
  pins: number[];
  confidence: number;
  notes: string;
  verification: VerificationState;
}

export interface WiringFollowUpQuestion {
  id: string;
  portOrPins: string;
  question: string;
  whereToLook: string;
}

export interface WiringDraftMapping {
  boardGuess: string;
  detectedOrSuspectedDevices: string[];
  pinAssignments: DraftPinAssignment[];
  followUpQuestions?: WiringFollowUpQuestion[];
  confidence: number;
  warnings: string[];
  generatedDriverSnippet: string;
  source: 'byok-ai' | 'demo-draft';
}
