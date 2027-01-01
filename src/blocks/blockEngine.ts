import type { BoardProfile } from '../boards/types';
import type { SimulatedPicoTransport } from '../serial/simulatedTransport';
import type { LiveTelemetry } from '../serial/types';

export type BlockConditionKind =
  | 'ultra_lt'
  | 'ultra_gt'
  | 'color_eq'
  | 'reflect_eq'
  | 'btn_pressed';

export interface BlockCondition {
  kind: BlockConditionKind;
  value: string;
}

export type BlockColorChoice = 'blue' | 'green' | 'red' | 'white' | 'off';

export type ScratchBlock =
  | { id: string; type: 'forever'; children: ScratchBlock[] }
  | { id: string; type: 'repeat'; times: number; children: ScratchBlock[] }
  | {
      id: string;
      type: 'if_else';
      condition: BlockCondition;
      thenChildren: ScratchBlock[];
      elseChildren: ScratchBlock[];
      showElse: boolean;
    }
  | { id: string; type: 'wait'; seconds: number }
  | { id: string; type: 'set_motor'; motor: 'M1' | 'M2'; speed: number }
  | { id: string; type: 'stop_motors' }
  | { id: string; type: 'set_servo'; servo: 'S1' | 'S2' | 'S3' | 'S4'; angle: number }
  | { id: string; type: 'set_neopixel'; color: BlockColorChoice }
  | { id: string; type: 'beep_buzzer'; freq: number; ms: number }
  | { id: string; type: 'print_msg'; text: string };

export type ScratchBlockType = ScratchBlock['type'];

