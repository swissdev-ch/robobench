import type { BoardProfile } from '../boards/types';
import type { LiveTelemetry } from '../serial/types';

export type RuleSensorKey = 'ultrasonic_cm' | 'color' | 'reflectance' | 'btn1' | 'btn2';
export type RuleOperator = '<' | '>' | '==';
export type RuleActionTarget = 'M1' | 'M2' | 'S4' | 'S1' | 'NEOPIXEL' | 'BUZZER' | 'NONE';

export interface RuleAction {
  target: RuleActionTarget;
  value: string;
}

export interface AutomationRule {
  id: string;
  enabled: boolean;
  sensor: RuleSensorKey;
  operator: RuleOperator;
  threshold: string;
  thenAction: RuleAction;
  elseAction: RuleAction;
}

export const DEFAULT_WRO_RULES: AutomationRule[] = [
  {
    id: 'rule-ultra-m1',
    enabled: true,
    sensor: 'ultrasonic_cm',
    operator: '<',
    threshold: '20',
    thenAction: { target: 'M1', value: '65' },
    elseAction: { target: 'M1', value: '0' },
  },
  {
    id: 'rule-color-m2',
    enabled: true,
    sensor: 'color',
    operator: '==',
    threshold: 'blue',
    thenAction: { target: 'M2', value: '65' },
    elseAction: { target: 'M2', value: '0' },
  },
  {
    id: 'rule-reflect-s4',
    enabled: true,
    sensor: 'reflectance',
    operator: '==',
    threshold: 'black',
    thenAction: { target: 'S4', value: '150' },
    elseAction: { target: 'S4', value: '90' },
  },
];

export function evaluateRuleCondition(rule: AutomationRule, telemetry: LiveTelemetry): boolean {
  switch (rule.sensor) {
    case 'ultrasonic_cm': {
      const target = Number(rule.threshold);
      if (Number.isNaN(target)) return false;
      if (rule.operator === '<') return telemetry.ultrasonicCm < target;
      if (rule.operator === '>') return telemetry.ultrasonicCm > target;
      return Math.round(telemetry.ultrasonicCm) === Math.round(target);
    }
    case 'color':
      return telemetry.colorLabel === rule.threshold;
    case 'reflectance':
      return (telemetry.reflectanceIsBlack ? 'black' : 'white') === rule.threshold;
    case 'btn1':
      return (telemetry.buttons.BTN1 ? 'pressed' : 'released') === rule.threshold;
    case 'btn2':
      return (telemetry.buttons.BTN2 ? 'pressed' : 'released') === rule.threshold;
  }
}

function renderPythonAction(action: RuleAction, indent: string): string[] {
  switch (action.target) {
    case 'M1':
      return [`${indent}set_motor(m1_a, m1_b, ${Number(action.value) || 0})`];
    case 'M2':
      return [`${indent}set_motor(m2_a, m2_b, ${Number(action.value) || 0})`];
    case 'S4':
      return [`${indent}set_servo(servo_s4, ${Number(action.value) || 90})`];
    case 'S1':
      return [`${indent}set_servo(servo_s1, ${Number(action.value) || 90})`];
    case 'NEOPIXEL': {
      const colorMap: Record<string, string> = {
        blue: '(0, 40, 120)',
        red: '(120, 0, 0)',
        green: '(0, 110, 20)',
        off: '(0, 0, 0)',
      };
      return [`${indent}set_neopixel(${colorMap[action.value] ?? '(0, 0, 0)'})`];
    }
    case 'BUZZER': {
      const hz = Number(action.value) || 0;
      return hz > 0
        ? [`${indent}set_buzzer(${hz})`]
        : [`${indent}set_buzzer(0)`];
    }
    case 'NONE':
      return [];
  }
}

function renderPythonCondition(rule: AutomationRule): string {
  switch (rule.sensor) {
    case 'ultrasonic_cm': {
      const val = Number(rule.threshold) || 20;
      return `dist_cm is not None and dist_cm ${rule.operator} ${val}`;
    }
    case 'color':
      return `color_label == ${JSON.stringify(rule.threshold)}`;
    case 'reflectance':
      return rule.threshold === 'black' ? 'is_black' : 'not is_black';
    case 'btn1':
      return rule.threshold === 'pressed' ? 'btn1_pressed' : 'not btn1_pressed';
    case 'btn2':
      return rule.threshold === 'pressed' ? 'btn2_pressed' : 'not btn2_pressed';
  }
}

