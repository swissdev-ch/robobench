export interface I2CKnownSignature {
  addresses: number[];
  name: string;
  category: 'Color' | 'IMU' | 'ToF / Distance' | 'Display' | 'Environment' | 'PWM / Power' | 'ADC' | 'Light';
  whoAmIReg?: number;
  whoAmIExpected?: number[];
  driverTemplate: string;
}

export const I2C_KNOWN_REGISTRY: I2CKnownSignature[] = [
  {
    addresses: [0x10],
    name: 'VEML6040 RGBW Color Sensor',
    category: 'Color',
    driverTemplate: `from machine import Pin, SoftI2C
import time

i2c = SoftI2C(sda=Pin({SDA}), scl=Pin({SCL}), freq=100000)
ADDR = 0x10
# Enable continuous 40ms integration
i2c.writeto_mem(ADDR, 0x00, bytes([0x00, 0x00]))

def read_rgbw():
    r = int.from_bytes(i2c.readfrom_mem(ADDR, 0x08, 2), 'little')
    g = int.from_bytes(i2c.readfrom_mem(ADDR, 0x09, 2), 'little')
    b = int.from_bytes(i2c.readfrom_mem(ADDR, 0x0A, 2), 'little')
    w = int.from_bytes(i2c.readfrom_mem(ADDR, 0x0B, 2), 'little')
    return r, g, b, w

print('VEML6040 RGBW:', read_rgbw())`,
  },
  {
    addresses: [0x29],
    name: 'VL53L0X ToF / TCS34725 Color',
    category: 'ToF / Distance',
    whoAmIReg: 0xc0,
    whoAmIExpected: [0xee],
    driverTemplate: `from machine import Pin, SoftI2C
i2c = SoftI2C(sda=Pin({SDA}), scl=Pin({SCL}), freq=100000)
print('VL53L0X Model ID (0xC0):', hex(i2c.readfrom_mem(0x29, 0xC0, 1)[0]))`,
  },
  {
    addresses: [0x3c, 0x3d],
    name: 'SSD1306 / SH1106 OLED Display',
    category: 'Display',
    driverTemplate: `from machine import Pin, SoftI2C
i2c = SoftI2C(sda=Pin({SDA}), scl=Pin({SCL}), freq=400000)
print('OLED detected at', [hex(a) for a in i2c.scan()])`,
  },
  {
    addresses: [0x68, 0x69],
    name: 'MPU6050 / ICM-20948 6-DoF IMU',
    category: 'IMU',
    whoAmIReg: 0x75,
    whoAmIExpected: [0x68, 0x70, 0x71],
    driverTemplate: `from machine import Pin, SoftI2C
i2c = SoftI2C(sda=Pin({SDA}), scl=Pin({SCL}), freq=100000)
ADDR = {ADDR}
i2c.writeto_mem(ADDR, 0x6B, b'\\x00')  # Wake up
who = i2c.readfrom_mem(ADDR, 0x75, 1)[0]
print('IMU WHO_AM_I:', hex(who))`,
  },
  {
    addresses: [0x76, 0x77],
    name: 'BME280 / BMP280 Barometer',
    category: 'Environment',
    whoAmIReg: 0xd0,
    whoAmIExpected: [0x60, 0x58],
    driverTemplate: `from machine import Pin, SoftI2C
i2c = SoftI2C(sda=Pin({SDA}), scl=Pin({SCL}), freq=100000)
chip_id = i2c.readfrom_mem({ADDR}, 0xD0, 1)[0]
print('BME/BMP280 Chip ID:', hex(chip_id))`,
  },
  {
    addresses: [0x40],
    name: 'PCA9685 PWM / INA219 Current Sensor',
    category: 'PWM / Power',
    driverTemplate: `from machine import Pin, SoftI2C
i2c = SoftI2C(sda=Pin({SDA}), scl=Pin({SCL}), freq=100000)
print('0x40 reg 0x00:', i2c.readfrom_mem(0x40, 0x00, 2))`,
  },
  {
    addresses: [0x48, 0x49, 0x4a, 0x4b],
    name: 'ADS1115 16-bit ADC / TMP102',
    category: 'ADC',
    driverTemplate: `from machine import Pin, SoftI2C
i2c = SoftI2C(sda=Pin({SDA}), scl=Pin({SCL}), freq=100000)
print('ADC/Temp @ {ADDR} reg 0x00:', i2c.readfrom_mem({ADDR}, 0x00, 2))`,
  },
  {
    addresses: [0x23, 0x5c],
    name: 'BH1750 Ambient Light Sensor',
    category: 'Light',
    driverTemplate: `from machine import Pin, SoftI2C
i2c = SoftI2C(sda=Pin({SDA}), scl=Pin({SCL}), freq=100000)
print('BH1750 ready at {ADDR}')`,
  },
  {
    addresses: [0x39],
    name: 'APDS9960 Gesture / Color Sensor',
    category: 'Color',
    whoAmIReg: 0x92,
    whoAmIExpected: [0xab],
    driverTemplate: `from machine import Pin, SoftI2C
i2c = SoftI2C(sda=Pin({SDA}), scl=Pin({SCL}), freq=100000)
print('APDS9960 ID:', hex(i2c.readfrom_mem(0x39, 0x92, 1)[0]))`,
  },
];

