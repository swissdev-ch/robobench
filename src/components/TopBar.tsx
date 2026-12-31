import React from 'react';
import {
  Cpu,
  FileSearch,
  Github,
  KeyRound,
  OctagonX,
  Play,
  Plug,
  Radar,
  RotateCcw,
  SlidersHorizontal,
  Unplug,
} from 'lucide-react';
import type { BoardProfile } from '../boards/types';
import { APP_CONFIG } from '../config/constants';
import { useI18n } from '../i18n';
import type { ConnectionState } from '../serial/types';

interface TopBarProps {
  boards: BoardProfile[];
  activeBoardId: string;
  onSelectBoard: (id: string) => void;
  onOpenBoardManager: () => void;
  connectionState: ConnectionState;
  webSerialAllowed: boolean;
  isScanning: boolean;
  onConnectSerial: () => void;
  onDisconnect: () => void;
  onToggleSimulate: () => void;
  onScanHardware: () => void;
  onInspectFiles: () => void;
  onEmergencyStop: () => void;
  onSoftReset: () => void;
  onOpenByok: () => void;
  hasByokKey: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  boards,
  activeBoardId,
  onSelectBoard,
  onOpenBoardManager,
  connectionState,
  webSerialAllowed,
  isScanning,
  onConnectSerial,
  onDisconnect,
  onToggleSimulate,
  onScanHardware,
  onInspectFiles,
  onEmergencyStop,
  onSoftReset,
  onOpenByok,
  hasByokKey,
}) => {
  const { locale, setLocale, t } = useI18n();
  const isActive = connectionState === 'connected' || connectionState === 'simulated';

  const statusLabel =
    connectionState === 'connected'
      ? t.connection.connected
      : connectionState === 'simulated'
        ? t.connection.simulated
        : connectionState === 'connecting'
          ? t.connection.connecting
          : t.connection.disconnected;

  return (
    <header className="topbar">
      <div className="topbar-group">
        <div className="brand-mark" title={t.app.subtitle}>
          <Cpu size={15} color="#3B82F6" />
          <span>{APP_CONFIG.appName}</span>
          <span className="brand-badge">v{APP_CONFIG.version}</span>
        </div>

        <div className="topbar-divider" />

        <select
          className="select"
          aria-label={t.app.manageBoards}
          value={activeBoardId}
          onChange={(e) => onSelectBoard(e.target.value)}
        >
          {boards.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>

        <button className="btn" onClick={onOpenBoardManager} title={t.boards.modalTitle}>
          <SlidersHorizontal size={13} />
          <span>{t.app.manageBoards}</span>
        </button>

        <div className="topbar-divider" />

        <span className="status-pill" data-state={connectionState}>
          <span className="status-dot" />
          {statusLabel}
        </span>

        {connectionState === 'connected' ? (
          <button className="btn" onClick={onDisconnect}>
            <Unplug size={13} />
            <span>{t.connection.disconnect}</span>
          </button>
        ) : (
          <button
            className="btn btn-primary"
            onClick={onConnectSerial}
            disabled={!webSerialAllowed || connectionState === 'connecting'}
            title={!webSerialAllowed ? t.connection.webSerialUnsupported : t.connection.connectPico}
          >
            <Plug size={13} />
            <span>{t.connection.connectPico}</span>
          </button>
        )}

        <button
          className={`btn ${connectionState === 'simulated' ? 'btn-active' : ''}`}
          onClick={onToggleSimulate}
        >
          <Play size={13} />
          <span>{connectionState === 'simulated' ? t.connection.exitSim : t.connection.simulate}</span>
        </button>

        <div className="topbar-divider" />

        <button className="btn" onClick={onScanHardware} disabled={!isActive || isScanning}>
          <Radar size={13} />
          <span>{isScanning ? t.scan.scanning : t.connection.scanHardware}</span>
        </button>

        <button className="btn" onClick={onInspectFiles} disabled={!isActive || isScanning}>
          <FileSearch size={13} />
          <span>{t.connection.inspectFiles}</span>
        </button>
      </div>

      <div className="topbar-group">
        <button
          className="btn btn-danger"
          onClick={onEmergencyStop}
          disabled={!isActive}
          title={t.connection.estopTitle}
        >
          <OctagonX size={13} />
          <span>{t.connection.estop}</span>
        </button>

        <button
          className="btn"
          onClick={onSoftReset}
          disabled={!isActive}
          title={t.connection.softResetTitle}
        >
          <RotateCcw size={13} />
          <span>{t.connection.softReset}</span>
        </button>

        <div className="topbar-divider" />

        <button
          className={`btn ${hasByokKey ? 'btn-active' : ''}`}
          onClick={onOpenByok}
          title={t.byok.drawerTitle}
        >
          <KeyRound size={13} />
          <span>{t.app.byokSettings}</span>
        </button>

        <div className="seg-toggle" role="group" aria-label="Language">
          <button
            type="button"
            className={locale === 'de' ? 'active' : ''}
            onClick={() => setLocale('de')}
          >
            DE
          </button>
          <button
            type="button"
            className={locale === 'en' ? 'active' : ''}
            onClick={() => setLocale('en')}
          >
            EN
          </button>
        </div>

        <a
          className="btn"
          href={APP_CONFIG.repoUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={APP_CONFIG.repoUrl}
        >
          <Github size={13} />
          <span>{t.app.starOnGithub}</span>
        </a>
      </div>
    </header>
  );
};
