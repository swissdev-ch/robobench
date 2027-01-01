import type { BoardProfile } from './types';

export const ESP32_DEVKIT_PROFILE: BoardProfile = {
  id: 'esp32-devkit-v1',
  name: 'ESP32 DevKit (MicroPython)',
  kind: 'builtin',
  layoutKind: 'generic-grid',
  runtime: 'micropython',
  mcuFamily: 'esp32',
  pinPrefix: 'GPIO',
  mcu: 'ESP32 Dual-Core Xtensa (MicroPython)',
  description:
    'Standard ESP32 DevKit running MicroPython over USB Web Serial (115200 baud). Uses GPIO21/22 for I2C0 and GPIO32–35 for 12-bit ADC.',
  motors: [
    { id: 'M1', label: 'Motor 1 (H-Bridge)', pinA: 16, pinB: 17, pwmFreq: 1000, verification: 'unverified' },
    { id: 'M2', label: 'Motor 2 (H-Bridge)', pinA: 18, pinB: 19, pwmFreq: 1000, verification: 'unverified' },
  ],
  servos: [
    { id: 'S1', label: 'Servo 1', pin: 13, minAngle: 0, maxAngle: 180, defaultAngle: 90, verification: 'unverified' },
    { id: 'S2', label: 'Servo 2', pin: 14, minAngle: 0, maxAngle: 180, defaultAngle: 90, verification: 'unverified' },
  ],
  grovePorts: [
    { id: 'I2C0', label: 'I2C0 Bus', pins: [21, 22], capabilities: ['GPIO', 'I2C0'], verification: 'unverified' },
    { id: 'UltraPort', label: 'Ultrasonic / GPIO', pins: [26, 27], capabilities: ['GPIO', 'PWM', 'Ultrasonic'], verification: 'unverified' },
    { id: 'AnalogPort', label: 'ADC1 Input', pins: [34, 35], capabilities: ['ADC1 (Input Only)'], verification: 'unverified' },
  ],
  i2cBuses: [
    { id: 'esp-i2c0', label: 'I2C0 (GPIO21/22)', sda: 21, scl: 22, soft: true, freq: 100000 },
    { id: 'esp-i2c1', label: 'SoftI2C (GPIO26/27)', sda: 26, scl: 27, soft: true, freq: 100000 },
  ],
  spiBuses: [{ id: 'vspi', label: 'VSPI (18/19/23)', sck: 18, mosi: 23, miso: 19, cs: 5 }],
  uartBuses: [{ id: 'uart2', label: 'UART2 (16/17)', tx: 17, rx: 16 }],
  adcPins: [32, 33, 34, 35],
  digitalPins: [0, 2, 4, 5, 13, 14, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27],
  buttons: [{ id: 'BTN1', label: 'BOOT Button (GPIO0)', pin: 0, activeLow: true }],
  neopixel: { pin: 2, count: 1 },
  buzzer: { pin: 25 },
};

export const ESP32_S3_PROFILE: BoardProfile = {
  id: 'esp32-s3-devkit',
  name: 'ESP32-S3 DevKit (MicroPython)',
  kind: 'builtin',
  layoutKind: 'generic-grid',
  runtime: 'micropython',
  mcuFamily: 'esp32',
  pinPrefix: 'GPIO',
  mcu: 'ESP32-S3 Native USB CDC (MicroPython)',
  description:
    'ESP32-S3 board with native USB CDC MicroPython REPL, onboard RGB NeoPixel on GPIO48, I2C on GPIO8/9, and ADC1 on GPIO1–3.',
  motors: [
    { id: 'M1', label: 'Motor 1', pinA: 4, pinB: 5, pwmFreq: 1000, verification: 'unverified' },
    { id: 'M2', label: 'Motor 2', pinA: 6, pinB: 7, pwmFreq: 1000, verification: 'unverified' },
  ],
  servos: [
    { id: 'S1', label: 'Servo 1', pin: 15, minAngle: 0, maxAngle: 180, defaultAngle: 90, verification: 'unverified' },
    { id: 'S2', label: 'Servo 2', pin: 16, minAngle: 0, maxAngle: 180, defaultAngle: 90, verification: 'unverified' },
  ],
  grovePorts: [
    { id: 'I2C0', label: 'I2C / Qwiic', pins: [8, 9], capabilities: ['GPIO', 'I2C0'], verification: 'unverified' },
    { id: 'AnalogPort', label: 'ADC1 Block', pins: [1, 2], capabilities: ['GPIO', 'ADC1'], verification: 'unverified' },
  ],
  i2cBuses: [{ id: 's3-i2c0', label: 'I2C0 (GPIO8/9)', sda: 8, scl: 9, soft: true, freq: 100000 }],
  spiBuses: [{ id: 'spi2', label: 'SPI2 (10-13)', sck: 12, mosi: 11, miso: 13, cs: 10 }],
  uartBuses: [{ id: 'uart1', label: 'UART1 (17/18)', tx: 17, rx: 18 }],
  adcPins: [1, 2, 3],
  digitalPins: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16, 17, 18],
  buttons: [{ id: 'BTN1', label: 'BOOT Button (GPIO0)', pin: 0, activeLow: true }],
  neopixel: { pin: 48, count: 1 },
  buzzer: { pin: 14 },
};

