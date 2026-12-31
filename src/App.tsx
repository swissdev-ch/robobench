import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  adaptScriptToPortsWithByok,
  analyzeWiringPhotoWithByok,
  createDemoWiringDraft,
  suggestDriverWithByok,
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
import { BoardManagerModal } from './components/BoardManagerModal';
import { ByokDrawer } from './components/ByokDrawer';
import { Footer } from './components/Footer';
import { HardwarePanel, type HardwareTabId } from './components/HardwarePanel';
import { LegalModal, type LegalModalKind } from './components/LegalModal';
import { ProgrammingPanel, type ProgramTabId } from './components/ProgrammingPanel';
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
import { WebSerialTransport } from './serial/webSerialTransport';

const INITIAL_TELEMETRY: LiveTelemetry = {
  ultrasonicCm: 34.0,
  colorRgb: [48, 72, 196],
  colorLabel: 'blue',
  reflectanceAdc: 14200,
  reflectanceIsBlack: false,
  buttons: { BTN1: false, BTN2: false },
  motors: { M1: 0, M2: 0 },
  servos: { S1: 90, S2: 90, S3: 90, S4: 90 },
  neopixel: [0, 48, 96],
  buzzerActive: false,
  buzzerFreq: 0,
};

function nowTimestamp(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

export const App: React.FC = () => {
  const { t } = useI18n();
  const serialCapability = useMemo(() => checkWebSerialCapability(), []);
  const webSerialAllowed = serialCapability.supported && serialCapability.secureContext;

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

  // Connection & Transport
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const [simScenario, setSimScenario] = useState<SimScenarioId>('robo-pico-wro');
  const [simRulesRunning, setSimRulesRunning] = useState(false);
  const transportRef = useRef<MicroPythonTransport | null>(null);
  const simTransportRef = useRef<SimulatedPicoTransport | null>(null);

  // Telemetry & Verification State
  const [telemetry, setTelemetry] = useState<LiveTelemetry>(INITIAL_TELEMETRY);
  const [verificationMap, setVerificationMap] = useState<Record<string, VerificationState>>({});

  // Stage 1 Auto-Scan State
  const [isScanning, setIsScanning] = useState(false);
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

  // Programming Workspace
  const [hardwareTab, setHardwareTab] = useState<HardwareTabId>('bench');
  const [programTab, setProgramTab] = useState<ProgramTabId>('rules');
  const [rules, setRules] = useState<AutomationRule[]>(DEFAULT_WRO_RULES);
  const [detached, setDetached] = useState(false);
  const [manualCode, setManualCode] = useState(() =>
    generateMicroPythonFromRules(DEFAULT_WRO_RULES, ROBO_PICO_PROFILE)
  );
  const [isAiBusy, setIsAiBusy] = useState(false);

  const generatedCode = useMemo(
    () => generateMicroPythonFromRules(rules, activeBoard),
    [rules, activeBoard]
  );
  const activeCode = detached ? manualCode : generatedCode;

  // Console
  const [consoleEntries, setConsoleEntries] = useState<ConsoleEntry[]>([
    {
      id: 'init-1',
      ts: nowTimestamp(),
      kind: 'sys',
      text: 'RoboBench initialized. Connect a MicroPython board via USB Web Serial or click Simulate.',
    },
  ]);

  // Drawers & Modals
  const [byokSettings, setByokSettings] = useState<ByokSettings>(() => loadByokSettings());
  const [byokOpen, setByokOpen] = useState(false);
  const [boardManagerOpen, setBoardManagerOpen] = useState(false);
  const [legalModal, setLegalModal] = useState<LegalModalKind>(null);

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

  const teardownTransport = useCallback(async () => {
    setSimRulesRunning(false);
    const current = transportRef.current;
    transportRef.current = null;
    simTransportRef.current = null;
    if (current) {
      await current.disconnect();
    }
    setConnectionState('disconnected');
  }, []);

  // Connect real Pico via Web Serial
  const handleConnectSerial = async () => {
    try {
      await teardownTransport();
      setConnectionState('connecting');
      const transport = new WebSerialTransport({
        onConsole: appendConsole,
        onDisconnect: () => {
          transportRef.current = null;
          setConnectionState('disconnected');
        },
      });
      await transport.connect(activeBoard);
      transportRef.current = transport;
      setConnectionState('connected');
    } catch (err) {
      setConnectionState('disconnected');
      appendConsole({
        kind: 'err',
        text: err instanceof Error ? err.message : String(err),
      });
    }
  };

  // Toggle Simulated Mode
  const handleToggleSimulate = async () => {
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
  };

  const handleChangeSimScenario = (next: SimScenarioId) => {
    setSimScenario(next);
    simTransportRef.current?.setScenario(next);
    if (next === 'generic-rp2040') {
      setActiveBoardId('generic-micropython-rp2040');
    } else {
      setActiveBoardId(ROBO_PICO_PROFILE.id);
    }
    appendConsole({ kind: 'sys', text: `Switched virtual scenario -> ${next}` });
  };

  // Evaluate rules continuously when Simulated Rule Loop is active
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

  // Stage 1: Full Hardware Auto-Scan
  const handleRunFullScan = async () => {
    const tr = transportRef.current;
    if (!tr) return;
    setIsScanning(true);
    setHardwareTab('scan');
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

      // Mark detected known I2C color sensor as confirmed automatically
      if (devices.some((d) => d.address === 0x10)) {
        setVerificationMap((prev) => ({ ...prev, 'sensor-color': 'confirmed' }));
      }

      appendConsole({
        kind: 'sys',
        text: `Stage 1 scan complete: ${info.machine}, ${devices.length} I2C device(s), ${files.length} file(s).`,
      });
    } catch (err) {
      appendConsole({
        kind: 'err',
        text: `Hardware scan failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handleInspectFiles = async () => {
    const tr = transportRef.current;
    if (!tr) return;
    setIsScanning(true);
    setHardwareTab('scan');
    try {
      const files = await tr.inspectFilesystem();
      setInspectedFiles(files);
      appendConsole({ kind: 'sys', text: `Inspected ${files.length} file(s) on board filesystem.` });
    } catch (err) {
      appendConsole({
        kind: 'err',
        text: `Filesystem inspect failed: ${err instanceof Error ? err.message : String(err)}`,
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
      appendConsole({
        kind: 'sys',
        text: `Probed registers @ ${device.hexAddress}: ${JSON.stringify(regs)}`,
      });
    } catch (err) {
      appendConsole({
        kind: 'err',
        text: `Register probe failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  const handleSuggestDriver = async (device: ProbedI2CDevice) => {
    setProgramTab('code');
    if (hasByokReady) {
      setIsAiBusy(true);
      try {
        const snippet = await suggestDriverWithByok(byokSettings, device, activeBoard);
        setDetached(true);
        setManualCode(snippet);
        appendConsole({
          kind: 'sys',
          text: `BYOK AI generated driver probe for ${device.hexAddress}.`,
        });
        return;
      } catch (err) {
        appendConsole({
          kind: 'err',
          text: `BYOK driver assist failed (falling back to template): ${err instanceof Error ? err.message : String(err)}`,
        });
      } finally {
        setIsAiBusy(false);
      }
    }

    if (device.suggestedDriver) {
      setDetached(true);
      setManualCode(device.suggestedDriver);
      appendConsole({
        kind: 'sys',
        text: `Inserted registry probe/driver template for ${device.hexAddress}.`,
      });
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
      appendConsole({
        kind: 'sys',
        text: `Baseline captured across ${samples.length} GPIO/ADC pin(s). Trigger a sensor and click Sample Delta.`,
      });
    } catch (err) {
      appendConsole({
        kind: 'err',
        text: `Baseline capture failed: ${err instanceof Error ? err.message : String(err)}`,
      });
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
      const reactingPins = merged.filter((m) => m.reacting).map((m) => `GP${m.pin}`);
      appendConsole({
        kind: 'sys',
        text:
          reactingPins.length > 0
            ? `Activity delta detected on: ${reactingPins.join(', ')}`
            : 'No significant GPIO/ADC delta detected.',
      });
    } catch (err) {
      appendConsole({
        kind: 'err',
        text: `Delta scan failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  // Actuator & Stage 3 Verification Handlers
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
      appendConsole({ kind: 'err', text: `E-STOP error: ${err instanceof Error ? err.message : String(err)}` });
    }
  };

  const handleSoftReset = async () => {
    const tr = transportRef.current;
    if (!tr) return;
    try {
      await tr.softReset();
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

  // Stage 2 Photo / BYOK Analysis
  const handleAnalyzePhoto = async (imageDataUrl: string, notes: string) => {
    setPhotoError(null);
    setIsAnalyzingPhoto(true);
    try {
      const draft = await analyzeWiringPhotoWithByok(byokSettings, imageDataUrl, activeBoard, notes);
      setWiringDraft(draft);
      appendConsole({
        kind: 'sys',
        text: `Stage 2 BYOK draft received: ${draft.boardGuess} (${draft.pinAssignments.length} unverified items).`,
      });
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsAnalyzingPhoto(false);
    }
  };

  const handleLoadDemoDraft = () => {
    setPhotoError(null);
    const draft = createDemoWiringDraft(activeBoard);
    setWiringDraft(draft);
    appendConsole({
      kind: 'sys',
      text: 'Loaded Stage 2 demo wiring draft (all entries unverified — confirm in Stage 3).',
    });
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
    setAppliedDraftItems(
      wiringDraft.pinAssignments.map((item) => ({ ...item, verification: 'unverified' }))
    );
    setHardwareTab('bench');
    appendConsole({
      kind: 'sys',
      text: `Applied ${wiringDraft.pinAssignments.length} unverified draft item(s) to Hardware Panel for Stage 3 verification.`,
    });
  };

  // Programming Actions
  const handleToggleDetached = (nextDetached: boolean) => {
    if (nextDetached) {
      setManualCode(generatedCode);
    }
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
      appendConsole({ kind: 'sys', text: `BYOK AI adapted script to ${activeBoard.name} pins.` });
    } catch (err) {
      appendConsole({
        kind: 'err',
        text: `BYOK script adaptation failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setIsAiBusy(false);
    }
  };

  // Board Manager handlers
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
    if (activeBoardId === id) {
      setActiveBoardId(ROBO_PICO_PROFILE.id);
    }
  };

  // BYOK Settings Handlers
  const handleSaveByok = (next: ByokSettings) => {
    saveByokSettings(next);
    setByokSettings(next);
  };

  const handleClearByok = () => {
    clearByokKey();
    setByokSettings((prev) => ({ ...prev, apiKey: '' }));
  };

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
        onConnectSerial={handleConnectSerial}
        onDisconnect={teardownTransport}
        onToggleSimulate={handleToggleSimulate}
        onScanHardware={handleRunFullScan}
        onInspectFiles={handleInspectFiles}
        onEmergencyStop={handleEmergencyStop}
        onSoftReset={handleSoftReset}
        onOpenByok={() => setByokOpen(true)}
        hasByokKey={hasByokReady}
      />

      {/* Web Serial / HTTPS Gate Banner */}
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
          <button className="btn btn-sm btn-primary" onClick={handleToggleSimulate}>
            {t.connection.simulate}
          </button>
        </div>
      )}

      {/* Interactive Virtual Bench Strip in Simulated Mode */}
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

      {/* Main Split Engineering Workspace */}
      <main className="workbench-main">
        <HardwarePanel
          activeTab={hardwareTab}
          onChangeTab={setHardwareTab}
          board={activeBoard}
          connectionState={connectionState}
          telemetry={telemetry}
          verificationMap={verificationMap}
          onSetVerification={(id, state) =>
            setVerificationMap((prev) => ({ ...prev, [id]: state }))
          }
          onSetMotor={handleSetMotor}
          onPulseMotor={handlePulseMotor}
          onSetServo={handleSetServo}
          onSweepServo={handleSweepServo}
          onStopAllMotors={handleEmergencyStop}
          onBeepBuzzer={handleBeepBuzzer}
          onSetNeoPixel={handleSetNeoPixel}
          isScanning={isScanning}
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
          appliedDraftItems={appliedDraftItems}
          onAnalyzePhoto={handleAnalyzePhoto}
          onLoadDemoDraft={handleLoadDemoDraft}
          onUpdateDraftAssignment={handleUpdateDraftAssignment}
          onApplyDraftToPanel={handleApplyDraftToPanel}
          onInsertDriverSnippet={(snippet) => {
            setDetached(true);
            setManualCode(snippet);
            setProgramTab('code');
          }}
          onOpenByok={() => setByokOpen(true)}
        />

        <ProgrammingPanel
          activeTab={programTab}
          onChangeTab={setProgramTab}
          connectionState={connectionState}
          rules={rules}
          onChangeRules={setRules}
          onResetPresetRules={() => setRules(DEFAULT_WRO_RULES)}
          code={activeCode}
          detached={detached}
          onChangeCode={setManualCode}
          onToggleDetached={handleToggleDetached}
          onRunSnippet={handleRunSnippet}
          onUploadMain={handleUploadMain}
          onAdaptScriptWithAi={handleAdaptScriptWithAi}
          isAiBusy={isAiBusy}
          hasByokKey={hasByokReady}
          consoleEntries={consoleEntries}
          onClearConsole={() => setConsoleEntries([])}
          onSendRepl={(line) => void transportRef.current?.sendReplCommand(line)}
        />
      </main>

      <Footer onOpenLegal={setLegalModal} />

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
    </div>
  );
};
