import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Blocks,
  Code2,
  Compass,
  Cpu,
  Layers,
  Radar,
  Workflow,
} from 'lucide-react';
import {
  adaptScriptToPortsWithByok,
  analyzeWiringPhotoWithByok,
  createDemoWiringDraft,
  suggestDriverWithByok,
  type AiChatMessage,
  type AiCustomPart,
  type RoboBenchAiAction,
  type RoboBenchDebugContext,
} from './ai/byokClient';
import {
  AI_PROVIDER_PRESETS,
  clearByokKey,
  loadByokSettings,
  saveByokSettings,
  type ByokSettings,
} from './ai/providers';
import { compileBlocksToArduinoCpp, generateArduinoFromRules } from './blocks/arduinoCompiler';
import {
  compileBlocksToMicroPython,
  createWroPresetBlocks,
  runBlocksInSimulator,
  type ScratchBlock,
} from './blocks/blockEngine';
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
import { BottomBar } from './components/BottomBar';
import { EntryGate } from './components/EntryGate';
import { ErrorNotice } from './components/ErrorNotice';
import type { TourStepDef } from './components/GuidedTour';
import type { LegalModalKind } from './components/LegalModal';
import { OverviewContent } from './components/OverviewContent';
import { PortRail, type BuiltinSensorId } from './components/PortRail';
import { ToastHost, type ToastItem, type ToastTone } from './components/ToastHost';
import { TopBar } from './components/TopBar';
import { VirtualBenchStrip } from './components/VirtualBenchStrip';

const AiChatDrawer = lazy(() =>
  import('./components/AiChatDrawer').then((m) => ({ default: m.AiChatDrawer }))
);
const BoardDiagram = lazy(() =>
  import('./components/BoardDiagram').then((m) => ({ default: m.BoardDiagram }))
);
const BoardManagerModal = lazy(() =>
  import('./components/BoardManagerModal').then((m) => ({ default: m.BoardManagerModal }))
);
const ByokDrawer = lazy(() =>
  import('./components/ByokDrawer').then((m) => ({ default: m.ByokDrawer }))
);
const CodeStage = lazy(() =>
  import('./components/CodeStage').then((m) => ({ default: m.CodeStage }))
);
const GuidedTour = lazy(() =>
  import('./components/GuidedTour').then((m) => ({ default: m.GuidedTour }))
);
const HelpModal = lazy(() =>
  import('./components/HelpModal').then((m) => ({ default: m.HelpModal }))
);
const LegalModal = lazy(() =>
  import('./components/LegalModal').then((m) => ({ default: m.LegalModal }))
);
const MobileNoticeModal = lazy(() =>
  import('./components/MobileNoticeModal').then((m) => ({ default: m.MobileNoticeModal }))
);
const RealisticPartStage = lazy(() =>
  import('./components/RealisticPartStage').then((m) => ({ default: m.RealisticPartStage }))
);
const RulesDrawer = lazy(() =>
  import('./components/RulesDrawer').then((m) => ({ default: m.RulesDrawer }))
);
const ScanAndAiStage = lazy(() =>
  import('./components/ScanAndAiStage').then((m) => ({ default: m.ScanAndAiStage }))
);
const ScratchBlocksStage = lazy(() =>
  import('./components/ScratchBlocksStage').then((m) => ({ default: m.ScratchBlocksStage }))
);
const WelcomeModal = lazy(() =>
  import('./components/WelcomeModal').then((m) => ({ default: m.WelcomeModal }))
);
import { useI18n } from './i18n';
import {
  DEFAULT_WRO_RULES,
  evaluateRuleCondition,
  generateMicroPythonFromRules,
  type AutomationRule,
  type RuleAction,
} from './rules/ruleEngine';
import { ArduinoBridgeTransport } from './serial/arduinoBridgeTransport';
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

type StageTab = 'hardware' | 'scan' | 'code' | 'overview';
type HardwareViewMode = 'parts' | 'schematic';
type CodeViewMode = 'blocks' | 'python';

const ENTRY_STORAGE_KEY = 'robobench_entered_v1';
const WELCOME_STORAGE_KEY = 'robobench_welcome_seen_v1';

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

