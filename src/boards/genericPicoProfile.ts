import type { BoardProfile, BoardSystemInfo } from './types';

export const GENERIC_PICO_PROFILE: BoardProfile = {
  id: 'generic-micropython-rp2040',
  name: 'Generic MicroPython / RP2040',
  kind: 'generic',
  layoutKind: 'generic-grid',
  runtime: 'micropython',
  mcuFamily: 'rp2040',
  pinPrefix: 'GP',
  mcu: 'RP2040 / Auto-Discovered',
  description:
    'Open generic profile built at runtime from os.uname(), sys.implementation, and probed pins. Suitable for bare Raspberry Pi Pico, Pico W/2, or unlisted carrier boards.',
  motors: [
    { id: 'M1', label: 'PWM Motor 1', pinA: 8, pinB: 9, pwmFreq: 1000, verification: 'unverified' },
    { id: 'M2', label: 'PWM Motor 2', pinA: 10, pinB: 11, pwmFreq: 1000, verification: 'unverified' },
  ],
  servos: [
    { id: 'S1', label: 'PWM Servo 1', pin: 15, minAngle: 0, maxAngle: 180, defaultAngle: 90, verification: 'unverified' },
  ],
  grovePorts: [
    { id: 'BusA', label: 'I2C0 Default', pins: [4, 5], capabilities: ['GPIO', 'I2C0', 'UART1'], verification: 'unverified' },
    { id: 'BusB', label: 'I2C1 Default', pins: [2, 3], capabilities: ['GPIO', 'I2C1'], verification: 'unverified' },
    { id: 'AnalogA', label: 'ADC Block', pins: [26, 27], capabilities: ['GPIO', 'ADC0', 'ADC1'], verification: 'unverified' },
    { id: 'AnalogB', label: 'ADC2 / GPIO', pins: [28, 22], capabilities: ['GPIO', 'ADC2', 'PWM'], verification: 'unverified' },
  ],
  i2cBuses: [
    { id: 'i2c0', label: 'I2C0 (GP4/GP5)', sda: 4, scl: 5, soft: false, freq: 100000 },
    { id: 'i2c1', label: 'I2C1 (GP2/GP3)', sda: 2, scl: 3, soft: false, freq: 100000 },
    { id: 'softi2c', label: 'SoftI2C (GP6/GP7)', sda: 6, scl: 7, soft: true, freq: 100000 },
  ],
  spiBuses: [
    { id: 'spi0', label: 'SPI0 (GP16-19)', sck: 18, mosi: 19, miso: 16, cs: 17 },
  ],
  uartBuses: [
    { id: 'uart0', label: 'UART0 (GP0/GP1)', tx: 0, rx: 1 },
  ],
  adcPins: [26, 27, 28],
  digitalPins: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 26, 27, 28],
  buttons: [],
  neopixel: { pin: 25, count: 1 },
};

export function createAutoDiscoveredProfile(info: BoardSystemInfo): BoardProfile {
  const shortMachine = info.machine || `${info.sysname} ${info.release}`;
  return {
    ...GENERIC_PICO_PROFILE,
    id: 'generic-micropython-rp2040',
    name: `Auto: ${shortMachine.slice(0, 34)}`,
    mcu: `${shortMachine} (${info.implementation})`,
    description: `Runtime-discovered board via os.uname(): ${info.sysname} ${info.release} — ${info.version}`,
  };
}
