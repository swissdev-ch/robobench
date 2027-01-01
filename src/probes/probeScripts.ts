import type { BoardProfile } from '../boards/types';

export const PROBE_START_MARKER = '__RB_BEGIN__';
export const PROBE_END_MARKER = '__RB_END__';

export function wrapFramedProbe(pythonBody: string): string {
  return `import json as _rb_json
def _rb_run():
${pythonBody
  .split('\n')
  .map((line) => `    ${line}`)
  .join('\n')}
print("${PROBE_START_MARKER}" + _rb_json.dumps(_rb_run()) + "${PROBE_END_MARKER}")
`;
}

export function buildReplPingProbe(): string {
  return wrapFramedProbe(`import time
return {"pong": True, "ticks_ms": time.ticks_ms()}`);
}

export function buildSystemInfoProbe(): string {
  return wrapFramedProbe(`import os, sys
u = os.uname()
impl = getattr(sys, "implementation", None)
impl_str = str(impl[0]) + " " + ".".join([str(x) for x in impl[1]]) if impl else "micropython"
return {
    "sysname": str(u[0]),
    "nodename": str(u[1]),
    "release": str(u[2]),
    "version": str(u[3]),
    "machine": str(u[4]),
    "implementation": impl_str,
}`);
}

export function buildI2CScanProbe(board: BoardProfile): string {
  // Always decode JSON string inside Python via _rb_json.loads() so JS booleans (true/false)
  // never cause NameError: name 'false' isn't defined in MicroPython!
  const busesJsonStringLiteral = JSON.stringify(
    JSON.stringify(
      board.i2cBuses.map((b) => ({
        id: b.id,
        sda: b.sda,
        scl: b.scl,
        soft: b.soft,
        freq: b.freq,
      }))
    )
  );

  return wrapFramedProbe(`from machine import Pin, SoftI2C
import time
buses = _rb_json.loads(${busesJsonStringLiteral})
found = []
skipped = []
probe_regs = (0x00, 0x0F, 0x75, 0x92, 0xC0, 0xD0)
for b in buses:
    try:
        # Real I2C buses require external pull-up resistors (~2.2k-10k) on both SDA and SCL.
        # On an unconnected Grove port or a port with a non-I2C device, SDA/SCL float or sit LOW,
        # which causes SoftI2C.scan() to falsely report all 112 addresses (0x08..0x77) as 0x00!
        # Guard Pin.PULL_DOWN because ESP8266 MicroPython does not expose Pin.PULL_DOWN.
        if hasattr(Pin, "PULL_DOWN"):
            p_sda = Pin(b["sda"], Pin.IN, Pin.PULL_DOWN)
            p_scl = Pin(b["scl"], Pin.IN, Pin.PULL_DOWN)
            time.sleep_ms(2)
            idle_ok = (p_sda.value() == 1 and p_scl.value() == 1)
            # Release pulldown before initializing SoftI2C
            Pin(b["sda"], Pin.IN)
            Pin(b["scl"], Pin.IN)
            if not idle_ok:
                skipped.append({"busId": b["id"], "reason": "no_pullups_or_low"})
                continue

        i2c = SoftI2C(sda=Pin(b["sda"]), scl=Pin(b["scl"]), freq=b["freq"], timeout=25000)
        addrs = [a for a in i2c.scan() if 0x08 <= a <= 0x77]
        # A stuck-low SDA line reports dozens of ghost addresses; discard faulted bus scans.
        if len(addrs) > 12:
            skipped.append({"busId": b["id"], "reason": "too_many_addrs", "count": len(addrs)})
            continue

        bus_devs = []
        all_zero_count = 0
        for a in addrs:
            who = {}
            non_zero = False
            for r in probe_regs:
                try:
                    v = i2c.readfrom_mem(a, r, 1)[0]
                    who["0x%02X" % r] = "0x%02X" % v
                    if v != 0 and v != 0xFF:
                        non_zero = True
                except Exception:
                    pass
            if not non_zero:
                all_zero_count += 1
            bus_devs.append({
                "busId": b["id"],
                "sda": b["sda"],
                "scl": b["scl"],
                "soft": b["soft"],
                "address": a,
                "whoAmI": who,
            })

        if len(bus_devs) >= 6 and all_zero_count == len(bus_devs):
            skipped.append({"busId": b["id"], "reason": "all_zero_ghosts", "count": len(bus_devs)})
            continue

        found.extend(bus_devs)
    except Exception:
        pass
return {"devices": found, "skipped": skipped}`);
}