function uid(): string {
  return `blk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createScratchBlock(type: ScratchBlockType, withElse = false): ScratchBlock {
  const id = uid();
  switch (type) {
    case 'forever':
      return { id, type: 'forever', children: [] };
    case 'repeat':
      return { id, type: 'repeat', times: 4, children: [] };
    case 'if_else':
      return {
        id,
        type: 'if_else',
        condition: { kind: 'ultra_lt', value: '20' },
        thenChildren: [],
        elseChildren: [],
        showElse: withElse,
      };
    case 'wait':
      return { id, type: 'wait', seconds: 0.5 };
    case 'set_motor':
      return { id, type: 'set_motor', motor: 'M1', speed: 65 };
    case 'stop_motors':
      return { id, type: 'stop_motors' };
    case 'set_servo':
      return { id, type: 'set_servo', servo: 'S4', angle: 120 };
    case 'set_neopixel':
      return { id, type: 'set_neopixel', color: 'blue' };
    case 'beep_buzzer':
      return { id, type: 'beep_buzzer', freq: 1760, ms: 160 };
    case 'print_msg':
      return { id, type: 'print_msg', text: 'Hello Robo Pico' };
  }
}

export function createWroPresetBlocks(): ScratchBlock[] {
  return [
    {
      id: 'pre-wro-loop',
      type: 'forever',
      children: [
        {
          id: 'pre-wro-ultra',
          type: 'if_else',
          condition: { kind: 'ultra_lt', value: '20' },
          showElse: true,
          thenChildren: [
            { id: 'pre-wro-m1-on', type: 'set_motor', motor: 'M1', speed: 65 },
            { id: 'pre-wro-led-g', type: 'set_neopixel', color: 'green' },
          ],
          elseChildren: [
            { id: 'pre-wro-m1-off', type: 'set_motor', motor: 'M1', speed: 0 },
          ],
        },
        {
          id: 'pre-wro-color',
          type: 'if_else',
          condition: { kind: 'color_eq', value: 'blue' },
          showElse: true,
          thenChildren: [{ id: 'pre-wro-m2-on', type: 'set_motor', motor: 'M2', speed: 65 }],
          elseChildren: [{ id: 'pre-wro-m2-off', type: 'set_motor', motor: 'M2', speed: 0 }],
        },
        {
          id: 'pre-wro-reflect',
          type: 'if_else',
          condition: { kind: 'reflect_eq', value: 'black' },
          showElse: true,
          thenChildren: [{ id: 'pre-wro-s4-on', type: 'set_servo', servo: 'S4', angle: 150 }],
          elseChildren: [{ id: 'pre-wro-s4-off', type: 'set_servo', servo: 'S4', angle: 90 }],
        },
        { id: 'pre-wro-wait', type: 'wait', seconds: 0.1 },
      ],
    },
  ];
}

export function createBlinkPresetBlocks(): ScratchBlock[] {
  return [
    {
      id: 'pre-blk-rep',
      type: 'repeat',
      times: 4,
      children: [
        { id: 'pre-blk-blue', type: 'set_neopixel', color: 'blue' },
        { id: 'pre-blk-beep', type: 'beep_buzzer', freq: 1760, ms: 120 },
        { id: 'pre-blk-w1', type: 'wait', seconds: 0.3 },
        { id: 'pre-blk-off', type: 'set_neopixel', color: 'off' },
        { id: 'pre-blk-w2', type: 'wait', seconds: 0.3 },
      ],
    },
    { id: 'pre-blk-msg', type: 'print_msg', text: 'Blink test complete!' },
  ];
}

export function createDrivePresetBlocks(): ScratchBlock[] {
  return [
    { id: 'pre-drv-led', type: 'set_neopixel', color: 'green' },
    { id: 'pre-drv-m1', type: 'set_motor', motor: 'M1', speed: 60 },
    { id: 'pre-drv-w1', type: 'wait', seconds: 0.8 },
    { id: 'pre-drv-stop', type: 'stop_motors' },
    { id: 'pre-drv-s4a', type: 'set_servo', servo: 'S4', angle: 150 },
    { id: 'pre-drv-w2', type: 'wait', seconds: 0.5 },
    { id: 'pre-drv-s4b', type: 'set_servo', servo: 'S4', angle: 90 },
    { id: 'pre-drv-beep', type: 'beep_buzzer', freq: 2000, ms: 120 },
  ];
}

// --- Pure Immutable Tree Helpers ---

export type ContainerSlot = 'children' | 'thenChildren' | 'elseChildren';

export function appendBlockToTree(
  list: ScratchBlock[],
  targetParentId: string | null,
  slot: ContainerSlot,
  newBlock: ScratchBlock
): ScratchBlock[] {
  if (targetParentId === null) {
    return [...list, newBlock];
  }
  return list.map((blk) => {
    if (blk.id === targetParentId) {
      if (blk.type === 'forever' || blk.type === 'repeat') {
        return { ...blk, children: [...blk.children, newBlock] };
      }
      if (blk.type === 'if_else') {
        if (slot === 'elseChildren') {
          return { ...blk, showElse: true, elseChildren: [...blk.elseChildren, newBlock] };
        }
        return { ...blk, thenChildren: [...blk.thenChildren, newBlock] };
      }
    }
    if (blk.type === 'forever' || blk.type === 'repeat') {
      return { ...blk, children: appendBlockToTree(blk.children, targetParentId, slot, newBlock) };
    }
    if (blk.type === 'if_else') {
      return {
        ...blk,
        thenChildren: appendBlockToTree(blk.thenChildren, targetParentId, slot, newBlock),
        elseChildren: appendBlockToTree(blk.elseChildren, targetParentId, slot, newBlock),
      };
    }
    return blk;
  });
}

export function updateBlockInTree(
  list: ScratchBlock[],
  id: string,
  updater: (blk: ScratchBlock) => ScratchBlock
): ScratchBlock[] {
  return list.map((blk) => {
    if (blk.id === id) return updater(blk);
    if (blk.type === 'forever' || blk.type === 'repeat') {
      return { ...blk, children: updateBlockInTree(blk.children, id, updater) };
    }
    if (blk.type === 'if_else') {
      return {
        ...blk,
        thenChildren: updateBlockInTree(blk.thenChildren, id, updater),
        elseChildren: updateBlockInTree(blk.elseChildren, id, updater),
      };
    }
    return blk;
  });
}

export function removeBlockFromTree(list: ScratchBlock[], id: string): ScratchBlock[] {
  return list
    .filter((blk) => blk.id !== id)
    .map((blk) => {
      if (blk.type === 'forever' || blk.type === 'repeat') {
        return { ...blk, children: removeBlockFromTree(blk.children, id) };
      }
      if (blk.type === 'if_else') {
        return {
          ...blk,
          thenChildren: removeBlockFromTree(blk.thenChildren, id),
          elseChildren: removeBlockFromTree(blk.elseChildren, id),
        };
      }
      return blk;
    });
}

export function moveBlockInTree(list: ScratchBlock[], id: string, dir: -1 | 1): ScratchBlock[] {
  const idx = list.findIndex((b) => b.id === id);
  if (idx !== -1) {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= list.length) return list;
    const copy = [...list];
    const [item] = copy.splice(idx, 1);
    if (item) copy.splice(nextIdx, 0, item);
    return copy;
  }
  return list.map((blk) => {
    if (blk.type === 'forever' || blk.type === 'repeat') {
      return { ...blk, children: moveBlockInTree(blk.children, id, dir) };
    }
    if (blk.type === 'if_else') {
      return {
        ...blk,
        thenChildren: moveBlockInTree(blk.thenChildren, id, dir),
        elseChildren: moveBlockInTree(blk.elseChildren, id, dir),
      };
    }
    return blk;
  });
}

// --- MicroPython Compiler ---

const COLOR_MAP: Record<BlockColorChoice, [number, number, number]> = {
  blue: [0, 50, 180],
  green: [0, 130, 35],
  red: [160, 20, 20],
  white: [120, 120, 120],
  off: [0, 0, 0],
};

function compileConditionPy(cond: BlockCondition): string {
  switch (cond.kind) {
    case 'ultra_lt':
      return `(read_ultrasonic_cm() or 999) < ${Number(cond.value) || 20}`;
    case 'ultra_gt':
      return `(read_ultrasonic_cm() or 0) > ${Number(cond.value) || 30}`;
    case 'color_eq':
      return `read_color_label() == ${JSON.stringify(cond.value)}`;
    case 'reflect_eq':
      return cond.value === 'black' ? 'is_reflect_black()' : 'not is_reflect_black()';
    case 'btn_pressed':
      return cond.value === 'BTN2' ? 'btn2.value() == 0' : 'btn1.value() == 0';
  }
}

function compileBlockListPy(blocks: ScratchBlock[], indentLevel: number): string[] {
  const pad = '    '.repeat(indentLevel);
  if (blocks.length === 0) return [`${pad}pass`];

  const lines: string[] = [];
  for (const blk of blocks) {
    switch (blk.type) {
      case 'forever':
        lines.push(`${pad}while True:`);
        lines.push(...compileBlockListPy(blk.children, indentLevel + 1));
        break;
      case 'repeat':
        lines.push(`${pad}for _i in range(${Math.max(1, Math.round(blk.times))}):`);
        lines.push(...compileBlockListPy(blk.children, indentLevel + 1));
        break;
      case 'if_else':
        lines.push(`${pad}if ${compileConditionPy(blk.condition)}:`);
        lines.push(...compileBlockListPy(blk.thenChildren, indentLevel + 1));
        if (blk.showElse) {
          lines.push(`${pad}else:`);
          lines.push(...compileBlockListPy(blk.elseChildren, indentLevel + 1));
        }
        break;
      case 'wait':
        lines.push(`${pad}time.sleep_ms(${Math.max(10, Math.round(blk.seconds * 1000))})`);
        break;
      case 'set_motor':
        lines.push(
          blk.motor === 'M1'
            ? `${pad}set_motor(m1_a, m1_b, ${Math.round(blk.speed)})`
            : `${pad}set_motor(m2_a, m2_b, ${Math.round(blk.speed)})`
        );
        break;
      case 'stop_motors':
        lines.push(`${pad}stop_all()`);
        break;
      case 'set_servo':
        lines.push(`${pad}set_servo(servos[${JSON.stringify(blk.servo)}], ${Math.round(blk.angle)})`);
        break;
      case 'set_neopixel': {
        const rgb = COLOR_MAP[blk.color] ?? [0, 0, 0];
        lines.push(`${pad}set_neopixel((${rgb[0]}, ${rgb[1]}, ${rgb[2]}))`);
        break;
      }
      case 'beep_buzzer':
        lines.push(`${pad}beep_buzzer(${Math.round(blk.freq)}, ${Math.max(20, Math.round(blk.ms))})`);
        break;
      case 'print_msg':
        lines.push(`${pad}print(${JSON.stringify(blk.text)})`);
        break;
    }
  }
  return lines;
}

export function compileBlocksToMicroPython(blocks: ScratchBlock[], board: BoardProfile): string {
  const m1 = board.motors[0] ?? { pinA: 8, pinB: 9, pwmFreq: 1000 };
  const m2 = board.motors[1] ?? { pinA: 10, pinB: 11, pwmFreq: 1000 };
  const s1Pin = board.servos.find((s) => s.id === 'S1')?.pin ?? 12;
  const s2Pin = board.servos.find((s) => s.id === 'S2')?.pin ?? 13;
  const s3Pin = board.servos.find((s) => s.id === 'S3')?.pin ?? 14;
  const s4Pin = board.servos.find((s) => s.id === 'S4')?.pin ?? 15;
  const softBus = board.i2cBuses.find((b) => b.soft) ?? board.i2cBuses[0] ?? { sda: 6, scl: 26 };
  const adcPin = board.adcPins.includes(27) ? 27 : (board.adcPins[0] ?? 26);
  const neoPin = board.neopixel?.pin ?? 18;
  const neoCount = board.neopixel?.count ?? 2;
  const buzPin = board.buzzer?.pin ?? 22;
  const btn1Pin = board.buttons[0]?.pin ?? 20;
  const btn2Pin = board.buttons[1]?.pin ?? 21;

  const safeName = board.name.replace(/[\r\n]+/g, ' ');
  const safeId = board.id.replace(/[\r\n]+/g, ' ');
  const bodyLines = compileBlockListPy(blocks, 1);

  return `# Generated by RoboBench Blocks (${safeName})
from machine import Pin, PWM, ADC, SoftI2C, time_pulse_us
import time
import neopixel

# --- Pin Setup (${safeId}) ---
m1_a, m1_b = PWM(Pin(${m1.pinA})), PWM(Pin(${m1.pinB}))
m2_a, m2_b = PWM(Pin(${m2.pinA})), PWM(Pin(${m2.pinB}))
for _p in (m1_a, m1_b, m2_a, m2_b):
    _p.freq(${m1.pwmFreq})
    _p.duty_u16(0)

servos = {
    "S1": PWM(Pin(${s1Pin})),
    "S2": PWM(Pin(${s2Pin})),
    "S3": PWM(Pin(${s3Pin})),
    "S4": PWM(Pin(${s4Pin})),
}
for _sv in servos.values():
    _sv.freq(50)

buzzer = PWM(Pin(${buzPin})); buzzer.duty_u16(0)
np = neopixel.NeoPixel(Pin(${neoPin}), ${neoCount})
btn1 = Pin(${btn1Pin}, Pin.IN, Pin.PULL_UP)
btn2 = Pin(${btn2Pin}, Pin.IN, Pin.PULL_UP)
trig = Pin(3, Pin.OUT); trig.value(0)
echo = Pin(2, Pin.IN)
reflect_adc = ADC(Pin(${adcPin}))

i2c = SoftI2C(sda=Pin(${softBus.sda}), scl=Pin(${softBus.scl}), freq=100000)
try:
    i2c.writeto_mem(0x10, 0x00, b'\\x00\\x00')
except Exception:
    pass

def set_motor(pa, pb, pct):
    duty = int(min(100, abs(pct)) / 100.0 * 65535)
    if pct > 0:
        pa.duty_u16(duty); pb.duty_u16(0)
    elif pct < 0:
        pa.duty_u16(0); pb.duty_u16(duty)
    else:
        pa.duty_u16(0); pb.duty_u16(0)

def stop_all():
    set_motor(m1_a, m1_b, 0)
    set_motor(m2_a, m2_b, 0)
    buzzer.duty_u16(0)

def set_servo(pwm, angle):
    a = max(0, min(180, angle))
    pwm.duty_u16(int(1638 + (a / 180.0) * (8192 - 1638)))

def set_neopixel(rgb):
    for _i in range(${neoCount}):
        np[_i] = rgb
    np.write()

def beep_buzzer(hz, ms):
    buzzer.freq(int(hz))
    buzzer.duty_u16(20000)
    time.sleep_ms(int(ms))
    buzzer.duty_u16(0)

def read_ultrasonic_cm():
    trig.value(0); time.sleep_us(2)
    trig.value(1); time.sleep_us(10)
    trig.value(0)
    dur = time_pulse_us(echo, 1, 25000)
    return None if dur < 0 else (dur * 0.0343) / 2.0

def read_color_label():
    try:
        r = int.from_bytes(i2c.readfrom_mem(0x10, 0x08, 2), 'little')
        g = int.from_bytes(i2c.readfrom_mem(0x10, 0x09, 2), 'little')
        b = int.from_bytes(i2c.readfrom_mem(0x10, 0x0A, 2), 'little')
        if b > 400 and b > r * 1.25 and b > g * 1.25:
            return "blue"
        if r > 400 and r > g * 1.25 and r > b * 1.25:
            return "red"
        if g > 400 and g > r * 1.25 and g > b * 1.25:
            return "green"
    except Exception:
        pass
    return "neutral"

def is_reflect_black():
    return reflect_adc.read_u16() >= 32768

# --- Main Program ---
try:
${bodyLines.join('\n')}
except KeyboardInterrupt:
    stop_all()
`;
}

// --- Live Simulated Block Runner ---

function evalConditionSim(cond: BlockCondition, snap: LiveTelemetry): boolean {
  switch (cond.kind) {
    case 'ultra_lt':
      return snap.ultrasonicCm < (Number(cond.value) || 20);
    case 'ultra_gt':
      return snap.ultrasonicCm > (Number(cond.value) || 30);
    case 'color_eq':
      return snap.colorLabel === cond.value;
    case 'reflect_eq':
      return (snap.reflectanceIsBlack ? 'black' : 'white') === cond.value;
    case 'btn_pressed':
      return Boolean(snap.buttons[cond.value]);
  }
}

function sleepAbortable(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      resolve();
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export async function runBlocksInSimulator(
  blocks: ScratchBlock[],
  sim: SimulatedPicoTransport,
  signal: AbortSignal,
  onHighlight: (blockId: string | null) => void,
  onLog: (text: string) => void
): Promise<void> {
  const execList = async (list: ScratchBlock[]): Promise<void> => {
    for (const blk of list) {
      if (signal.aborted) return;
      onHighlight(blk.id);

      switch (blk.type) {
        case 'forever':
          while (!signal.aborted) {
            await execList(blk.children);
            await sleepAbortable(80, signal);
          }
          break;
        case 'repeat': {
          const count = Math.max(1, Math.min(50, Math.round(blk.times)));
          for (let i = 0; i < count && !signal.aborted; i++) {
            await execList(blk.children);
            await sleepAbortable(40, signal);
          }
          break;
        }
        case 'if_else': {
          const matched = evalConditionSim(blk.condition, sim.getTelemetry());
          if (matched) {
            await execList(blk.thenChildren);
          } else if (blk.showElse) {
            await execList(blk.elseChildren);
          }
          break;
        }
        case 'wait':
          await sleepAbortable(Math.max(40, Math.round(blk.seconds * 1000)), signal);
          break;
        case 'set_motor':
          await sim.setMotor(blk.motor, 8, 9, blk.speed);
          await sleepAbortable(40, signal);
          break;
        case 'stop_motors':
          await sim.emergencyStop();
          await sleepAbortable(40, signal);
          break;
        case 'set_servo':
          await sim.setServo(blk.servo, 15, blk.angle);
          await sleepAbortable(50, signal);
          break;
        case 'set_neopixel':
          await sim.setNeoPixel(18, 2, COLOR_MAP[blk.color] ?? [0, 0, 0]);
          await sleepAbortable(40, signal);
          break;
        case 'beep_buzzer':
          await sim.beepBuzzer(22, blk.freq, Math.max(40, blk.ms));
          break;
        case 'print_msg':
          onLog(blk.text);
          await sleepAbortable(40, signal);
          break;
      }
    }
  };

  try {
    await execList(blocks);
  } finally {
    onHighlight(null);
  }
}
