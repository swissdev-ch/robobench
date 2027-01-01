import { EXTRA_BUILTIN_BOARDS } from './espAndArduinoProfiles';
import { GENERIC_PICO_PROFILE } from './genericPicoProfile';
import { ROBO_PICO_PROFILE } from './roboPicoProfile';
import type { BoardProfile } from './types';

const CUSTOM_BOARDS_KEY = 'robobench_custom_boards_v1';

export function loadCustomBoards(): BoardProfile[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_BOARDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (b): b is BoardProfile =>
        typeof b === 'object' &&
        b !== null &&
        typeof b.id === 'string' &&
        typeof b.name === 'string' &&
        Array.isArray(b.motors) &&
        Array.isArray(b.servos)
    );
  } catch {
    return [];
  }
}

export function saveCustomBoards(boards: BoardProfile[]): void {
  try {
    window.localStorage.setItem(CUSTOM_BOARDS_KEY, JSON.stringify(boards));
  } catch {
    // Ignore storage errors
  }
}

export function getAllBoards(customBoards: BoardProfile[], genericOverride?: BoardProfile): BoardProfile[] {
  return [
    ROBO_PICO_PROFILE,
    ...EXTRA_BUILTIN_BOARDS,
    genericOverride ?? GENERIC_PICO_PROFILE,
    ...customBoards,
  ];
}

export function createBlankCustomBoard(name = 'Custom MicroPython Board'): BoardProfile {
  const id = `custom-${Date.now().toString(36)}`;
  return {
    id,
    name,
    kind: 'custom',
    layoutKind: 'generic-grid',
    mcu: 'RP2040 / ESP32 / Custom',
    description: 'User-defined pinout for custom carrier board or breadboard.',
    motors: [
      { id: 'M1', label: 'Motor 1', pinA: 8, pinB: 9, pwmFreq: 1000, verification: 'unverified' },
    ],
    servos: [
      { id: 'S1', label: 'Servo 1', pin: 15, minAngle: 0, maxAngle: 180, defaultAngle: 90, verification: 'unverified' },
    ],
    grovePorts: [
      { id: 'Port1', label: 'Port 1', pins: [4, 5], capabilities: ['GPIO', 'I2C0'], verification: 'unverified' },
      { id: 'Port2', label: 'Port 2', pins: [26, 27], capabilities: ['GPIO', 'ADC'], verification: 'unverified' },
    ],
    i2cBuses: [{ id: 'i2c0', label: 'I2C0', sda: 4, scl: 5, soft: true, freq: 100000 }],
    spiBuses: [],
    uartBuses: [],
    adcPins: [26, 27],
    digitalPins: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 15, 26, 27],
    buttons: [],
  };
}
