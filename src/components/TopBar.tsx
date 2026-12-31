import React, { useEffect, useRef, useState } from 'react';
import {
  Cpu,
  FileSearch,
  Github,
  KeyRound,
  MoreHorizontal,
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
  const [toolsOpen, setToolsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const isActive = connectionState === 'connected' || connectionState === 'simulated';

  useEffect(() => {
    if (!toolsOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [toolsOpen]);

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
      {/* Cluster 1: Brand, Board & Connection */}
      <div className="topbar-cluster">
        <div className="brand-mark" title={`${APP_CONFIG.appName} v${APP_CONFIG.version} — ${t.app.subtitle}`}>
          <Cpu size={14} color="#3B82F6" />
          <span>{APP_CONFIG.appName}</span>
        </div>

        <select
          className="select"
          style={{ maxWidth: 185 }}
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

        <button
          className="btn btn-icon btn-ghost"
          onClick={onOpenBoardManager}
          title={t.boards.modalTitle}
          aria-label={t.boards.modalTitle}
        >
          <SlidersHorizontal size={14} />
        </button>

        <div className="topbar-divider" />

        <span className="conn-indicator" data-state={connectionState}>
          <span className="status-dot" />
          <span>{statusLabel}</span>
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
          className={`btn ${connectionState === 'simulated' ? 'btn-active' : 'btn-ghost'}`}
          onClick={onToggleSimulate}
        >
          <Play size={12} />
          <span>{connectionState === 'simulated' ? t.connection.exitSim : t.connection.simulate}</span>
        </button>
      </div>

      {/* Cluster 2: Scan, E-STOP & Secondary Device Tools Menu */}
      <div className="topbar-cluster topbar-cluster-center">
        <button className="btn" onClick={onScanHardware} disabled={!isActive || isScanning}>
          <Radar size={13} />
          <span>{isScanning ? t.scan.scanning : t.connection.scanHardware}</span>
        </button>

        <button
          className="btn btn-danger"
          onClick={onEmergencyStop}
          disabled={!isActive}
          title={t.connection.estopTitle}
        >
          <OctagonX size={13} />
          <span>{t.connection.estop}</span>
        </button>

        <div className="menu-anchor" ref={menuRef}>
          <button
            className="btn btn-icon btn-ghost"
            onClick={() => setToolsOpen((v) => !v)}
            title={t.hardware.moreTools}
            aria-label={t.hardware.moreTools}
            aria-expanded={toolsOpen}
          >
            <MoreHorizontal size={15} />
          </button>

          {toolsOpen && (
            <div className="menu-popover" role="menu">
              <button
                className="menu-item"
                role="menuitem"
                disabled={!isActive || isScanning}
                onClick={() => {
                  setToolsOpen(false);
                  onInspectFiles();
                }}
              >
                <FileSearch size={13} />
                <span>{t.connection.inspectFiles}</span>
              </button>
              <button
                className="menu-item"
                role="menuitem"
                disabled={!isActive}
                onClick={() => {
                  setToolsOpen(false);
                  onSoftReset();
                }}
              >
                <RotateCcw size={13} />
                <span>{t.connection.softReset}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Cluster 3: BYOK AI, Language & GitHub */}
      <div className="topbar-cluster topbar-cluster-right">
        <button
          className={`btn ${hasByokKey ? 'btn-active' : 'btn-ghost'}`}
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
          className="btn btn-ghost"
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