export function buildSingleI2CRegProbe(sda: number, scl: number, address: number): string {
  return wrapFramedProbe(`from machine import Pin, SoftI2C
i2c = SoftI2C(sda=Pin(${sda}), scl=Pin(${scl}), freq=100000, timeout=25000)
regs = {}
for r in (0x00, 0x01, 0x02, 0x0F, 0x10, 0x75, 0x92, 0xC0, 0xD0, 0xE0):
    try:
        regs["0x%02X" % r] = "0x%02X" % i2c.readfrom_mem(${address}, r, 1)[0]
    except Exception:
        pass
return {"address": ${address}, "regs": regs}`);
}

export function buildFilesystemProbe(): string {
  return wrapFramedProbe(`import os
files = []
def inspect(path):
    try:
        st = os.stat(path)
        size = st[6]
        snippet = ""
        if path.endswith(".py") and size <= 16384:
            with open(path, "r") as f:
                snippet = f.read(1400)
        files.append({"path": path, "size": size, "snippet": snippet})
    except Exception:
        pass

for name in os.listdir():
    inspect(name)
    if name == "lib":
        try:
            for sub in os.listdir("lib"):
                inspect("lib/" + sub)
        except Exception:
            pass
return {"files": files}`);
}

export function buildReadFileProbe(path: string): string {
  return wrapFramedProbe(`import binascii
with open(${JSON.stringify(path)}, "rb") as _f:
    raw = _f.read(65536)
b64 = binascii.b2a_base64(raw).decode("utf-8").replace("\\n", "").replace("\\r", "")
return {"path": ${JSON.stringify(path)}, "b64": b64}`);
}

export function buildDeleteFileProbe(path: string): string {
  return wrapFramedProbe(`import os
os.remove(${JSON.stringify(path)})
return {"deleted": True, "path": ${JSON.stringify(path)}}`);
}

export function buildPinSampleProbe(board: BoardProfile): string {
  const adcJsonLit = JSON.stringify(JSON.stringify(board.adcPins));
  const buttonPins = board.buttons.map((b) => b.pin);
  const gpioList = Array.from(
    new Set([
      ...buttonPins,
      ...board.digitalPins.filter((p) => !board.adcPins.includes(p)),
    ])
  ).slice(0, 20);
  const gpioJsonLit = JSON.stringify(JSON.stringify(gpioList));
  return wrapFramedProbe(`from machine import Pin, ADC
samples = []
for p in _rb_json.loads(${adcJsonLit}):
    try:
        a = ADC(Pin(p)) if p != 0 else ADC(0)
        if hasattr(a, "atten") and hasattr(ADC, "ATTN_11DB"):
            a.atten(ADC.ATTN_11DB)
        val = a.read_u16() if hasattr(a, "read_u16") else int(a.read() * 64)
        samples.append({"pin": p, "mode": "ADC", "value": val})
    except Exception:
        pass
for p in _rb_json.loads(${gpioJsonLit}):
    try:
        val = Pin(p, Pin.IN).value()
        samples.append({"pin": p, "mode": "GPIO", "value": val})
    except Exception:
        pass
return {"samples": samples}`);
}

export interface LiveSensorProbeConfig {
  ultrasonic?: { trig: number; echo: number };
  veml6040?: { sda: number; scl: number; address: number };
  reflectance?: { adcPin: number };
  buttons: Array<{ id: string; pin: number }>;
}