function readWelcomeSeen(): boolean {
  try {
    return window.localStorage.getItem(WELCOME_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function detectSmartphone(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(max-width: 767px)').matches;
}

function readInitialEntered(): boolean {
  // Always show the mobile-optimized Start Page first on smartphones
  if (detectSmartphone()) return false;
  try {
    return window.localStorage.getItem(ENTRY_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function sanitizeBoardFilePath(raw: string): string | null {
  const cleaned = raw.trim().replace(/\\/g, '/');
  if (!cleaned || cleaned.length > 64) return null;
  if (cleaned.startsWith('/') || cleaned.includes('..')) return null;
  if (!/^[a-zA-Z0-9._/-]+$/.test(cleaned)) return null;
  return cleaned;
}

export const App: React.FC = () => {
  const { locale, t } = useI18n();
  const serialCapability = useMemo(() => checkWebSerialCapability(), []);
  const webSerialAllowed = serialCapability.supported && serialCapability.secureContext;

  // Start Page, Smartphone Detection, Welcome Modal & Interactive Tour
  const [isSmartphone, setIsSmartphone] = useState<boolean>(() => detectSmartphone());
  const [enteredWorkbench, setEnteredWorkbench] = useState<boolean>(() => readInitialEntered());
  const [mobileNoticeDismissed, setMobileNoticeDismissed] = useState<boolean>(false);
  const [welcomeOpen, setWelcomeOpen] = useState<boolean>(() => !readWelcomeSeen());
  const [tourOpen, setTourOpen] = useState<boolean>(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsSmartphone(e.matches);
    setIsSmartphone(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Release USB serial port cleanly on tab close/reload to prevent Windows COM port locks
  useEffect(() => {
    const onUnload = () => {
      void transportRef.current?.disconnect();
    };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, []);

  // Toast Feedback Stack
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const notify = useCallback((text: string, tone: ToastTone = 'ok') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 2800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const markWelcomeSeen = useCallback(() => {
    try {
      window.localStorage.setItem(WELCOME_STORAGE_KEY, '1');
    } catch {
      // Ignore
    }
  }, []);

  const handleCloseWelcome = useCallback(() => {
    markWelcomeSeen();
    setWelcomeOpen(false);
  }, [markWelcomeSeen]);

  const handleStartTour = useCallback(() => {
    markWelcomeSeen();
    setWelcomeOpen(false);
    setStageTab('hardware');
    setTourOpen(true);
  }, [markWelcomeSeen]);

  const tourSteps = useMemo<TourStepDef[]>(
    () => [
      {
        selector: '[data-tour="connection"]',
        title: t.tour.stepConnectionTitle,
        description: t.tour.stepConnectionDesc,
      },
      {
        selector: '[data-tour="port-rail"]',
        title: t.tour.stepRailTitle,
        description: t.tour.stepRailDesc,
      },
      {
        selector: '[data-tour="stage-tabs"]',
        title: t.tour.stepTabsTitle,
        description: t.tour.stepTabsDesc,
      },
      {
        selector: '[data-tour="assist-tools"]',
        title: t.tour.stepAssistTitle,
        description: t.tour.stepAssistDesc,
      },
      {
        selector: '[data-tour="repl-bar"]',
        title: t.tour.stepConsoleTitle,
        description: t.tour.stepConsoleDesc,
      },
    ],
    [t]
  );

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
  const activeRuntime = activeBoard.runtime ?? 'micropython';

  // Calm Navigation & Mutually Exclusive Right Drawers
  const [stageTab, setStageTab] = useState<StageTab>('hardware');
  const [hardwareView, setHardwareView] = useState<HardwareViewMode>('parts');
  const [codeView, setCodeView] = useState<CodeViewMode>('blocks');
  const [selectedPartId, setSelectedPartId] = useState<string>('M1');
  const [rulesDrawerOpen, setRulesDrawerOpen] = useState<boolean>(false);
  const [aiChatOpen, setAiChatOpen] = useState<boolean>(false);
  const [consoleOpen, setConsoleOpen] = useState<boolean>(false);
  const [helpOpen, setHelpOpen] = useState<boolean>(false);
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

  // Stage 2 Photo / Draft State & Dynamic AI Custom Parts
  const [wiringDraft, setWiringDraft] = useState<WiringDraftMapping | null>(null);
  const [appliedDraftItems, setAppliedDraftItems] = useState<DraftPinAssignment[]>([]);
  const [customAiParts, setCustomAiParts] = useState<AiCustomPart[]>([]);
  const [aiChatMessages, setAiChatMessages] = useState<AiChatMessage[]>([]);
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Scratch Blocks, Rules & Code Sync
  const [blocks, setBlocks] = useState<ScratchBlock[]>(() => createWroPresetBlocks());
  const [codeSource, setCodeSource] = useState<'blocks' | 'rules'>('blocks');
  const [isRunningBlocks, setIsRunningBlocks] = useState(false);
  const [isRunningCode, setIsRunningCode] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const blockAbortRef = useRef<AbortController | null>(null);

  const [rules, setRules] = useState<AutomationRule[]>(DEFAULT_WRO_RULES);
  const [detached, setDetached] = useState(false);
  const [targetFilePath, setTargetFilePath] = useState('main.py');
  const [manualCode, setManualCode] = useState(() =>
    compileBlocksToMicroPython(createWroPresetBlocks(), ROBO_PICO_PROFILE)
  );
  const [isAiBusy, setIsAiBusy] = useState(false);

  const generatedCode = useMemo(() => {
    if (activeRuntime === 'arduino') {
      return codeSource === 'blocks'
        ? compileBlocksToArduinoCpp(blocks, activeBoard)
        : generateArduinoFromRules(rules, activeBoard);
    }
    return codeSource === 'blocks'
      ? compileBlocksToMicroPython(blocks, activeBoard)
      : generateMicroPythonFromRules(rules, activeBoard);
  }, [activeRuntime, codeSource, blocks, rules, activeBoard]);
  const activeCode = detached ? manualCode : generatedCode;

  // Console
  const [consoleEntries, setConsoleEntries] = useState<ConsoleEntry[]>([
    {
      id: 'init-1',
      ts: nowTimestamp(),
      kind: 'sys',
      text: 'RoboBench ready (Pico / ESP32 / ESP8266 / Arduino). Connect via USB Web Serial or enable Simulate.',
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

  const teardownTransport = useCallback(
    async (silent = false) => {
      stopRunningBlocks();
      setSimRulesRunning(false);
      setSensorPolling(false);
      const current = transportRef.current;
      const wasConnected = Boolean(current);
      transportRef.current = null;
      simTransportRef.current = null;
      if (current) {
        await current.disconnect();
      }
      setConnectionState('disconnected');
      if (wasConnected && !silent) {
        notify(t.feedback.disconnected, 'info');
      }
    },
    [stopRunningBlocks, notify, t.feedback.disconnected]
  );

  const handleToggleSimulate = useCallback(async () => {
    if (connectionState === 'simulated') {
      await teardownTransport(true);
      notify(t.feedback.simStopped, 'info');
      return;
    }
    await teardownTransport(true);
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
    notify(t.feedback.simStarted, 'info');
  }, [connectionState, teardownTransport, appendConsole, simScenario, notify, t.feedback]);

  const handleConnectSerial = async () => {
    try {
      setLastSerialError(null);
      setScanError(null);
      await teardownTransport(true);
      setTelemetry(EMPTY_REAL_TELEMETRY);
      setDetectedSensorIds([]);
      setI2cDevices([]);
      setSystemInfo(null);
      setConnectionState('connecting');

      const callbacks = {
        onConsole: appendConsole,
        onDisconnect: () => {
          transportRef.current = null;
          setSensorPolling(false);
          setConnectionState('disconnected');
          notify(t.feedback.disconnected, 'info');
        },
      };

      const transport: MicroPythonTransport =
        activeRuntime === 'arduino'
          ? new ArduinoBridgeTransport(callbacks)
          : new WebSerialTransport(callbacks);

      await transport.connect(activeBoard);
      transportRef.current = transport;
      setConnectionState('connected');
      notify(t.feedback.connected, 'ok');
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
    setActiveBoardId(
      next === 'generic-rp2040' ? 'generic-micropython-rp2040' : ROBO_PICO_PROFILE.id
    );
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
    async (
      overrideIds?: BuiltinSensorId[],
      overrideI2C?: ProbedI2CDevice[],
      silent = true
    ): Promise<string> => {
      const tr = transportRef.current;
      if (!tr) throw new Error('No board connected.');
      const baseIds =
        connectionState === 'simulated'
          ? (['sensor-ultra', 'sensor-color', 'sensor-reflect'] as BuiltinSensorId[])
          : (overrideIds ?? detectedSensorIds);
      const activeIdSet = new Set<BuiltinSensorId>(baseIds);
      // Always include the currently inspected built-in sensor when the user explicitly reads it
      if (
        selectedPartId === 'sensor-ultra' ||
        selectedPartId === 'sensor-color' ||
        selectedPartId === 'sensor-reflect'
      ) {
        activeIdSet.add(selectedPartId);
      }
      const activeIds = Array.from(activeIdSet);
      const devices = overrideI2C ?? i2cDevices;
      const colorDev = devices.find((d) => d.address === 0x10);
      const softBus = activeBoard.i2cBuses.find((b) => b.soft) ?? activeBoard.i2cBuses[0];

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
      if (!silent) {
        if (selectedPartId === 'sensor-ultra' && readout.ultrasonicCm === null) {
          notify(
            locale === 'de'
              ? 'Kein Ultraschall-Echo empfangen (Pins GP3/GP2 prüfen)'
              : 'No ultrasonic echo received (check GP3/GP2)',
            'warn'
          );
        } else if (selectedPartId === 'sensor-color' && readout.colorRaw === null) {
          notify(
            locale === 'de'
              ? 'Farbsensor (0x10) antwortet nicht (SoftI2C GP6/GP26 prüfen)'
              : 'Color sensor (0x10) did not respond (check GP6/GP26)',
            'warn'
          );
        } else {
          notify(t.feedback.sensorsRead, 'ok');
        }
      }
      return `Sensors read (${activeIds.length} active)`;
    },
    [activeBoard, connectionState, detectedSensorIds, i2cDevices, locale, notify, selectedPartId, t.feedback.sensorsRead]
  );

  useEffect(() => {
    if (!sensorPolling || connectionState !== 'connected') return;
    void handleReadLiveSensors(undefined, undefined, true).catch((e) =>
      appendConsole({
        kind: 'err',
        text: `Sensor poll error: ${e instanceof Error ? e.message : String(e)}`,
      })
    );
    const timer = window.setInterval(() => {
      void handleReadLiveSensors(undefined, undefined, true).catch(() => undefined);
    }, 1100);
    return () => window.clearInterval(timer);
  }, [sensorPolling, connectionState, handleReadLiveSensors, appendConsole]);

  // Stage 1 Scan
  const handleRunFullScan = async (): Promise<string> => {
    const tr = transportRef.current;
    if (!tr) throw new Error('Not connected.');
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

      const summary = `${info.machine}, ${devices.length} I2C, ${files.length} files, ${nextList.length} sensors`;
      appendConsole({ kind: 'sys', text: `Stage 1 scan complete: ${summary}` });
      notify(t.feedback.scanComplete, 'ok');

      if (nextList.length > 0 || activeBoard.buttons.length > 0) {
        await handleReadLiveSensors(nextList, devices, true).catch(() => undefined);
      }
      return summary;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setScanError(msg);
      appendConsole({ kind: 'err', text: `Scan failed: ${msg}` });
      notify(t.feedback.scanFailed, 'err');
      throw err;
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
      notify(t.feedback.filesInspected, 'ok');
    } catch (err) {
      appendConsole({
        kind: 'err',
        text: `File inspect failed: ${err instanceof Error ? err.message : String(err)}`,
      });
      notify(t.feedback.scanFailed, 'err');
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
      notify(`WHO_AM_I @ ${device.hexAddress}`, 'ok');
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
      notify(t.feedback.scanFailed, 'err');
    }
  };

  const handleSuggestDriver = async (device: ProbedI2CDevice) => {
    setStageTab('code');
    setCodeView('python');
    if (hasByokReady) {
      setIsAiBusy(true);
      try {
        const snippet = await suggestDriverWithByok(byokSettings, device, activeBoard);
        setDetached(true);
        setManualCode(snippet);
        appendConsole({ kind: 'sys', text: `BYOK AI generated driver for ${device.hexAddress}.` });
        notify(
          locale === 'de'
            ? `Treiber für ${device.hexAddress} erstellt`
            : `Driver generated for ${device.hexAddress}`,
          'ok'
        );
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
      notify(t.feedback.baselineCaptured, 'ok');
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
        return {
          pin: cur.pin,
          mode: cur.mode,
          baseline: baseVal,
          current: cur.value,
          delta,
          reacting,
        };
      });
      merged.sort((a, b) => Number(b.reacting) - Number(a.reacting));
      setDeltaSamples(merged);
      const hit = merged.filter((m) => m.reacting).map((m) => `GP${m.pin}`);
      appendConsole({
        kind: 'sys',
        text: hit.length > 0 ? `Activity delta on: ${hit.join(', ')}` : 'No GPIO/ADC delta detected.',
      });
      notify(t.feedback.deltaSampled, 'ok');
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    }
  };

  // Actuators
  const handleSetMotor = async (motorId: string, speedPct: number) => {
    const m = activeBoard.motors.find((x) => x.id === motorId);
    const tr = transportRef.current;
    if (!m || !tr) throw new Error(`Motor ${motorId} unavailable.`);
    setTelemetry((prev) => ({ ...prev, motors: { ...prev.motors, [motorId]: speedPct } }));
    await tr.setMotor(motorId, m.pinA, m.pinB, speedPct, m.pwmFreq);
  };

  const handlePulseMotor = async (motorId: string) => {
    const m = activeBoard.motors.find((x) => x.id === motorId);
    const tr = transportRef.current;
    if (!m || !tr) return;
    try {
      await tr.pulseMotorVerify(motorId, m.pinA, m.pinB, m.pwmFreq);
      notify(`${t.feedback.pulseSent} (${motorId})`, 'ok');
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    }
  };

  const handleSetServo = async (servoId: string, angle: number) => {
    const s = activeBoard.servos.find((x) => x.id === servoId);
    const tr = transportRef.current;
    if (!s || !tr) throw new Error(`Servo ${servoId} unavailable.`);
    setTelemetry((prev) => ({ ...prev, servos: { ...prev.servos, [servoId]: angle } }));
    await tr.setServo(servoId, s.pin, angle);
  };

  const handleSweepServo = async (servoId: string) => {
    const s = activeBoard.servos.find((x) => x.id === servoId);
    const tr = transportRef.current;
    if (!s || !tr) return;
    try {
      await tr.sweepServoVerify(servoId, s.pin);
      notify(`${t.feedback.sweepSent} (${servoId})`, 'ok');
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
      notify(t.feedback.estopSent, 'warn');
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

    const compiled =
      activeRuntime === 'arduino'
        ? compileBlocksToArduinoCpp(blocks, activeBoard)
        : compileBlocksToMicroPython(blocks, activeBoard);
    try {
      setIsRunningBlocks(true);
      await tr.runSnippet(compiled);
      appendConsole({ kind: 'sys', text: t.programming.runSuccess });
      notify(t.feedback.snippetExecuted, 'ok');
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    } finally {
      setIsRunningBlocks(false);
    }
  };

  const handleSoftReset = async () => {
    try {
      await transportRef.current?.softReset();
      notify(t.feedback.resetSent, 'info');
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    }
  };

  const handleBeepBuzzer = async () => {
    const tr = transportRef.current;
    if (!tr || !activeBoard.buzzer) return;
    try {
      await tr.beepBuzzer(activeBoard.buzzer.pin);
      notify(t.feedback.beepSent, 'ok');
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
      notify(t.feedback.ledUpdated, 'ok');
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    }
  };

  // Stage 2 Photo / BYOK
  const handleAnalyzePhoto = async (imageDataUrls: string[], notes: string) => {
    setPhotoError(null);
    setLastAiError(null);
    setIsAnalyzingPhoto(true);
    try {
      const scanHints = [
        systemInfo ? `Board: ${systemInfo.machine}` : null,
        i2cDevices.length > 0
          ? `Confirmed I2C: ${i2cDevices.map((d) => `${d.hexAddress} ${d.knownName ?? 'Unknown'} on GP${d.sda}/GP${d.scl}`).join(', ')}`
          : null,
        detectedSensorIds.length > 0
          ? `Already active sensors: ${detectedSensorIds.join(', ')}`
          : null,
      ]
        .filter(Boolean)
        .join(' | ');

      const draft = await analyzeWiringPhotoWithByok(
        byokSettings,
        imageDataUrls,
        activeBoard,
        notes,
        locale,
        scanHints || undefined
      );
      setWiringDraft(draft);
      appendConsole({
        kind: 'sys',
        text: `BYOK draft received (${imageDataUrls.length} photo${imageDataUrls.length === 1 ? '' : 's'}): ${draft.boardGuess}.`,
      });
      notify(locale === 'de' ? 'Entwurf erstellt' : 'Wiring draft ready', 'ok');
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
    appendConsole({ kind: 'sys', text: 'Loaded demo wiring draft (all unverified).' });
    notify(locale === 'de' ? 'Demo-Entwurf geladen' : 'Demo draft loaded', 'info');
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
    const nextDetected = new Set<BuiltinSensorId>(detectedSensorIds);
    const dedupedDrafts: DraftPinAssignment[] = [];

    for (const raw of wiringDraft.pinAssignments) {
      const item: DraftPinAssignment = { ...raw, verification: 'unverified' };
      const text = `${item.portOrPins} ${item.deviceName}`.toLowerCase();

      // Skip standard board motors & servos that are already listed under Actuators
      const isBuiltinMotor =
        item.kind === 'motor' ||
        activeBoard.motors.some(
          (m) =>
            text.includes(m.id.toLowerCase()) ||
            (item.pins.includes(m.pinA) && item.pins.includes(m.pinB))
        );
      if (isBuiltinMotor) continue;

      const isBuiltinServo =
        item.kind === 'servo' ||
        activeBoard.servos.some(
          (s) =>
            new RegExp(`\\b${s.id.toLowerCase()}\\b`).test(text) ||
            (item.pins.length === 1 && item.pins[0] === s.pin)
        );
      if (isBuiltinServo) continue;

      // Map known built-in sensors to the Sensors group instead of duplicating them under Ports & Draft
      if (item.kind === 'ultrasonic' || text.includes('ultra') || text.includes('hc-sr04')) {
        nextDetected.add('sensor-ultra');
        continue;
      }
      if (text.includes('veml6040') || (text.includes('color') && text.includes('0x10'))) {
        nextDetected.add('sensor-color');
        continue;
      }
      if (text.includes('reflect') || text.includes('tcrt5000') || text.includes('line sensor')) {
        nextDetected.add('sensor-reflect');
        continue;
      }

      // Skip I2C devices already discovered on the same pins
      const alreadyI2C = i2cDevices.some(
        (d) => item.pins.includes(d.sda) && item.pins.includes(d.scl)
      );
      if (alreadyI2C) continue;

      dedupedDrafts.push(item);
    }

    setDetectedSensorIds(Array.from(nextDetected));
    setAppliedDraftItems(dedupedDrafts);
    if (dedupedDrafts[0]) {
      setSelectedPartId(dedupedDrafts[0].id);
    } else if (nextDetected.has('sensor-ultra')) {
      setSelectedPartId('sensor-ultra');
    }
    setStageTab('hardware');
    setHardwareView('parts');
    appendConsole({
      kind: 'sys',
      text: `Applied draft: ${dedupedDrafts.length} additional port(s) added (duplicates with existing motors/servos/sensors skipped).`,
    });
    notify(t.feedback.draftApplied, 'ok');
  };

  // Code Actions
  const handleToggleDetached = (nextDetached: boolean) => {
    if (nextDetached) {
      setManualCode(generatedCode);
    } else {
      setTargetFilePath('main.py');
    }
    setDetached(nextDetached);
  };

  const handleOpenBoardFile = async (path: string) => {
    const tr = transportRef.current;
    if (!tr) return;
    try {
      const content = await tr.readFile(path);
      setTargetFilePath(path);
      setManualCode(content);
      setDetached(true);
      setStageTab('code');
      setCodeView('python');
      notify(locale === 'de' ? `${path} geöffnet` : `Opened ${path}`, 'ok');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      appendConsole({ kind: 'err', text: `Read ${path} failed: ${msg}` });
      notify(locale === 'de' ? `Lesen von ${path} fehlgeschlagen` : `Failed to read ${path}`, 'err');
    }
  };

  const handleDeleteBoardFile = async (path: string) => {
    const tr = transportRef.current;
    if (!tr) return;
    const safePath = sanitizeBoardFilePath(path);
    if (!safePath) {
      notify(locale === 'de' ? 'Ungültiger Dateiname' : 'Invalid filename', 'err');
      return;
    }
    try {
      await tr.deleteFile(safePath);
      setInspectedFiles((prev) => prev.filter((f) => f.path !== safePath));
      if (targetFilePath === safePath) setTargetFilePath('main.py');
      notify(locale === 'de' ? `${safePath} gelöscht` : `Deleted ${safePath}`, 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      appendConsole({ kind: 'err', text: `Delete ${safePath} failed: ${msg}` });
      notify(locale === 'de' ? `Löschen von ${safePath} fehlgeschlagen` : `Failed to delete ${safePath}`, 'err');
    }
  };

  const handleRunSnippet = async () => {
    const tr = transportRef.current;
    if (!tr) return;
    setIsRunningCode(true);
    try {
      await tr.runSnippet(activeCode);
      appendConsole({ kind: 'sys', text: t.programming.runSuccess });
      notify(t.feedback.snippetExecuted, 'ok');
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
      notify(locale === 'de' ? 'Ausführung fehlgeschlagen' : 'Execution failed', 'err');
    } finally {
      setIsRunningCode(false);
    }
  };

  const handleUploadMain = async (overridePath?: string) => {
    const tr = transportRef.current;
    if (!tr) return;
    const rawDest = (overridePath ?? (detached ? targetFilePath : 'main.py')).trim() || 'main.py';
    const dest = sanitizeBoardFilePath(rawDest);
    if (!dest) {
      notify(
        locale === 'de'
          ? 'Ungültiger Dateiname (nur Buchstaben, Zahlen, ., _, -, / erlaubt)'
          : 'Invalid filename (use letters, numbers, ., _, -, / only)',
        'err'
      );
      return;
    }
    if (dest === 'boot.py') {
      const confirmed = window.confirm(
        locale === 'de'
          ? 'Achtung: boot.py wirklich überschreiben? Fehler in boot.py können den Start des Boards blockieren.'
          : 'Warning: Overwrite boot.py? Errors in boot.py can prevent the board from booting properly.'
      );
      if (!confirmed) return;
    }
    setIsUploading(true);
    try {
      await tr.uploadFile(dest, activeCode);
      appendConsole({ kind: 'sys', text: `Uploaded ${dest} via Raw REPL.` });
      notify(
        locale === 'de' ? `${dest} gespeichert` : `Uploaded ${dest}`,
        'ok'
      );
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
      notify(locale === 'de' ? 'Upload fehlgeschlagen' : 'Upload failed', 'err');
    } finally {
      setIsUploading(false);
    }
  };

  const handleAdaptScriptWithAi = async () => {
    setIsAiBusy(true);
    try {
      const adapted = await adaptScriptToPortsWithByok(byokSettings, activeCode, activeBoard);
      setDetached(true);
      setManualCode(adapted);
      appendConsole({ kind: 'sys', text: `Adapted script to ${activeBoard.name}.` });
      notify(
        locale === 'de'
          ? `Skript an ${activeBoard.name} angepasst`
          : `Adapted script to ${activeBoard.name}`,
        'ok'
      );
    } catch (err) {
      appendConsole({ kind: 'err', text: String(err) });
    } finally {
      setIsAiBusy(false);
    }
  };

  // Execute structured AI Assistant actions safely inside the workbench/console
  const handleExecuteAiAction = async (act: RoboBenchAiAction): Promise<string> => {
    const tr = transportRef.current;
    switch (act.action) {
      case 'run_scan':
        return handleRunFullScan();
      case 'read_sensors':
        return handleReadLiveSensors(undefined, undefined, false);
      case 'ping_repl': {
        if (!tr) throw new Error('Not connected.');
        const res = await tr.pingRepl();
        return res.ok ? `Pong (${res.latencyMs} ms)` : 'No pong';
      }
      case 'run_snippet': {
        if (!tr) throw new Error('Not connected.');
        setConsoleOpen(true);
        const out = await tr.runSnippet(act.code);
        notify(t.feedback.snippetExecuted, 'ok');
        return out.trim() ? out.trim().slice(0, 120) : 'Snippet executed';
      }
      case 'insert_code': {
        setDetached(true);
        setManualCode(act.code);
        setStageTab('code');
        setCodeView('python');
        notify(locale === 'de' ? 'In Code-Editor geladen' : 'Loaded into Code editor', 'ok');
        return 'Loaded into Code editor';
      }
      case 'upload_main': {
        if (!tr) throw new Error('Not connected.');
        await tr.uploadFile('main.py', act.code);
        notify(t.feedback.uploadedMain, 'ok');
        return 'Uploaded main.py';
      }
      case 'set_motor':
        await handleSetMotor(act.motorId, act.speed);
        return `${act.motorId} -> ${act.speed}%`;
      case 'set_servo':
        await handleSetServo(act.servoId, act.angle);
        return `${act.servoId} -> ${act.angle}°`;
      case 'beep_buzzer':
        await handleBeepBuzzer();
        return 'Buzzer beeped';
      case 'estop':
        await handleEmergencyStop();
        return 'E-STOP executed';
      case 'create_custom_part': {
        const partId = act.partId || `ai-part-${Date.now().toString(36)}`;
        const newPart: AiCustomPart = {
          id: partId,
          name: act.name,
          pins: act.pins || 'Custom',
          kind: act.kind ?? 'module',
          description: act.description,
          controls: Array.isArray(act.controls) ? act.controls : [],
        };
        setCustomAiParts((prev) => {
          const exists = prev.some((p) => p.id === partId);
          return exists ? prev.map((p) => (p.id === partId ? newPart : p)) : [...prev, newPart];
        });
        setSelectedPartId(partId);
        setStageTab('hardware');
        setHardwareView('parts');
        notify(
          locale === 'de'
            ? `Steuerung „${newPart.name}“ erstellt`
            : `Created control "${newPart.name}"`,
          'ok'
        );
        return `Created ${newPart.name}`;
      }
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
        void handleReadLiveSensors(next, undefined, true).catch(() => undefined);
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

  const partMeta = useMemo(() => {
    const pfx = activeBoard.pinPrefix ?? 'GP';
    const motor = activeBoard.motors.find((m) => m.id === selectedPartId);
    if (motor)
      return {
        title: motor.label,
        sub: `${pfx}${motor.pinA} / ${pfx}${motor.pinB} · PWM ${motor.pwmFreq} Hz`,
      };
    const servo = activeBoard.servos.find((s) => s.id === selectedPartId);
    if (servo) return { title: servo.label, sub: `${pfx}${servo.pin} · 50 Hz Servo PWM` };
    const btn = activeBoard.buttons.find((b) => b.id === selectedPartId);
    if (btn) return { title: btn.label, sub: `${pfx}${btn.pin} · Active-Low Pull-Up` };
    if (selectedPartId === 'sensor-ultra')
      return { title: 'Ultrasonic (HC-SR04)', sub: 'GP3 TRIG / GP2 ECHO' };
    if (selectedPartId === 'sensor-color')
      return { title: 'Color Sensor (VEML6040)', sub: 'SoftI2C GP6/GP26 @ 0x10' };
    if (selectedPartId === 'sensor-reflect')
      return { title: 'IR Reflectance Sensor', sub: 'ADC Input' };
    if (selectedPartId === 'NEOPIXEL')
      return {
        title: 'Onboard NeoPixel RGB',
        sub: `${pfx}${activeBoard.neopixel?.pin ?? 18}`,
      };
    if (selectedPartId === 'BUZZER')
      return { title: 'Piezo Buzzer', sub: `${pfx}${activeBoard.buzzer?.pin ?? 22}` };
    const grove = activeBoard.grovePorts.find((g) => g.id === selectedPartId);
    if (grove)
      return {
        title: grove.label,
        sub: `${pfx}${grove.pins[0]} / ${pfx}${grove.pins[1]} · ${grove.capabilities.join(', ')}`,
      };
    const draft = appliedDraftItems.find((d) => d.id === selectedPartId);
    if (draft) return { title: draft.deviceName, sub: `${draft.portOrPins} · Draft` };
    const customPart = customAiParts.find((p) => p.id === selectedPartId);
    if (customPart) {
      return {
        title: customPart.name,
        sub: `${customPart.pins} · ${locale === 'de' ? 'KI-Steuerung' : 'AI Control'}`,
      };
    }
    const probed = i2cDevices.find((d) => `i2c-${d.busId}-${d.address}` === selectedPartId);
    if (probed) {
      return {
        title: probed.knownName ?? `I2C Device ${probed.hexAddress}`,
        sub: `${probed.soft ? 'SoftI2C' : 'I2C'} · ${pfx}${probed.sda}/${pfx}${probed.scl} @ ${probed.hexAddress}`,
      };
    }
    return { title: activeBoard.name, sub: activeBoard.mcu };
  }, [activeBoard, selectedPartId, appliedDraftItems, customAiParts, i2cDevices, locale]);

  const serialErrorSummary = lastSerialError
    ? lastSerialError.code === 'port_busy'
      ? t.troubleshoot.errPortBusy
      : lastSerialError.code === 'repl_timeout'
        ? t.troubleshoot.errTimeout
        : t.troubleshoot.errUnknown
    : null;

  const handleOpenFromStart = async (startSimulated = false) => {
    try {
      window.localStorage.setItem(ENTRY_STORAGE_KEY, '1');
    } catch {
      // Ignore
    }
    setMobileNoticeDismissed(false);
    setEnteredWorkbench(true);
    setStageTab('hardware');
    if (startSimulated && connectionState !== 'simulated') {
      await handleToggleSimulate();
    }
  };

  const showMobileNotice = enteredWorkbench && isSmartphone && !mobileNoticeDismissed;

  if (!enteredWorkbench) {
    return (
      <>
        <EntryGate onOpenWorkbench={(sim) => void handleOpenFromStart(sim)} onOpenLegal={setLegalModal} />
        <Suspense fallback={null}>
          <LegalModal kind={legalModal} onClose={() => setLegalModal(null)} />
        </Suspense>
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
        aiChatOpen={aiChatOpen}
        onToggleRules={() => {
          setRulesDrawerOpen((v) => {
            if (!v) setAiChatOpen(false);
            return !v;
          });
        }}
        onToggleAiChat={() => {
          setAiChatOpen((v) => {
            if (!v) setRulesDrawerOpen(false);
            return !v;
          });
        }}
        onConnectSerial={handleConnectSerial}
        onDisconnect={() => void teardownTransport(false)}
        onToggleSimulate={handleToggleSimulate}
        onScanHardware={() => void handleRunFullScan().catch(() => undefined)}
        onInspectFiles={handleInspectFiles}
        onEmergencyStop={handleEmergencyStop}
        onSoftReset={handleSoftReset}
        onOpenStartPage={() => setEnteredWorkbench(false)}
        onOpenWelcome={() => setWelcomeOpen(true)}
        onStartTour={handleStartTour}
        onOpenHelp={() => setHelpOpen(true)}
        onOpenByok={() => setByokOpen(true)}
        hasByokKey={hasByokReady}
      />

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
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => void handleToggleSimulate()}
          >
            {t.connection.simulate}
          </button>
        </div>
      )}

      {lastSerialError && serialErrorSummary && connectionState === 'disconnected' && (
        <div style={{ padding: '8px 16px', borderBottom: '1px solid var(--border-subtle)' }}>
          <ErrorNotice
            summary={serialErrorSummary}
            details={lastSerialError.rawMessage}
            tone="warn"
            onDismiss={() => setLastSerialError(null)}
          />
        </div>
      )}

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

      <div className="workbench-body">
        <PortRail
          board={activeBoard}
          connectionState={connectionState}
          telemetry={telemetry}
          detectedSensorIds={detectedSensorIds}
          i2cDevices={i2cDevices}
          customAiParts={customAiParts}
          selectedPartId={selectedPartId}
          verificationMap={verificationMap}
          appliedDraftItems={appliedDraftItems}
          sensorPolling={sensorPolling}
          onSelectPart={(id) => {
            setSelectedPartId(id);
            if (stageTab !== 'hardware') setStageTab('hardware');
          }}
          onToggleManualSensor={handleToggleManualSensor}
          onReadSensorsNow={() => void handleReadLiveSensors(undefined, undefined, false).catch(() => undefined)}
          onToggleSensorPolling={() => setSensorPolling((v) => !v)}
        />

        <main className="center-stage">
          <div className="stage-tabbar">
            <div className="stage-tabs" role="tablist" data-tour="stage-tabs">
              <button
                type="button"
                role="tab"
                aria-selected={stageTab === 'hardware'}
                className={`stage-tab ${stageTab === 'hardware' ? 'active' : ''}`}
                onClick={() => setStageTab('hardware')}
              >
                <Cpu size={14} />
                <span>{t.app.tabHardware}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={stageTab === 'scan'}
                className={`stage-tab ${stageTab === 'scan' ? 'active' : ''}`}
                onClick={() => setStageTab('scan')}
              >
                <Radar size={14} />
                <span>{t.app.tabScanAi}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={stageTab === 'code'}
                className={`stage-tab ${stageTab === 'code' ? 'active' : ''}`}
                onClick={() => setStageTab('code')}
              >
                <Code2 size={14} />
                <span>{t.app.tabCode}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={stageTab === 'overview'}
                className={`stage-tab ${stageTab === 'overview' ? 'active' : ''}`}
                onClick={() => setStageTab('overview')}
              >
                <Compass size={14} />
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
                  <Layers size={12} />
                  <span>{t.app.viewParts}</span>
                </button>
                <button
                  type="button"
                  className={hardwareView === 'schematic' ? 'active' : ''}
                  onClick={() => setHardwareView('schematic')}
                >
                  <Workflow size={12} />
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
                  <Blocks size={12} />
                  <span>{t.app.viewBlocks}</span>
                </button>
                <button
                  type="button"
                  className={codeView === 'python' ? 'active' : ''}
                  onClick={() => setCodeView('python')}
                >
                  <Code2 size={12} />
                  <span>{activeRuntime === 'arduino' ? 'Arduino C++' : t.app.viewPython}</span>
                </button>
              </div>
            )}
          </div>

          {stageTab === 'hardware' && (
            <div className="stage-scroll">
              <div className="stage-container">
                <div className="part-stage-header">
                  <div>
                    <h1 className="part-stage-title" style={{ margin: 0 }}>
                      {hardwareView === 'schematic' ? activeBoard.name : partMeta.title}
                    </h1>
                    <div className="part-stage-sub mono">
                      {hardwareView === 'schematic' ? activeBoard.mcu : partMeta.sub}
                    </div>
                  </div>
                </div>

                {!isActive && <div className="notice-box">{t.hardware.noActiveConnection}</div>}

                <Suspense fallback={null}>
                {hardwareView === 'parts' ? (
                  <RealisticPartStage
                    board={activeBoard}
                    connectionState={connectionState}
                    selectedPartId={selectedPartId}
                    telemetry={telemetry}
                    i2cDevices={i2cDevices}
                    customAiParts={customAiParts}
                    isActive={isActive}
                    sensorPolling={sensorPolling}
                    verificationMap={verificationMap}
                    appliedDraftItems={appliedDraftItems}
                    onSetVerification={(id, state) =>
                      setVerificationMap((prev) => ({ ...prev, [id]: state }))
                    }
                    onSetMotor={(id, pct) =>
                      void handleSetMotor(id, pct).catch((e) =>
                        appendConsole({ kind: 'err', text: String(e) })
                      )
                    }
                    onPulseMotor={handlePulseMotor}
                    onSetServo={(id, deg) =>
                      void handleSetServo(id, deg).catch((e) =>
                        appendConsole({ kind: 'err', text: String(e) })
                      )
                    }
                    onSweepServo={handleSweepServo}
                    onBeepBuzzer={handleBeepBuzzer}
                    onSetNeoPixel={handleSetNeoPixel}
                    onReadSensorsNow={() =>
                      void handleReadLiveSensors(undefined, undefined, false).catch(() => undefined)
                    }
                    onToggleSensorPolling={() => setSensorPolling((v) => !v)}
                    onProbeI2CRegs={handleProbeI2CRegs}
                    onSuggestDriver={handleSuggestDriver}
                    onRunCustomCode={async (code) => {
                      const tr = transportRef.current;
                      if (!tr) throw new Error('Not connected.');
                      const out = await tr.runSnippet(code);
                      notify(t.feedback.snippetExecuted, 'ok');
                      return out;
                    }}
                    onOpenCustomCodeInEditor={(code) => {
                      setDetached(true);
                      setManualCode(code);
                      setStageTab('code');
                      setCodeView('python');
                    }}
                    onDeleteCustomAiPart={(id) => {
                      setCustomAiParts((prev) => prev.filter((p) => p.id !== id));
                      if (selectedPartId === id) setSelectedPartId('M1');
                    }}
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
                </Suspense>
              </div>
            </div>
          )}

          {stageTab === 'scan' && (
            <Suspense fallback={null}>
            <ScanAndAiStage
              runtime={activeRuntime}
              isActive={isActive}
              isScanning={isScanning}
              scanError={scanError}
              onDismissScanError={() => setScanError(null)}
              systemInfo={systemInfo}
              i2cDevices={i2cDevices}
              inspectedFiles={inspectedFiles}
              deltaSamples={deltaSamples}
              hasBaseline={baselineSamples !== null}
              onRunFullScan={() => void handleRunFullScan().catch(() => undefined)}
              onProbeI2CRegs={handleProbeI2CRegs}
              onSuggestDriver={handleSuggestDriver}
              onOpenBoardFile={(path) => void handleOpenBoardFile(path)}
              onDeleteBoardFile={(path) => void handleDeleteBoardFile(path)}
              onCaptureBaseline={handleCaptureBaseline}
              onSampleDelta={handleSampleDelta}
              hasByokKey={hasByokReady}
              isAnalyzingPhoto={isAnalyzingPhoto}
              photoError={photoError}
              onDismissPhotoError={() => setPhotoError(null)}
              wiringDraft={wiringDraft}
              onAnalyzePhoto={handleAnalyzePhoto}
              onLoadDemoDraft={handleLoadDemoDraft}
              onUpdateDraftAssignment={handleUpdateDraftAssignment}
              onApplyDraftToPanel={handleApplyDraftToPanel}
              onInsertDriverSnippet={(snippet) => {
                setDetached(true);
                setManualCode(snippet);
                setStageTab('code');
                setCodeView('python');
              }}
              onOpenByok={() => setByokOpen(true)}
            />
            </Suspense>
          )}

          {stageTab === 'code' && (
            <Suspense fallback={null}>
            {codeView === 'blocks' ? (
              <ScratchBlocksStage
                runtime={activeRuntime}
                blocks={blocks}
                onChangeBlocks={(next) => {
                  setBlocks(next);
                  setCodeSource('blocks');
                }}
                isActive={isActive}
                isRunningBlocks={isRunningBlocks}
                isUploading={isUploading}
                activeBlockId={activeBlockId}
                onRunBlocks={handleRunBlocks}
                onStopBlocks={stopRunningBlocks}
                onUploadMain={() => void handleUploadMain('main.py')}
                onOpenCodeTab={() => setCodeView('python')}
              />
            ) : (
              <CodeStage
                runtime={activeRuntime}
                isActive={isActive}
                code={activeCode}
                targetFilePath={targetFilePath}
                onChangeTargetFilePath={setTargetFilePath}
                detached={detached}
                isRunningCode={isRunningCode}
                isUploading={isUploading}
                onChangeCode={setManualCode}
                onToggleDetached={handleToggleDetached}
                onRunSnippet={handleRunSnippet}
                onUploadMain={() => void handleUploadMain()}
                onAdaptScriptWithAi={handleAdaptScriptWithAi}
                onNotify={notify}
                isAiBusy={isAiBusy}
                hasByokKey={hasByokReady}
              />
            )}
            </Suspense>
          )}

          {stageTab === 'overview' && (
            <div className="stage-scroll">
              <div className="stage-container">
                <div>
                  <h1 className="part-stage-title" style={{ margin: 0 }}>{t.app.tabOverview}</h1>
                  <div className="part-stage-sub">{t.app.entryTagline}</div>
                </div>
                <OverviewContent
                  onSelectFeature={(target) => setStageTab(target)}
                  onStartTour={handleStartTour}
                />
              </div>
            </div>
          )}
        </main>

        <Suspense fallback={null}>
          {rulesDrawerOpen && (
            <RulesDrawer
              open={rulesDrawerOpen}
              isActive={isActive}
              isUploading={isUploading}
              rules={rules}
              onChangeRules={(next) => {
                setRules(next);
                setCodeSource('rules');
              }}
              onResetPresetRules={() => {
                setRules(DEFAULT_WRO_RULES);
                setCodeSource('rules');
                notify(t.programming.resetPresetRules, 'info');
              }}
              onUploadMain={() => void handleUploadMain('main.py')}
              onClose={() => setRulesDrawerOpen(false)}
            />
          )}

          {aiChatOpen && (
            <AiChatDrawer
              open={aiChatOpen}
              messages={aiChatMessages}
              onChangeMessages={setAiChatMessages}
              debugContext={debugContext}
              byokSettings={byokSettings}
              hasByokKey={hasByokReady}
              isActive={isActive}
              onExecuteAction={handleExecuteAiAction}
              onOpenByok={() => setByokOpen(true)}
              onRecordAiError={setLastAiError}
              onClose={() => setAiChatOpen(false)}
            />
          )}
        </Suspense>
      </div>

      <BottomBar
        consoleOpen={consoleOpen}
        onToggleConsole={() => setConsoleOpen((v) => !v)}
        consoleEntries={consoleEntries}
        onClearConsole={() => setConsoleEntries([])}
        isActive={isActive}
        onSendRepl={(line) => void transportRef.current?.sendReplCommand(line)}
        onOpenLegal={setLegalModal}
      />

      <Suspense fallback={null}>
        {byokOpen && (
          <ByokDrawer
            open={byokOpen}
            settings={byokSettings}
            onSave={handleSaveByok}
            onClearKey={handleClearByok}
            onNotify={notify}
            onClose={() => setByokOpen(false)}
          />
        )}

        {boardManagerOpen && (
          <BoardManagerModal
            open={boardManagerOpen}
            boards={boards}
            activeBoardId={activeBoard.id}
            onSelectBoard={setActiveBoardId}
            onSaveCustomBoard={handleSaveCustomBoard}
            onDeleteCustomBoard={handleDeleteCustomBoard}
            onNotify={notify}
            onClose={() => setBoardManagerOpen(false)}
          />
        )}

        {legalModal && <LegalModal kind={legalModal} onClose={() => setLegalModal(null)} />}

        {helpOpen && (
          <HelpModal
            open={helpOpen}
            debugContext={debugContext}
            byokSettings={byokSettings}
            hasByokKey={hasByokReady}
            webSerialAllowed={webSerialAllowed}
            isActive={isActive}
            lastSerialError={lastSerialError}
            onPingRepl={async () => {
              if (!transportRef.current) throw new Error('Not connected.');
              return transportRef.current.pingRepl();
            }}
            onForceInterrupt={handleEmergencyStop}
            onRetryConnect={handleConnectSerial}
            onStartSimulate={() => void handleToggleSimulate()}
            onOpenWelcome={() => setWelcomeOpen(true)}
            onStartTour={handleStartTour}
            onRecordAiError={setLastAiError}
            onNotify={notify}
            onClose={() => setHelpOpen(false)}
          />
        )}

        {showMobileNotice && (
          <MobileNoticeModal
            open={showMobileNotice}
            onBackToStart={() => setEnteredWorkbench(false)}
            onContinue={() => setMobileNoticeDismissed(true)}
          />
        )}

        {welcomeOpen && !showMobileNotice && (
          <WelcomeModal
            open={welcomeOpen && !showMobileNotice}
            onStartTour={handleStartTour}
            onClose={handleCloseWelcome}
          />
        )}

        {tourOpen && (
          <GuidedTour
            open={tourOpen}
            steps={tourSteps}
            onClose={() => setTourOpen(false)}
          />
        )}
      </Suspense>

      <ToastHost toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};
