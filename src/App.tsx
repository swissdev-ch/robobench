import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Blocks,
  Code2,
  Compass,
  Cpu,
  Layers,
  Radar,
  Workflow,
  Wrench,
} from 'lucide-react';
import {
  compileBlocksToMicroPython,
  createWroPresetBlocks,
  runBlocksInSimulator,
  type ScratchBlock,
} from './blocks/blockEngine';
import {
  adaptScriptToPortsWithByok,
  analyzeWiringPhotoWithByok,
  createDemoWiringDraft,
  suggestDriverWithByok,
  type RoboBenchDebugContext,
} from './ai/byokClient';
import {
  AI_PROVIDER_PRESETS,
  clearByokKey,
  loadByokSettings,
  saveByokSettings,
  type ByokSettings,
} from './ai/providers';
import { getAllBoards, loadCustomBoards, saveCustomBoards } from './boards/boardStore';
import { createAutoDiscoveredProfile } from './boards/genericPicoProfile';
import { ROBO_PICO_PROFILE } from './boards/roboPicoProfile';
import type {
  BoardProfile,
  BoardSystemInfo,
  DraftPinAssignment,
  InspectedFileInfo,
  PinDeltaSample,
  ProbedI2CDevice,
  VerificationState,
  WiringDraftMapping,
} from './boards/types';
import { BoardDiagram } from './components/BoardDiagram';
import { BoardManagerModal } from './components/BoardManagerModal';
import { BottomBar } from './components/BottomBar';
import { ByokDrawer } from './components/ByokDrawer';
import { CodeStage } from './components/CodeStage';
import { ConnectionTroubleshooterModal } from './components/ConnectionTroubleshooterModal';
import { EntryGate } from './components/EntryGate';
import { HelpDebugStage } from './components/HelpDebugStage';
import { LegalModal, type LegalModalKind } from './components/LegalModal';
import { OverviewContent } from './components/OverviewContent';
import { PortRail, type BuiltinSensorId } from './components/PortRail';
import { RealisticPartStage } from './components/RealisticPartStage';
import { RulesDrawer } from './components/RulesDrawer';
import { ScanAndAiStage } from './components/ScanAndAiStage';
import { ScratchBlocksStage } from './components/ScratchBlocksStage';
import { TopBar } from './components/TopBar';
import { VirtualBenchStrip } from './components/VirtualBenchStrip';
import { useI18n } from './i18n';
import {
  DEFAULT_WRO_RULES,
  evaluateRuleCondition,
  generateMicroPythonFromRules,
  type AutomationRule,
  type RuleAction,
} from './rules/ruleEngine';
import { SimulatedPicoTransport } from './serial/simulatedTransport';
import {
  checkWebSerialCapability,
  type ConnectionState,
  type ConsoleEntry,
  type LiveTelemetry,
  type MicroPythonTransport,
  type RawPinSample,
  type SimScenarioId,
} from './serial/types';
import {
  classifySerialError,
  WebSerialTransport,
  type ClassifiedSerialError,
} from './serial/webSerialTransport';

type StageTab = 'hardware' | 'scan' | 'code' | 'help' | 'overview';
type HardwareViewMode = 'parts' | 'schematic';
type CodeViewMode = 'blocks' | 'python';

const ENTRY_STORAGE_KEY = 'robobench_entered_v1';

const EMPTY_REAL_TELEMETRY: LiveTelemetry = {
  ultrasonicCm: -1,
  colorRgb: [0, 0, 0],
  colorLabel: 'neutral',
  reflectanceAdc: -1,
  reflectanceIsBlack: false,
  buttons: { BTN1: false, BTN2: false },
  motors: { M1: 0, M2: 0 },
  servos: { S1: 90, S2: 90, S3: 90, S4: 90 },
  neopixel: [0, 0, 0],
  buzzerActive: false,
  buzzerFreq: 0,
};

function classifyRawColor(raw: [number, number, number]): {
  rgb: [number, number, number];
  label: 'blue' | 'red' | 'green' | 'neutral';
} {
  const [r, g, b] = raw;
  const maxVal = Math.max(1, r, g, b, 400);
  const scale = 255 / maxVal;
  const rgb: [number, number, number] = [
    Math.min(255, Math.round(r * scale)),
    Math.min(255, Math.round(g * scale)),
    Math.min(255, Math.round(b * scale)),
  ];
  let label: 'blue' | 'red' | 'green' | 'neutral' = 'neutral';
  if (b > 350 && b > r * 1.25 && b > g * 1.2) label = 'blue';
  else if (r > 350 && r > g * 1.25 && r > b * 1.25) label = 'red';
  else if (g > 350 && g > r * 1.2 && g > b * 1.2) label = 'green';
  return { rgb, label };
}

function nowTimestamp(): string {
  return new Date().toTimeString().slice(0, 8);
}