export function buildLiveSensorReadProbe(cfg: LiveSensorProbeConfig): string {
  const cfgLit = JSON.stringify(JSON.stringify(cfg));
  return wrapFramedProbe(`from machine import Pin, ADC, SoftI2C, time_pulse_us
import time
cfg = _rb_json.loads(${cfgLit})
out = {"buttons": {}}

for b in cfg.get("buttons", []):
    try:
        out["buttons"][b["id"]] = (Pin(b["pin"], Pin.IN, Pin.PULL_UP).value() == 0)
    except Exception:
        pass

u = cfg.get("ultrasonic")
if u:
    def _measure_2pin(t_pin, e_pin):
        trig = Pin(t_pin, Pin.OUT, value=0)
        echo = Pin(e_pin, Pin.IN)
        time.sleep_ms(25)
        trig.value(1); time.sleep_us(12)
        trig.value(0)
        return time_pulse_us(echo, 1, 35000)

    def _measure_1pin(sig_pin):
        p = Pin(sig_pin, Pin.OUT, value=0)
        time.sleep_ms(25)
        p.value(1); time.sleep_us(12)
        p.value(0)
        p = Pin(sig_pin, Pin.IN)
        return time_pulse_us(p, 1, 35000)

    try:
        dur = _measure_2pin(u["trig"], u["echo"])
        if dur <= 0:
            time.sleep_ms(60)
            dur = _measure_2pin(u["echo"], u["trig"])
        if dur <= 0:
            time.sleep_ms(60)
            dur = _measure_1pin(u["echo"])
        if dur <= 0:
            time.sleep_ms(60)
            dur = _measure_1pin(u["trig"])
        out["ultrasonicCm"] = None if dur <= 0 else round((dur * 0.0343) / 2.0, 1)
    except Exception:
        out["ultrasonicCm"] = None

c = cfg.get("veml6040")
if c:
    try:
        i2c = SoftI2C(sda=Pin(c["sda"]), scl=Pin(c["scl"]), freq=100000, timeout=25000)
        addr = c["address"]
        i2c.writeto_mem(addr, 0x00, b'\\x00\\x00')
        time.sleep_ms(60)
        r = int.from_bytes(i2c.readfrom_mem(addr, 0x08, 2), 'little')
        g = int.from_bytes(i2c.readfrom_mem(addr, 0x09, 2), 'little')
        b = int.from_bytes(i2c.readfrom_mem(addr, 0x0A, 2), 'little')
        out["colorRaw"] = [r, g, b]
    except Exception:
        out["colorRaw"] = None

ref = cfg.get("reflectance")
if ref:
    try:
        a = ADC(Pin(ref["adcPin"])) if ref["adcPin"] != 0 else ADC(0)
        if hasattr(a, "atten") and hasattr(ADC, "ATTN_11DB"):
            a.atten(ADC.ATTN_11DB)
        out["reflectanceAdc"] = a.read_u16() if hasattr(a, "read_u16") else int(a.read() * 64)
    except Exception:
        out["reflectanceAdc"] = None

return out`);
}

export function buildMotorSafeZeroScript(board: BoardProfile): string {
  const lines: string[] = [
    'from machine import Pin, PWM',
    'def _rb_z(p):',
    '    try:',
    '        w = PWM(Pin(p))',
    '        w.duty_u16(0) if hasattr(w, "duty_u16") else w.duty(0)',
    '    except Exception: pass',
  ];
  for (const m of board.motors) {
    lines.push(`_rb_z(${m.pinA}); _rb_z(${m.pinB})`);
  }
  for (const s of board.servos) {
    lines.push(`_rb_z(${s.pin})`);
  }
  if (board.buzzer) {
    lines.push(`_rb_z(${board.buzzer.pin})`);
  }
  return lines.join('\n');
}

export function buildMotorSetScript(pinA: number, pinB: number, speedPct: number, freq = 1000): string {
  const clamped = Math.max(-100, Math.min(100, Math.round(speedPct)));
  const duty16 = Math.round((Math.abs(clamped) / 100) * 65535);
  const duty10 = Math.round((Math.abs(clamped) / 100) * 1023);
  return `from machine import Pin, PWM
def _sd(w, d16, d10):
    w.duty_u16(d16) if hasattr(w, "duty_u16") else w.duty(d10)
_pa = PWM(Pin(${pinA})); _pa.freq(${freq})
_pb = PWM(Pin(${pinB})); _pb.freq(${freq})
if ${clamped} > 0:
    _sd(_pa, ${duty16}, ${duty10}); _sd(_pb, 0, 0)
elif ${clamped} < 0:
    _sd(_pa, 0, 0); _sd(_pb, ${duty16}, ${duty10})
else:
    _sd(_pa, 0, 0); _sd(_pb, 0, 0)`;
}