export function generateMicroPythonFromRules(rules: AutomationRule[], board: BoardProfile): string {
  const m1 = board.motors[0] ?? { pinA: 8, pinB: 9, pwmFreq: 1000 };
  const m2 = board.motors[1] ?? { pinA: 10, pinB: 11, pwmFreq: 1000 };
  const s1 = board.servos.find((s) => s.id === 'S1') ?? board.servos[0] ?? { pin: 12 };
  const s4 = board.servos.find((s) => s.id === 'S4') ?? board.servos[board.servos.length - 1] ?? { pin: 15 };
  const softBus = board.i2cBuses.find((b) => b.soft) ?? board.i2cBuses[0] ?? { sda: 6, scl: 26 };
  const adcPin = board.adcPins.includes(27) ? 27 : (board.adcPins[0] ?? 26);
  const neoPin = board.neopixel?.pin ?? 18;
  const neoCount = board.neopixel?.count ?? 2;
  const buzPin = board.buzzer?.pin ?? 22;
  const btn1Pin = board.buttons[0]?.pin ?? 20;
  const btn2Pin = board.buttons[1]?.pin ?? 21;

  const activeRules = rules.filter((r) => r.enabled);
  const ruleBlocks = activeRules.map((rule, idx) => {
    const cond = renderPythonCondition(rule);
    const thenLines = renderPythonAction(rule.thenAction, '            ');
    const elseLines = renderPythonAction(rule.elseAction, '            ');
    const out = [`        # Rule ${idx + 1}`, `        if ${cond}:`];
    out.push(...(thenLines.length > 0 ? thenLines : ['            pass']));
    if (elseLines.length > 0) {
      out.push('        else:');
      out.push(...elseLines);
    }
    return out.join('\n');
  });

  const safeName = board.name.replace(/[\r\n]+/g, ' ');
  const safeId = board.id.replace(/[\r\n]+/g, ' ');

  return `# Generated by RoboBench (${safeName})
# Safe standalone MicroPython main.py
from machine import Pin, PWM, ADC, SoftI2C, time_pulse_us
import time
import neopixel

# --- Pin Configuration (${safeId}) ---
M1_A, M1_B = ${m1.pinA}, ${m1.pinB}
M2_A, M2_B = ${m2.pinA}, ${m2.pinB}
SERVO_S1_PIN = ${s1.pin}
SERVO_S4_PIN = ${s4.pin}
ULTRA_TRIG_PIN, ULTRA_ECHO_PIN = 3, 2
COLOR_SDA_PIN, COLOR_SCL_PIN = ${softBus.sda}, ${softBus.scl}
REFLECT_ADC_PIN = ${adcPin}
NEOPIXEL_PIN, NEOPIXEL_COUNT = ${neoPin}, ${neoCount}
BUZZER_PIN = ${buzPin}
BTN1_PIN, BTN2_PIN = ${btn1Pin}, ${btn2Pin}

m1_a, m1_b = PWM(Pin(M1_A)), PWM(Pin(M1_B))
m2_a, m2_b = PWM(Pin(M2_A)), PWM(Pin(M2_B))
for p in (m1_a, m1_b, m2_a, m2_b):
    p.freq(${m1.pwmFreq})
    p.duty_u16(0)

servo_s1 = PWM(Pin(SERVO_S1_PIN)); servo_s1.freq(50)
servo_s4 = PWM(Pin(SERVO_S4_PIN)); servo_s4.freq(50)
buzzer = PWM(Pin(BUZZER_PIN)); buzzer.duty_u16(0)
np = neopixel.NeoPixel(Pin(NEOPIXEL_PIN), NEOPIXEL_COUNT)
btn1 = Pin(BTN1_PIN, Pin.IN, Pin.PULL_UP)
btn2 = Pin(BTN2_PIN, Pin.IN, Pin.PULL_UP)
trig = Pin(ULTRA_TRIG_PIN, Pin.OUT); trig.value(0)
echo = Pin(ULTRA_ECHO_PIN, Pin.IN)
reflect_adc = ADC(Pin(REFLECT_ADC_PIN))

i2c = SoftI2C(sda=Pin(COLOR_SDA_PIN), scl=Pin(COLOR_SCL_PIN), freq=100000)
COLOR_ADDR = 0x10
try:
    i2c.writeto_mem(COLOR_ADDR, 0x00, b'\\x00\\x00')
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

def set_servo(pwm, angle):
    a = max(0, min(180, angle))
    pwm.duty_u16(int(1638 + (a / 180.0) * (8192 - 1638)))

def set_neopixel(rgb):
    for i in range(NEOPIXEL_COUNT):
        np[i] = rgb
    np.write()

def set_buzzer(hz):
    if hz > 0:
        buzzer.freq(int(hz)); buzzer.duty_u16(20000)
    else:
        buzzer.duty_u16(0)

def read_ultrasonic_cm():
    trig.value(0); time.sleep_us(2)
    trig.value(1); time.sleep_us(10)
    trig.value(0)
    dur = time_pulse_us(echo, 1, 25000)
    return None if dur < 0 else (dur * 0.0343) / 2.0

def read_color_label():
    try:
        r = int.from_bytes(i2c.readfrom_mem(COLOR_ADDR, 0x08, 2), 'little')
        g = int.from_bytes(i2c.readfrom_mem(COLOR_ADDR, 0x09, 2), 'little')
        b = int.from_bytes(i2c.readfrom_mem(COLOR_ADDR, 0x0A, 2), 'little')
        if b > 400 and b > r * 1.25 and b > g * 1.25:
            return "blue"
        if r > 400 and r > g * 1.25 and r > b * 1.25:
            return "red"
        if g > 400 and g > r * 1.25 and g > b * 1.25:
            return "green"
    except Exception:
        pass
    return "neutral"

def stop_all():
    set_motor(m1_a, m1_b, 0)
    set_motor(m2_a, m2_b, 0)
    set_buzzer(0)

try:
    while True:
        dist_cm = read_ultrasonic_cm()
        color_label = read_color_label()
        is_black = reflect_adc.read_u16() >= 32768
        btn1_pressed = btn1.value() == 0
        btn2_pressed = btn2.value() == 0

${ruleBlocks.length > 0 ? ruleBlocks.join('\n\n') : '        pass'}

        time.sleep_ms(80)
except KeyboardInterrupt:
    stop_all()
`;
}