function readHasEntered(): boolean {
  try {
    return window.localStorage.getItem(ENTRY_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export const App: React.FC = () => {
  const { locale, t } = useI18n();
  const serialCapability = useMemo(() => checkWebSerialCapability(), []);
  const webSerialAllowed = serialCapability.supported && serialCapability.secureContext;

  // First-Visit Entry Gate
  const [enteredWorkbench, setEnteredWorkbench] = useState<boolean>(() => readHasEntered());

  // Board Profiles
  const [customBoards, setCustomBoards] = useState<BoardProfile[]>(() => loadCustomBoards());
  const [autoGenericBoard, setAutoGenericBoard] = useState<BoardProfile | undefined>(undefined);
  const boards = useMemo(
    () => getAllBoards(customBoards, autoGenericBoard),
    [customBoards, autoGenericBoard]
  );
  const [activeBoardId, setActiveBoardId] = useState<string>(ROBO_PICO_PROFILE.id);
  const activeBoard = useMemo(
    () => boards.find((b) => b.id === activeBoardId) ?? ROBO_PICO_PROFILE,
    [boards, activeBoardId]
  );

  // Calm Navigation & Collapsible Drawers (collapsed by default for breathing room)
  const [stageTab, setStageTab] = useState<StageTab>('hardware');
  const [hardwareView, setHardwareView] = useState<HardwareViewMode>('parts');
  const [codeView, setCodeView] = useState<CodeViewMode>('blocks');
  const [selectedPartId, setSelectedPartId] = useState<string>('M1');
  const [rulesDrawerOpen, setRulesDrawerOpen] = useState<boolean>(false);
  const [consoleOpen, setConsoleOpen] = useState<boolean>(false);
  const [troubleshooterOpen, setTroubleshooterOpen] = useState<boolean>(false);
  const [lastSerialError, setLastSerialError] = useState<ClassifiedSerialError | null>(null);

  // Connection & Transport
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const [simScenario, setSimScenario] = useState<SimScenarioId>('robo-pico-wro');
  const [simRulesRunning, setSimRulesRunning] = useState(false);
  const transportRef = useRef<MicroPythonTransport | null>(null);
  const simTransportRef = useRef<SimulatedPicoTransport | null>(null);

  // Telemetry, Real Detected Sensors & Verification State
  const [telemetry, setTelemetry] = useState<LiveTelemetry>(EMPTY_REAL_TELEMETRY);
  const [detectedSensorIds, setDetectedSensorIds] = useState<BuiltinSensorId[]>([]);
  const [sensorPolling, setSensorPolling] = useState(false);
  const [verificationMap, setVerificationMap] = useState<Record<string, VerificationState>>({});

  // Stage 1 Auto-Scan State
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [lastAiError, setLastAiError] = useState<string | null>(null);
  const [systemInfo, setSystemInfo] = useState<BoardSystemInfo | null>(null);
  const [i2cDevices, setI2cDevices] = useState<ProbedI2CDevice[]>([]);
  const [inspectedFiles, setInspectedFiles] = useState<InspectedFileInfo[]>([]);
  const [baselineSamples, setBaselineSamples] = useState<RawPinSample[] | null>(null);
  const [deltaSamples, setDeltaSamples] = useState<PinDeltaSample[]>([]);

  // Stage 2 Photo / Draft State
  const [wiringDraft, setWiringDraft] = useState<WiringDraftMapping | null>(null);
  const [appliedDraftItems, setAppliedDraftItems] = useState<DraftPinAssignment[]>([]);
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Scratch Blocks, Rules & MicroPython Code Sync
  const [blocks, setBlocks] = useState<ScratchBlock[]>(() => createWroPresetBlocks());
  const [codeSource, setCodeSource] = useState<'blocks' | 'rules'>('blocks');
  const [isRunningBlocks, setIsRunningBlocks] = useState(false);
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const blockAbortRef = useRef<AbortController | null>(null);

  const [rules, setRules] = useState<AutomationRule[]>(DEFAULT_WRO_RULES);
  const [detached, setDetached] = useState(false);
  const [manualCode, setManualCode] = useState(() =>
    compileBlocksToMicroPython(createWroPresetBlocks(), ROBO_PICO_PROFILE)
  );
  const [isAiBusy, setIsAiBusy] = useState(false);

  const generatedCode = useMemo(
    () =>
      codeSource === 'blocks'
        ? compileBlocksToMicroPython(blocks, activeBoard)
        : generateMicroPythonFromRules(rules, activeBoard),
    [codeSource, blocks, rules, activeBoard]
  );
  const activeCode = detached ? manualCode : generatedCode;

  // Console
  const [consoleEntries, setConsoleEntries] = useState<ConsoleEntry[]>([
    {
      id: 'init-1',
      ts: nowTimestamp(),
      kind: 'sys',
      text: 'RoboBench ready. Connect via Web Serial or enable Simulated Mode.',
    },
  ]);

  // Drawers & Modals
  const [byokSettings, setByokSettings] = useState<ByokSettings>(() => loadByokSettings());
  const [byokOpen, setByokOpen] = useState(false);
  const [boardManagerOpen, setBoardManagerOpen] = useState(false);
  const [legalModal, setLegalModal] = useState<LegalModalKind>(null);

  const isActive = connectionState === 'connected' || connectionState === 'simulated';
  const hasByokReady = useMemo(() => {
    const preset = AI_PROVIDER_PRESETS[byokSettings.provider];
    return !preset.requiresKey || byokSettings.apiKey.trim().length > 0;
  }, [byokSettings]);

  const appendConsole = useCallback((entry: Omit<ConsoleEntry, 'id' | 'ts'>) => {
    setConsoleEntries((prev) => [
      ...prev.slice(-240),
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ts: nowTimestamp(),
        ...entry,
      },
    ]);
  }, []);

  const stopRunningBlocks = useCallback(() => {
    blockAbortRef.current?.abort();
    blockAbortRef.current = null;
    setIsRunningBlocks(false);
    setActiveBlockId(null);
  }, []);

  const teardownTransport = useCallback(async () => {
    stopRunningBlocks();
    setSimRulesRunning(false);
    setSensorPolling(false);
    const current = transportRef.current;
    transportRef.current = null;
    simTransportRef.current = null;
    if (current) {
      await current.disconnect();
    }
    setConnectionState('disconnected');
  }, [stopRunningBlocks]);

  const handleToggleSimulate = useCallback(async () => {
    if (connectionState === 'simulated') {
      await teardownTransport();
      return;
    }
    await teardownTransport();
    const sim = new SimulatedPicoTransport(
      {
        onConsole: appendConsole,
        onDisconnect: () => {
          transportRef.current = null;
          simTransportRef.current = null;
          setConnectionState('disconnected');
        },
        onTelemetry: setTelemetry,
      },
      simScenario
    );
    await sim.connect();
    transportRef.current = sim;
    simTransportRef.current = sim;
    setConnectionState('simulated');
  }, [connectionState, teardownTransport, appendConsole, simScenario]);

  const handleOpenFromEntry = async (startSimulated = false) => {
    try {
      window.localStorage.setItem(ENTRY_STORAGE_KEY, '1');
    } catch {
      // Ignore
    }
    setEnteredWorkbench(true);
    setStageTab('hardware');
    if (startSimulated && connectionState !== 'simulated') {
      await handleToggleSimulate();
    }
  };

  const handleConnectSerial = async () => {
    try {
      setLastSerialError(null);
      setScanError(null);
      await teardownTransport();
      // Reset to clean real-hardware state (zero fake simulated sensors)
      setTelemetry(EMPTY_REAL_TELEMETRY);
      setDetectedSensorIds([]);
      setI2cDevices([]);
      setSystemInfo(null);
      setConnectionState('connecting');
      const transport = new WebSerialTransport({
        onConsole: appendConsole,
        onDisconnect: () => {
          transportRef.current = null;
          setSensorPolling(false);
          setConnectionState('disconnected');
        },
      });
      await transport.connect(activeBoard);
      transportRef.current = transport;
      setConnectionState('connected');
    } catch (err) {
      setConnectionState('disconnected');
      const classified = classifySerialError(err);
      if (classified.code !== 'cancelled') {
        setLastSerialError(classified);
        appendConsole({
          kind: 'err',
          text: `USB Connect error (${classified.code}): ${classified.rawMessage}`,
        });
      }
    }
  };

  const handleChangeSimScenario = (next: SimScenarioId) => {
    setSimScenario(next);
    simTransportRef.current?.setScenario(next);
    setActiveBoardId(next === 'generic-rp2040' ? 'generic-micropython-rp2040' : ROBO_PICO_PROFILE.id);
    appendConsole({ kind: 'sys', text: `Switched virtual scenario -> ${next}` });
  };

  const applyRuleActionInSim = useCallback(
    (action: RuleAction, sim: SimulatedPicoTransport) => {
      switch (action.target) {
        case 'M1':
          void sim.setMotor('M1', 8, 9, Number(action.value) || 0);
          break;
        case 'M2':
          void sim.setMotor('M2', 10, 11, Number(action.value) || 0);
          break;
        case 'S4':
          void sim.setServo('S4', 15, Number(action.value) || 90);
          break;
        case 'S1':
          void sim.setServo('S1', 12, Number(action.value) || 90);
          break;
        case 'NEOPIXEL': {
          const map: Record<string, [number, number, number]> = {
            blue: [0, 60, 180],
            red: [160, 20, 20],
            green: [0, 140, 40],
            off: [0, 0, 0],
          };
          void sim.setNeoPixel(18, 2, map[action.value] ?? [0, 0, 0]);
          break;
        }
        case 'BUZZER': {
          const hz = Number(action.value) || 0;
          if (hz > 0) void sim.beepBuzzer(22, hz, 120);
          break;
        }
        case 'NONE':
          break;
      }
    },
    []
  );

  useEffect(() => {
    if (!simRulesRunning || connectionState !== 'simulated' || !simTransportRef.current) return;
    const sim = simTransportRef.current;
    const tick = () => {
      const snap = sim.getTelemetry();
      for (const rule of rules) {
        if (!rule.enabled) continue;
        const matched = evaluateRuleCondition(rule, snap);
        applyRuleActionInSim(matched ? rule.thenAction : rule.elseAction, sim);
      }
    };
    tick();
    const timer = window.setInterval(tick, 220);
    return () => window.clearInterval(timer);
  }, [simRulesRunning, connectionState, rules, applyRuleActionInSim]);

  const handleReadLiveSensors = useCallback(
    async (overrideIds?: BuiltinSensorId[], overrideI2C?: ProbedI2CDevice[]) => {
      const tr = transportRef.current;
      if (!tr) return;
      const activeIds =
        connectionState === 'simulated'
          ? (['sensor-ultra', 'sensor-color', 'sensor-reflect'] as BuiltinSensorId[])
          : (overrideIds ?? detectedSensorIds);
      const devices = overrideI2C ?? i2cDevices;
      const colorDev = devices.find((d) => d.address === 0x10);
      const softBus = activeBoard.i2cBuses.find((b) => b.soft) ?? activeBoard.i2cBuses[0];

      try {
        const readout = await tr.readLiveSensors({
          ultrasonic: activeIds.includes('sensor-ultra') ? { trig: 3, echo: 2 } : undefined,
          veml6040: activeIds.includes('sensor-color')
            ? {
                sda: colorDev?.sda ?? softBus?.sda ?? 6,
                scl: colorDev?.scl ?? softBus?.scl ?? 26,
                address: 0x10,
              }
            : undefined,
          reflectance: activeIds.includes('sensor-reflect')
            ? { adcPin: activeBoard.adcPins.includes(27) ? 27 : (activeBoard.adcPins[0] ?? 26) }
            : undefined,
          buttons: activeBoard.buttons.map((b) => ({ id: b.id, pin: b.pin })),
        });

        setTelemetry((prev) => {
          const next = { ...prev, buttons: { ...prev.buttons, ...readout.buttons } };
          if (readout.ultrasonicCm !== undefined) {
            next.ultrasonicCm = readout.ultrasonicCm === null ? -1 : readout.ultrasonicCm;
          }
          if (readout.colorRaw) {
            const c = classifyRawColor(readout.colorRaw);
            next.colorRgb = c.rgb;
            next.colorLabel = c.label;
          }
          if (readout.reflectanceAdc !== undefined) {
            next.reflectanceAdc = readout.reflectanceAdc === null ? -1 : readout.reflectanceAdc;
            next.reflectanceIsBlack = next.reflectanceAdc >= 32768;
          }
          return next;
        });
      } catch (err) {
        appendConsole({
          kind: 'err',
          text: `Sensor read error: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    },
    [activeBoard, appendConsole, connectionState, detectedSensorIds, i2cDevices]
  );

  // Live 1 Hz real-hardware sensor polling when toggled on
  useEffect(() => {
    if (!sensorPolling || connectionState !== 'connected') return;
    void handleReadLiveSensors();
    const timer = window.setInterval(() => {
      void handleReadLiveSensors();
    }, 1100);
    return () => window.clearInterval(timer);
  }, [sensorPolling, connectionState, handleReadLiveSensors]);

  // Stage 1 Scan
  const handleRunFullScan = async () => {
    const tr = transportRef.current;
    if (!tr) return;
    setIsScanning(true);
    setScanError(null);
    setStageTab('scan');
    try {
      const [info, devices, files] = await Promise.all([
        tr.readSystemInfo(),
        tr.scanI2C(activeBoard),
        tr.inspectFilesystem(),
      ]);
      setSystemInfo(info);
      setI2cDevices(devices);
      setInspectedFiles(files);
      setAutoGenericBoard(createAutoDiscoveredProfile(info));

      // Infer only actually present/configured sensors (no fake sensors!)
      const nextSensors = new Set<BuiltinSensorId>(detectedSensorIds);
      const allCode = files.map((f) => f.snippet).join('\n').toUpperCase();

      if (devices.some((d) => d.address === 0x10)) {
        nextSensors.add('sensor-color');
        setVerificationMap((prev) => ({ ...prev, 'sensor-color': 'confirmed' }));
      }
      if (allCode.includes('ULTRASONIC') || allCode.includes('TIME_PULSE_US')) {
        nextSensors.add('sensor-ultra');
      }
      if (allCode.includes('REFLECT') || allCode.includes('ADC(PIN(27')) {
        nextSensors.add('sensor-reflect');
      }
      const nextList = Array.from(nextSensors);
      setDetectedSensorIds(nextList);

      appendConsole({
        kind: 'sys',
        text: `Stage 1 scan complete: ${info.machine}, ${devices.length} I2C device(s), ${files.length} file(s), ${nextList.length} sensor(s).`,
      });

      if (nextList.length > 0 || activeBoard.buttons.length > 0) {
        await handleReadLiveSensors(nextList, devices);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setScanError(`Scan failed: ${msg}`);
      appendConsole({ kind: 'err', text: `Scan failed: ${msg}` });
    } finally {
      setIsScanning(false);
    }
  };

  const handleInspectFiles = async () => {
    const tr = transportRef.current;
    if (!tr) return;
    setIsScanning(true);
    setStageTab('scan');
    try {
      const files = await tr.inspectFilesystem();
      setInspectedFiles(files);
      appendConsole({ kind: 'sys', text: `Inspected ${files.length} file(s) on board.` });
    } catch (err) {
      appendConsole({
        kind: 'err',
        text: `File inspect failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handleProbeI2CRegs = async (device: ProbedI2CDevice) => {
    const tr = transportRef.current;
    if (!tr) return;
    try {
      const regs = await tr.probeI2CRegisters(device.sda, device.scl, device.address);
      setI2cDevices((prev) =>
        prev.map((d) =>
          d.busId === device.busId && d.address === device.address ? { ...d, whoAmI: regs } : d
        )
      );
      appendConsole({ kind: 'sys', text: `Regs @ ${device.hexAddress}: ${JSON.stringify(regs)}` });
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    }
  };

  const handleSuggestDriver = async (device: ProbedI2CDevice) => {
    setStageTab('code');
    if (hasByokReady) {
      setIsAiBusy(true);
      try {
        const snippet = await suggestDriverWithByok(byokSettings, device, activeBoard);
        setDetached(true);
        setManualCode(snippet);
        appendConsole({ kind: 'sys', text: `BYOK AI generated driver for ${device.hexAddress}.` });
        return;
      } catch (err) {
        appendConsole({
          kind: 'err',
          text: `BYOK assist failed (using template): ${err instanceof Error ? err.message : String(err)}`,
        });
      } finally {
        setIsAiBusy(false);
      }
    }
    if (device.suggestedDriver) {
      setDetached(true);
      setManualCode(device.suggestedDriver);
      appendConsole({ kind: 'sys', text: `Inserted probe template for ${device.hexAddress}.` });
    }
  };

  const handleCaptureBaseline = async () => {
    const tr = transportRef.current;
    if (!tr) return;
    try {
      const samples = await tr.samplePins(activeBoard);
      setBaselineSamples(samples);
      setDeltaSamples(
        samples.map((s) => ({
          pin: s.pin,
          mode: s.mode,
          baseline: s.value,
          current: s.value,
          delta: 0,
          reacting: false,
        }))
      );
      appendConsole({ kind: 'sys', text: `Baseline captured across ${samples.length} pins.` });
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    }
  };

  const handleSampleDelta = async () => {
    const tr = transportRef.current;
    if (!tr || !baselineSamples) return;
    try {
      const current = await tr.samplePins(activeBoard);
      const merged: PinDeltaSample[] = current.map((cur) => {
        const base = baselineSamples.find((b) => b.pin === cur.pin && b.mode === cur.mode);
        const baseVal = base ? base.value : cur.value;
        const delta = cur.value - baseVal;
        const reacting = cur.mode === 'ADC' ? Math.abs(delta) >= 2500 : delta !== 0;
        return { pin: cur.pin, mode: cur.mode, baseline: baseVal, current: cur.value, delta, reacting };
      });
      merged.sort((a, b) => Number(b.reacting) - Number(a.reacting));
      setDeltaSamples(merged);
      const hit = merged.filter((m) => m.reacting).map((m) => `GP${m.pin}`);
      appendConsole({
        kind: 'sys',
        text: hit.length > 0 ? `Activity delta on: ${hit.join(', ')}` : 'No GPIO/ADC delta detected.',
      });
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    }
  };

  // Actuators
  const handleSetMotor = async (motorId: string, speedPct: number) => {
    const m = activeBoard.motors.find((x) => x.id === motorId);
    const tr = transportRef.current;
    if (!m || !tr) return;
    setTelemetry((prev) => ({ ...prev, motors: { ...prev.motors, [motorId]: speedPct } }));
    try {
      await tr.setMotor(motorId, m.pinA, m.pinB, speedPct, m.pwmFreq);
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    }
  };

  const handlePulseMotor = async (motorId: string) => {
    const m = activeBoard.motors.find((x) => x.id === motorId);
    const tr = transportRef.current;
    if (!m || !tr) return;
    try {
      await tr.pulseMotorVerify(motorId, m.pinA, m.pinB, m.pwmFreq);
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    }
  };

  const handleSetServo = async (servoId: string, angle: number) => {
    const s = activeBoard.servos.find((x) => x.id === servoId);
    const tr = transportRef.current;
    if (!s || !tr) return;
    setTelemetry((prev) => ({ ...prev, servos: { ...prev.servos, [servoId]: angle } }));
    try {
      await tr.setServo(servoId, s.pin, angle);
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    }
  };

  const handleSweepServo = async (servoId: string) => {
    const s = activeBoard.servos.find((x) => x.id === servoId);
    const tr = transportRef.current;
    if (!s || !tr) return;
    try {
      await tr.sweepServoVerify(servoId, s.pin);
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    }
  };

  const handleEmergencyStop = async () => {
    stopRunningBlocks();
    setSimRulesRunning(false);
    const tr = transportRef.current;
    if (!tr) return;
    try {
      await tr.emergencyStop(activeBoard);
      setTelemetry((prev) => ({
        ...prev,
        motors: Object.fromEntries(Object.keys(prev.motors).map((k) => [k, 0])),
        buzzerActive: false,
      }));
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    }
  };

  const handleRunBlocks = async () => {
    stopRunningBlocks();
    const tr = transportRef.current;
    if (!tr) return;

    if (connectionState === 'simulated' && simTransportRef.current) {
      const controller = new AbortController();
      blockAbortRef.current = controller;
      setIsRunningBlocks(true);
      appendConsole({ kind: 'sys', text: t.blocks.simRunningHint });
      try {
        await runBlocksInSimulator(
          blocks,
          simTransportRef.current,
          controller.signal,
          setActiveBlockId,
          (msg) => appendConsole({ kind: 'out', text: msg })
        );
      } finally {
        if (blockAbortRef.current === controller) {
          blockAbortRef.current = null;
          setIsRunningBlocks(false);
          setActiveBlockId(null);
        }
      }
      return;
    }

    // Real Pico over Web Serial: compile blocks and run snippet cleanly
    const compiled = compileBlocksToMicroPython(blocks, activeBoard);
    try {
      setIsRunningBlocks(true);
      await tr.runSnippet(compiled);
      appendConsole({ kind: 'sys', text: t.programming.runSuccess });
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    } finally {
      setIsRunningBlocks(false);
    }
  };

  const handleSoftReset = async () => {
    try {
      await transportRef.current?.softReset();
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    }
  };

  const handleBeepBuzzer = async () => {
    const tr = transportRef.current;
    if (!tr || !activeBoard.buzzer) return;
    try {
      await tr.beepBuzzer(activeBoard.buzzer.pin);
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    }
  };

  const handleSetNeoPixel = async (rgb: [number, number, number]) => {
    const tr = transportRef.current;
    if (!tr || !activeBoard.neopixel) return;
    setTelemetry((prev) => ({ ...prev, neopixel: rgb }));
    try {
      await tr.setNeoPixel(activeBoard.neopixel.pin, activeBoard.neopixel.count, rgb);
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    }
  };

  // Stage 2 Photo / BYOK
  const handleAnalyzePhoto = async (imageDataUrl: string, notes: string) => {
    setPhotoError(null);
    setLastAiError(null);
    setIsAnalyzingPhoto(true);
    try {
      const draft = await analyzeWiringPhotoWithByok(byokSettings, imageDataUrl, activeBoard, notes);
      setWiringDraft(draft);
      appendConsole({ kind: 'sys', text: `BYOK draft received: ${draft.boardGuess}.` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setPhotoError(msg);
      setLastAiError(msg);
      appendConsole({ kind: 'err', text: `BYOK Photo Analyze failed: ${msg}` });
    } finally {
      setIsAnalyzingPhoto(false);
    }
  };

  const handleLoadDemoDraft = () => {
    setPhotoError(null);
    setWiringDraft(createDemoWiringDraft(activeBoard));
    appendConsole({ kind: 'sys', text: 'Loaded Stage 2 demo wiring draft (all unverified).' });
  };

  const handleUpdateDraftAssignment = (id: string, patch: Partial<DraftPinAssignment>) => {
    setWiringDraft((prev) =>
      prev
        ? {
            ...prev,
            pinAssignments: prev.pinAssignments.map((p) => (p.id === id ? { ...p, ...patch } : p)),
          }
        : null
    );
  };

  const handleApplyDraftToPanel = () => {
    if (!wiringDraft) return;
    const unverified = wiringDraft.pinAssignments.map((item) => ({
      ...item,
      verification: 'unverified' as const,
    }));
    setAppliedDraftItems(unverified);
    if (unverified[0]) {
      setSelectedPartId(unverified[0].id);
    }
    setStageTab('hardware');
    setHardwareView('parts');
    appendConsole({
      kind: 'sys',
      text: `Added ${unverified.length} unverified draft port(s) to Left Rail for Stage 3 verification.`,
    });
  };

  // Code Actions
  const handleToggleDetached = (nextDetached: boolean) => {
    if (nextDetached) setManualCode(generatedCode);
    setDetached(nextDetached);
  };

  const handleRunSnippet = async () => {
    const tr = transportRef.current;
    if (!tr) return;
    try {
      await tr.runSnippet(activeCode);
      appendConsole({ kind: 'sys', text: t.programming.runSuccess });
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    }
  };

  const handleUploadMain = async () => {
    const tr = transportRef.current;
    if (!tr) return;
    try {
      await tr.uploadFile('main.py', activeCode);
      appendConsole({ kind: 'sys', text: t.programming.uploadSuccess });
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    }
  };

  const handleAdaptScriptWithAi = async () => {
    setIsAiBusy(true);
    try {
      const adapted = await adaptScriptToPortsWithByok(byokSettings, activeCode, activeBoard);
      setDetached(true);
      setManualCode(adapted);
      appendConsole({ kind: 'sys', text: `Adapted script to ${activeBoard.name}.` });
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    } finally {
      setIsAiBusy(false);
    }
  };

  // Board & BYOK Persistence
  const handleSaveCustomBoard = (board: BoardProfile) => {
    setCustomBoards((prev) => {
      const exists = prev.some((b) => b.id === board.id);
      const next = exists ? prev.map((b) => (b.id === board.id ? board : b)) : [...prev, board];
      saveCustomBoards(next);
      return next;
    });
  };

  const handleDeleteCustomBoard = (id: string) => {
    setCustomBoards((prev) => {
      const next = prev.filter((b) => b.id !== id);
      saveCustomBoards(next);
      return next;
    });
    if (activeBoardId === id) setActiveBoardId(ROBO_PICO_PROFILE.id);
  };

  const handleSaveByok = (next: ByokSettings) => {
    saveByokSettings(next);
    setByokSettings(next);
  };

  const handleClearByok = () => {
    clearByokKey();
    setByokSettings((prev) => ({ ...prev, apiKey: '' }));
  };

  const handleToggleManualSensor = (id: BuiltinSensorId) => {
    setDetectedSensorIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [...prev, id];
      if (!exists) {
        setSelectedPartId(id);
        setStageTab('hardware');
        void handleReadLiveSensors(next);
      }
      return next;
    });
  };

  const debugContext = useMemo<RoboBenchDebugContext>(
    () => ({
      locale,
      board: activeBoard,
      connectionState,
      systemInfo,
      i2cDevices,
      inspectedFiles,
      detectedSensorIds,
      telemetry,
      recentConsole: consoleEntries,
      lastSerialError: lastSerialError?.rawMessage ?? null,
      lastAiError: lastAiError ?? photoError ?? scanError,
    }),
    [
      locale,
      activeBoard,
      connectionState,
      systemInfo,
      i2cDevices,
      inspectedFiles,
      detectedSensorIds,
      telemetry,
      consoleEntries,
      lastSerialError,
      lastAiError,
      photoError,
      scanError,
    ]
  );

  // Resolve active part title & pins for the Hardware Stage header
  const partMeta = useMemo(() => {
    const motor = activeBoard.motors.find((m) => m.id === selectedPartId);
    if (motor) return { title: motor.label, sub: `GP${motor.pinA} / GP${motor.pinB} · PWM ${motor.pwmFreq} Hz` };
    const servo = activeBoard.servos.find((s) => s.id === selectedPartId);
    if (servo) return { title: servo.label, sub: `GP${servo.pin} · 50 Hz Servo PWM` };
    const btn = activeBoard.buttons.find((b) => b.id === selectedPartId);
    if (btn) return { title: btn.label, sub: `GP${btn.pin} · Active-Low Pull-Up` };
    if (selectedPartId === 'sensor-ultra') return { title: 'Ultrasonic (HC-SR04)', sub: 'Grove 2 · GP3 TRIG / GP2 ECHO' };
    if (selectedPartId === 'sensor-color') return { title: 'Color Sensor (VEML6040)', sub: 'Grove 5 · SoftI2C GP6/GP26 @ 0x10' };
    if (selectedPartId === 'sensor-reflect') return { title: 'IR Reflectance Sensor', sub: 'Grove 6 · GP27 (ADC1)' };
    if (selectedPartId === 'NEOPIXEL') return { title: 'Onboard NeoPixel RGB', sub: `GP${activeBoard.neopixel?.pin ?? 18} · WS2812 x${activeBoard.neopixel?.count ?? 2}` };
    if (selectedPartId === 'BUZZER') return { title: 'Piezo Buzzer', sub: `GP${activeBoard.buzzer?.pin ?? 22} · PWM Tone` };
    const grove = activeBoard.grovePorts.find((g) => g.id === selectedPartId);
    if (grove) return { title: grove.label, sub: `GP${grove.pins[0]} / GP${grove.pins[1]} · ${grove.capabilities.join(', ')}` };
    const draft = appliedDraftItems.find((d) => d.id === selectedPartId);
    if (draft) return { title: draft.deviceName, sub: `${draft.portOrPins} · AI Draft` };
    return { title: activeBoard.name, sub: activeBoard.mcu };
  }, [activeBoard, selectedPartId, appliedDraftItems]);

  // First-visit calm Entry Gate
  if (!enteredWorkbench) {
    return (
      <>
        <EntryGate onOpenWorkbench={handleOpenFromEntry} onOpenLegal={setLegalModal} />
        <LegalModal kind={legalModal} onClose={() => setLegalModal(null)} />
      </>
    );
  }

  return (
    <div className="app-shell">
      <TopBar
        boards={boards}
        activeBoardId={activeBoard.id}
        onSelectBoard={setActiveBoardId}
        onOpenBoardManager={() => setBoardManagerOpen(true)}
        connectionState={connectionState}
        webSerialAllowed={webSerialAllowed}
        isScanning={isScanning}
        rulesOpen={rulesDrawerOpen}
        onToggleRules={() => setRulesDrawerOpen((v) => !v)}
        onConnectSerial={handleConnectSerial}
        onDisconnect={teardownTransport}
        onToggleSimulate={handleToggleSimulate}
        onScanHardware={handleRunFullScan}
        onInspectFiles={handleInspectFiles}
        onEmergencyStop={handleEmergencyStop}
        onSoftReset={handleSoftReset}
        onOpenOverviewGate={() => setEnteredWorkbench(false)}
        onOpenTroubleshooter={() => setTroubleshooterOpen(true)}
        onOpenByok={() => setByokOpen(true)}
        hasByokKey={hasByokReady}
      />

      {/* Web Serial / HTTPS Gate Notice */}
      {!webSerialAllowed && connectionState !== 'simulated' && (
        <div className="banner-strip warn">
          <div className="flex-row">
            <AlertTriangle size={14} />
            <span>
              {!serialCapability.secureContext
                ? t.connection.httpsRequired
                : t.connection.webSerialUnsupported}
            </span>
          </div>
          <div className="flex-row" style={{ gap: 6 }}>
            <button className="btn btn-sm" onClick={() => setTroubleshooterOpen(true)}>
              <Wrench size={12} />
              <span>{t.app.troubleshootLink}</span>
            </button>
            <button className="btn btn-sm btn-primary" onClick={handleToggleSimulate}>
              {t.connection.simulate}
            </button>
          </div>
        </div>
      )}

      {/* Actionable Pico USB Connection Error Strip */}
      {lastSerialError && connectionState === 'disconnected' && (
        <div className="banner-strip warn">
          <div className="flex-row">
            <AlertTriangle size={14} />
            <span>
              {lastSerialError.code === 'port_busy'
                ? t.troubleshoot.errPortBusy
                : lastSerialError.code === 'repl_timeout'
                  ? t.troubleshoot.errTimeout
                  : t.troubleshoot.errUnknown}
            </span>
          </div>
          <div className="flex-row" style={{ gap: 6 }}>
            <button className="btn btn-sm btn-primary" onClick={() => setTroubleshooterOpen(true)}>
              <Wrench size={12} />
              <span>{t.app.troubleshootLink}</span>
            </button>
            <button className="btn btn-sm btn-ghost" onClick={() => setLastSerialError(null)}>
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Compact Single-Row Virtual Bench Bar in Simulated Mode */}
      {connectionState === 'simulated' && (
        <VirtualBenchStrip
          scenario={simScenario}
          onChangeScenario={handleChangeSimScenario}
          telemetry={telemetry}
          onUpdateSensor={(patch) => simTransportRef.current?.updateVirtualSensor(patch)}
          simRulesRunning={simRulesRunning}
          onToggleSimRules={() => setSimRulesRunning((v) => !v)}
        />
      )}

      {/* Calm Two-Pane Main Workspace (+ Optional Collapsible Right Rules Drawer) */}
      <div className="workbench-body">
        <PortRail
          board={activeBoard}
          connectionState={connectionState}
          telemetry={telemetry}
          detectedSensorIds={detectedSensorIds}
          i2cDevices={i2cDevices}
          selectedPartId={selectedPartId}
          verificationMap={verificationMap}
          appliedDraftItems={appliedDraftItems}
          sensorPolling={sensorPolling}
          onSelectPart={(id) => {
            setSelectedPartId(id);
            if (stageTab !== 'hardware') setStageTab('hardware');
          }}
          onToggleManualSensor={handleToggleManualSensor}
          onReadSensorsNow={() => void handleReadLiveSensors()}
          onToggleSensorPolling={() => setSensorPolling((v) => !v)}
        />

        <main className="center-stage">
          {/* 4-Tab Center Stage Bar */}
          <div className="stage-tabbar">
            <div className="stage-tabs" role="tablist">
              <button
                role="tab"
                aria-selected={stageTab === 'hardware'}
                className={`stage-tab ${stageTab === 'hardware' ? 'active' : ''}`}
                onClick={() => setStageTab('hardware')}
              >
                <Cpu size={13} />
                <span>{t.app.tabHardware}</span>
              </button>
              <button
                role="tab"
                aria-selected={stageTab === 'scan'}
                className={`stage-tab ${stageTab === 'scan' ? 'active' : ''}`}
                onClick={() => setStageTab('scan')}
              >
                <Radar size={13} />
                <span>{t.app.tabScanAi}</span>
              </button>
              <button
                role="tab"
                aria-selected={stageTab === 'code'}
                className={`stage-tab ${stageTab === 'code' ? 'active' : ''}`}
                onClick={() => setStageTab('code')}
              >
                <Code2 size={13} />
                <span>{t.app.tabCode}</span>
              </button>
              <button
                role="tab"
                aria-selected={stageTab === 'help'}
                className={`stage-tab ${stageTab === 'help' ? 'active' : ''}`}
                onClick={() => setStageTab('help')}
              >
                <Wrench size={13} />
                <span>{t.app.tabHelp}</span>
              </button>
              <button
                role="tab"
                aria-selected={stageTab === 'overview'}
                className={`stage-tab ${stageTab === 'overview' ? 'active' : ''}`}
                onClick={() => setStageTab('overview')}
              >
                <Compass size={13} />
                <span>{t.app.tabOverview}</span>
              </button>
            </div>

            {stageTab === 'hardware' && (
              <div className="seg-toggle seg-toggle-sm" role="group" aria-label="Hardware View">
                <button
                  type="button"
                  className={hardwareView === 'parts' ? 'active' : ''}
                  onClick={() => setHardwareView('parts')}
                >
                  <Layers size={11} />
                  <span>{t.app.viewParts}</span>
                </button>
                <button
                  type="button"
                  className={hardwareView === 'schematic' ? 'active' : ''}
                  onClick={() => setHardwareView('schematic')}
                >
                  <Workflow size={11} />
                  <span>{t.app.viewSchematic}</span>
                </button>
              </div>
            )}

            {stageTab === 'code' && (
              <div className="seg-toggle seg-toggle-sm" role="group" aria-label="Code View">
                <button
                  type="button"
                  className={codeView === 'blocks' ? 'active' : ''}
                  onClick={() => setCodeView('blocks')}
                >
                  <Blocks size={11} />
                  <span>{t.app.viewBlocks}</span>
                </button>
                <button
                  type="button"
                  className={codeView === 'python' ? 'active' : ''}
                  onClick={() => setCodeView('python')}
                >
                  <Code2 size={11} />
                  <span>{t.app.viewPython}</span>
                </button>
              </div>
            )}
          </div>

          {/* Stage 1: Hardware (Parts | Schematic) */}
          {stageTab === 'hardware' && (
            <div className="stage-scroll">
              <div className="stage-container">
                <div className="part-stage-header">
                  <div>
                    <div className="part-stage-title">
                      {hardwareView === 'schematic' ? activeBoard.name : partMeta.title}
                    </div>
                    <div className="part-stage-sub">
                      {hardwareView === 'schematic' ? activeBoard.mcu : partMeta.sub}
                    </div>
                  </div>
                </div>

                {!isActive && (
                  <div className="notice-box flex-between">
                    <span>{t.hardware.noActiveConnection}</span>
                    <button
                      className="btn btn-sm btn-ghost"
                      onClick={() => setTroubleshooterOpen(true)}
                    >
                      <Wrench size={12} />
                      <span>{t.app.troubleshootLink}</span>
                    </button>
                  </div>
                )}

                {hardwareView === 'parts' ? (
                  <RealisticPartStage
                    board={activeBoard}
                    connectionState={connectionState}
                    selectedPartId={selectedPartId}
                    telemetry={telemetry}
                    isActive={isActive}
                    sensorPolling={sensorPolling}
                    verificationMap={verificationMap}
                    appliedDraftItems={appliedDraftItems}
                    onSetVerification={(id, state) =>
                      setVerificationMap((prev) => ({ ...prev, [id]: state }))
                    }
                    onSetMotor={handleSetMotor}
                    onPulseMotor={handlePulseMotor}
                    onSetServo={handleSetServo}
                    onSweepServo={handleSweepServo}
                    onBeepBuzzer={handleBeepBuzzer}
                    onSetNeoPixel={handleSetNeoPixel}
                    onReadSensorsNow={() => void handleReadLiveSensors()}
                    onToggleSensorPolling={() => setSensorPolling((v) => !v)}
                  />
                ) : (
                  <BoardDiagram
                    board={activeBoard}
                    telemetry={telemetry}
                    selectedPartId={selectedPartId}
                    onSelectPart={(id) => {
                      setSelectedPartId(id);
                      setHardwareView('parts');
                    }}
                  />
                )}
              </div>
            </div>
          )}

          {/* Stage 2: Scan & AI */}
          {stageTab === 'scan' && (
            <ScanAndAiStage
              isActive={isActive}
              isScanning={isScanning}
              scanError={scanError}
              systemInfo={systemInfo}
              i2cDevices={i2cDevices}
              inspectedFiles={inspectedFiles}
              deltaSamples={deltaSamples}
              hasBaseline={baselineSamples !== null}
              onRunFullScan={handleRunFullScan}
              onProbeI2CRegs={handleProbeI2CRegs}
              onSuggestDriver={handleSuggestDriver}
              onCaptureBaseline={handleCaptureBaseline}
              onSampleDelta={handleSampleDelta}
              hasByokKey={hasByokReady}
              isAnalyzingPhoto={isAnalyzingPhoto}
              photoError={photoError}
              wiringDraft={wiringDraft}
              onAnalyzePhoto={handleAnalyzePhoto}
              onLoadDemoDraft={handleLoadDemoDraft}
              onUpdateDraftAssignment={handleUpdateDraftAssignment}
              onApplyDraftToPanel={handleApplyDraftToPanel}
              onInsertDriverSnippet={(snippet) => {
                setDetached(true);
                setManualCode(snippet);
                setStageTab('code');
              }}
              onOpenByok={() => setByokOpen(true)}
            />
          )}

          {/* Stage 3: Scratch Blocks & MicroPython Code */}
          {stageTab === 'code' &&
            (codeView === 'blocks' ? (
              <ScratchBlocksStage
                blocks={blocks}
                onChangeBlocks={(next) => {
                  setBlocks(next);
                  setCodeSource('blocks');
                }}
                isActive={isActive}
                isRunningBlocks={isRunningBlocks}
                activeBlockId={activeBlockId}
                onRunBlocks={handleRunBlocks}
                onStopBlocks={stopRunningBlocks}
                onUploadMain={handleUploadMain}
              />
            ) : (
              <CodeStage
                isActive={isActive}
                code={activeCode}
                detached={detached}
                onChangeCode={setManualCode}
                onToggleDetached={handleToggleDetached}
                onRunSnippet={handleRunSnippet}
                onUploadMain={handleUploadMain}
                onAdaptScriptWithAi={handleAdaptScriptWithAi}
                isAiBusy={isAiBusy}
                hasByokKey={hasByokReady}
              />
            ))}

          {/* Stage 4: Help, Diagnostics & Context-Aware BYOK AI Chat */}
          {stageTab === 'help' && (
            <HelpDebugStage
              debugContext={debugContext}
              byokSettings={byokSettings}
              hasByokKey={hasByokReady}
              webSerialAllowed={webSerialAllowed}
              isActive={isActive}
              onPingRepl={async () => {
                if (!transportRef.current) throw new Error('Not connected.');
                return transportRef.current.pingRepl();
              }}
              onForceInterrupt={handleEmergencyStop}
              onOpenByok={() => setByokOpen(true)}
              onOpenTroubleshooter={() => setTroubleshooterOpen(true)}
              onRecordAiError={setLastAiError}
            />
          )}

          {/* Stage 5: Calm Overview */}
          {stageTab === 'overview' && (
            <div className="stage-scroll">
              <div className="stage-container">
                <div>
                  <div className="part-stage-title">{t.app.overview}</div>
                  <div className="part-stage-sub">{t.app.entryTagline}</div>
                </div>
                <OverviewContent onSelectFeature={(target) => setStageTab(target)} />
              </div>
            </div>
          )}
        </main>

        {/* Right Collapsible Rules Drawer */}
        <RulesDrawer
          open={rulesDrawerOpen}
          isActive={isActive}
          rules={rules}
          onChangeRules={(next) => {
            setRules(next);
            setCodeSource('rules');
          }}
          onResetPresetRules={() => {
            setRules(DEFAULT_WRO_RULES);
            setCodeSource('rules');
          }}
          onUploadMain={handleUploadMain}
          onClose={() => setRulesDrawerOpen(false)}
        />
      </div>

      {/* Bottom Collapsible REPL Bar + Legal/Repo Links */}
      <BottomBar
        consoleOpen={consoleOpen}
        onToggleConsole={() => setConsoleOpen((v) => !v)}
        consoleEntries={consoleEntries}
        onClearConsole={() => setConsoleEntries([])}
        isActive={isActive}
        onSendRepl={(line) => void transportRef.current?.sendReplCommand(line)}
        onOpenLegal={setLegalModal}
      />

      <ByokDrawer
        open={byokOpen}
        settings={byokSettings}
        onSave={handleSaveByok}
        onClearKey={handleClearByok}
        onClose={() => setByokOpen(false)}
      />

      <BoardManagerModal
        open={boardManagerOpen}
        boards={boards}
        activeBoardId={activeBoard.id}
        onSelectBoard={setActiveBoardId}
        onSaveCustomBoard={handleSaveCustomBoard}
        onDeleteCustomBoard={handleDeleteCustomBoard}
        onClose={() => setBoardManagerOpen(false)}
      />

      <LegalModal kind={legalModal} onClose={() => setLegalModal(null)} />

      <ConnectionTroubleshooterModal
        open={troubleshooterOpen}
        lastError={lastSerialError}
        webSerialAllowed={webSerialAllowed}
        onRetryConnect={handleConnectSerial}
        onStartSimulate={() => void handleToggleSimulate()}
        onClose={() => setTroubleshooterOpen(false)}
      />
    </div>
  );
};