export function buildMotorPulseVerifyScript(pinA: number, pinB: number, freq = 1000): string {
  return `from machine import Pin, PWM
import time
def _sd(w, d16, d10):
    w.duty_u16(d16) if hasattr(w, "duty_u16") else w.duty(d10)
_pa = PWM(Pin(${pinA})); _pa.freq(${freq})
_pb = PWM(Pin(${pinB})); _pb.freq(${freq})
_sd(_pa, 29000, 460); _sd(_pb, 0, 0)
time.sleep_ms(320)
_sd(_pa, 0, 0); _sd(_pb, 0, 0)`;
}

export function buildServoSetScript(pin: number, angle: number): string {
  const clamped = Math.max(0, Math.min(180, Math.round(angle)));
  const duty16 = Math.round(1638 + (clamped / 180) * (8192 - 1638));
  const duty10 = Math.round(26 + (clamped / 180) * (128 - 26));
  return `from machine import Pin, PWM
_sv = PWM(Pin(${pin})); _sv.freq(50)
_sv.duty_u16(${duty16}) if hasattr(_sv, "duty_u16") else _sv.duty(${duty10})`;
}

export function buildServoSweepVerifyScript(pin: number): string {
  return `from machine import Pin, PWM
import time
_sv = PWM(Pin(${pin})); _sv.freq(50)
for _ang in (75, 115, 90):
    if hasattr(_sv, "duty_u16"):
        _sv.duty_u16(int(1638 + (_ang / 180.0) * (8192 - 1638)))
    else:
        _sv.duty(int(26 + (_ang / 180.0) * (128 - 26)))
    time.sleep_ms(260)`;
}

export function buildBuzzerBeepScript(pin: number, freq = 1760, ms = 140): string {
  return `from machine import Pin, PWM
import sys, time
_bz = PWM(Pin(${pin}))
_f = min(${freq}, 1000) if getattr(sys, "platform", "") == "esp8266" else ${freq}
_bz.freq(_f)
_bz.duty_u16(24000) if hasattr(_bz, "duty_u16") else _bz.duty(512)
time.sleep_ms(${ms})
_bz.duty_u16(0) if hasattr(_bz, "duty_u16") else _bz.duty(0)`;
}

export function buildNeoPixelSetScript(pin: number, count: number, r: number, g: number, b: number): string {
  return `from machine import Pin
import neopixel
_np = neopixel.NeoPixel(Pin(${pin}), ${count})
for _i in range(${count}):
    _np[_i] = (${r}, ${g}, ${b})
_np.write()`;
}

export function parsePythonHints(snippet: string): { imports: string[]; pinHints: number[] } {
  const imports = new Set<string>();
  const pinHints = new Set<number>();

  const importRegex = /^[ \t]*(?:from[ \t]+([\w.]+)[ \t]+import|import[ \t]+([\w., \t]+))/gm;
  let match: RegExpExecArray | null;
  while ((match = importRegex.exec(snippet)) !== null) {
    if (match[1]) {
      imports.add(match[1].trim());
    } else if (match[2]) {
      for (const part of match[2].split(',')) {
        const clean = part.trim().split(/[ \t]+as[ \t]+/)[0]?.trim();
        if (clean) imports.add(clean);
      }
    }
  }

  const pinRegex = /(?:Pin\(\s*(\d+)|_PIN\w*\s*=\s*(\d+)|GP(\d+))/g;
  while ((match = pinRegex.exec(snippet)) !== null) {
    const raw = match[1] ?? match[2] ?? match[3];
    if (raw) {
      const n = Number(raw);
      if (Number.isInteger(n) && n >= 0 && n <= 48) {
        pinHints.add(n);
      }
    }
  }

  return {
    imports: Array.from(imports),
    pinHints: Array.from(pinHints).sort((a, b) => a - b),
  };
}