export const ESP8266_NODEMCU_PROFILE: BoardProfile = {
  id: 'esp8266-nodemcu',
  name: 'ESP8266 NodeMCU (MicroPython)',
  kind: 'builtin',
  layoutKind: 'generic-grid',
  runtime: 'micropython',
  mcuFamily: 'esp8266',
  pinPrefix: 'GPIO',
  mcu: 'ESP8266 (10-bit PWM, ADC0)',
  description:
    'ESP8266 NodeMCU / Wemos D1 Mini running MicroPython (10-bit PWM duty 0–1023, SoftI2C on GPIO4/5, single ADC0).',
  motors: [
    { id: 'M1', label: 'Motor 1 (D5/D6)', pinA: 14, pinB: 12, pwmFreq: 1000, verification: 'unverified' },
    { id: 'M2', label: 'Motor 2 (D7/D8)', pinA: 13, pinB: 15, pwmFreq: 1000, verification: 'unverified' },
  ],
  servos: [
    { id: 'S1', label: 'Servo 1 (D4)', pin: 2, minAngle: 0, maxAngle: 180, defaultAngle: 90, verification: 'unverified' },
  ],
  grovePorts: [
    { id: 'I2C0', label: 'SoftI2C (D2/D1)', pins: [4, 5], capabilities: ['GPIO', 'SoftI2C'], verification: 'unverified' },
  ],
  i2cBuses: [{ id: 'esp8266-i2c', label: 'SoftI2C (GPIO4/5)', sda: 4, scl: 5, soft: true, freq: 100000 }],
  spiBuses: [],
  uartBuses: [],
  adcPins: [0],
  digitalPins: [0, 2, 4, 5, 12, 13, 14, 15],
  buttons: [{ id: 'BTN1', label: 'FLASH (GPIO0)', pin: 0, activeLow: true }],
  buzzer: { pin: 16 },
};

export const ARDUINO_UNO_PROFILE: BoardProfile = {
  id: 'arduino-uno-nano',
  name: 'Arduino Uno / Nano (Serial Bridge + .ino)',
  kind: 'builtin',
  layoutKind: 'generic-grid',
  runtime: 'arduino',
  mcuFamily: 'avr',
  pinPrefix: 'D',
  mcu: 'ATmega328P (Arduino C++ / Live Bridge)',
  description:
    'Arduino Uno / Nano over USB Web Serial (115200 baud). Works immediately as a Serial Monitor + C++ (.ino) generator from Scratch Blocks/Rules, or flash RoboBench_Bridge.ino once for live motor, servo, I2C, and sensor control.',
  motors: [
    { id: 'M1', label: 'Motor 1 (PWM D5/D6)', pinA: 5, pinB: 6, pwmFreq: 490, verification: 'unverified' },
    { id: 'M2', label: 'Motor 2 (PWM D9/D10)', pinA: 9, pinB: 10, pwmFreq: 490, verification: 'unverified' },
  ],
  servos: [
    { id: 'S1', label: 'Servo 1 (D3)', pin: 3, minAngle: 0, maxAngle: 180, defaultAngle: 90, verification: 'unverified' },
    { id: 'S2', label: 'Servo 2 (D11)', pin: 11, minAngle: 0, maxAngle: 180, defaultAngle: 90, verification: 'unverified' },
  ],
  grovePorts: [
    { id: 'I2C0', label: 'I2C (A4/A5)', pins: [18, 19], capabilities: ['I2C (Wire)', 'SDA/SCL'], verification: 'unverified' },
    { id: 'UltraPort', label: 'Ultrasonic (D7/D4)', pins: [7, 4], capabilities: ['Digital', 'HC-SR04'], verification: 'unverified' },
    { id: 'AnalogPort', label: 'Analog (A0/A1)', pins: [14, 15], capabilities: ['10-bit ADC'], verification: 'unverified' },
  ],
  i2cBuses: [{ id: 'wire', label: 'Wire I2C (A4/A5)', sda: 18, scl: 19, soft: false, freq: 100000 }],
  spiBuses: [{ id: 'spi', label: 'SPI (D10-13)', sck: 13, mosi: 11, miso: 12, cs: 10 }],
  uartBuses: [{ id: 'serial', label: 'Hardware Serial (D0/D1)', tx: 1, rx: 0 }],
  adcPins: [14, 15, 16, 17],
  digitalPins: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
  buttons: [{ id: 'BTN1', label: 'Button (D2)', pin: 2, activeLow: true }],
  buzzer: { pin: 8 },
};

export const EXTRA_BUILTIN_BOARDS: BoardProfile[] = [
  ESP32_DEVKIT_PROFILE,
  ESP32_S3_PROFILE,
  ESP8266_NODEMCU_PROFILE,
  ARDUINO_UNO_PROFILE,
];