export function matchKnownI2CDevice(
  address: number,
  sda: number,
  scl: number,
  whoAmI?: Record<string, string>
): { knownName: string | null; category: string; driverSnippet: string; whoAmIMatched: boolean | null } {
  const hexAddr = `0x${address.toString(16).toUpperCase().padStart(2, '0')}`;
  const matches = I2C_KNOWN_REGISTRY.filter((entry) => entry.addresses.includes(address));

  if (matches.length > 0) {
    let best = matches[0]!;
    let whoAmIMatched: boolean | null = null;
    if (whoAmI) {
      const exact = matches.find((m) => {
        if (m.whoAmIReg === undefined || !m.whoAmIExpected) return false;
        const regHex = `0x${m.whoAmIReg.toString(16).toUpperCase().padStart(2, '0')}`;
        const raw = whoAmI[regHex];
        if (!raw) return false;
        const parsed = parseInt(raw, 16);
        return m.whoAmIExpected.includes(parsed);
      });
      if (exact) {
        best = exact;
        whoAmIMatched = true;
      } else if (best.whoAmIReg !== undefined && best.whoAmIExpected) {
        const regHex = `0x${best.whoAmIReg.toString(16).toUpperCase().padStart(2, '0')}`;
        const raw = whoAmI[regHex];
        if (raw !== undefined) {
          whoAmIMatched = best.whoAmIExpected.includes(parseInt(raw, 16));
        }
      }
    }

    return {
      knownName: best.name,
      category: best.category,
      whoAmIMatched,
      driverSnippet: best.driverTemplate
        .replaceAll('{SDA}', String(sda))
        .replaceAll('{SCL}', String(scl))
        .replaceAll('{ADDR}', hexAddr),
    };
  }

  return {
    knownName: null,
    category: 'Unknown',
    whoAmIMatched: null,
    driverSnippet: `# Safe diagnostic probe for unknown I2C device @ ${hexAddr}
from machine import Pin, SoftI2C

i2c = SoftI2C(sda=Pin(${sda}), scl=Pin(${scl}), freq=100000)
ADDR = ${hexAddr}
for reg in (0x00, 0x01, 0x0F, 0x75, 0xD0):
    try:
        val = i2c.readfrom_mem(ADDR, reg, 1)[0]
        print(f"reg 0x{reg:02X} = 0x{val:02X}")
    except Exception as e:
        print(f"reg 0x{reg:02X} err: {e}")`,
  };
}
