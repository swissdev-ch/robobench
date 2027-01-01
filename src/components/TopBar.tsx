import React, { useEffect, useRef, useState } from 'react';
import {
  Compass,
  Cpu,
  Download,
  FileSearch,
  GitBranch,
  Github,
  HelpCircle,
  Info,
  KeyRound,
  Loader2,
  MessageSquareCode,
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
import { usePwaInstall } from '../pwa/usePwaInstall';
import type { ConnectionState } from '../serial/types';

interface TopBarProps {
  boards: BoardProfile[];
  activeBoardId: string;
  onSelectBoard: (id: string) => void;
  onOpenBoardManager: () => void;
  connectionState: ConnectionState;
  webSerialAllowed: boolean;
  isScanning: boolean;
  rulesOpen: boolean;
  aiChatOpen: boolean;
  onToggleRules: () => void;
  onToggleAiChat: () => void;
  onConnectSerial: () => void;
  onDisconnect: () => void;
  onToggleSimulate: () => void;
  onScanHardware: () => void;
  onInspectFiles: () => void;
  onEmergencyStop: () => void;
  onSoftReset: () => void;
  onOpenStartPage: () => void;
  onOpenWelcome: () => void;
  onStartTour: () => void;
  onOpenHelp: () => void;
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
  rulesOpen,
  aiChatOpen,
  onToggleRules,
  onToggleAiChat,
  onConnectSerial,
  onDisconnect,
  onToggleSimulate,
  onScanHardware,
  onInspectFiles,
  onEmergencyStop,
  onSoftReset,
  onOpenStartPage,
  onOpenWelcome,
  onStartTour,
  onOpenHelp,
  onOpenByok,
  hasByokKey,
}) => {
  const { locale, setLocale, t } = useI18n();
  const { canInstall, promptInstall } = usePwaInstall();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const isActive = connectionState === 'connected' || connectionState === 'simulated';

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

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
      {/* Left: Brand, Board & Connection */}
      <div className="topbar-group">
        <div className="brand-mark" title={`${APP_CONFIG.appName} v${APP_CONFIG.version}`}>
          <Cpu size={16} color="#3B82F6" />
          <span>{APP_CONFIG.appName}</span>
        </div>

        <div className="topbar-group" data-tour="connection">
          <select
            className="select"
            style={{ maxWidth: 196 }}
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
            type="button"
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
            <button type="button" className="btn" onClick={onDisconnect}>
              <Unplug size={13} />
              <span>{t.connection.disconnect}</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={onConnectSerial}
              disabled={!webSerialAllowed || connectionState === 'connecting'}
              title={!webSerialAllowed ? t.connection.webSerialUnsupported : t.connection.connectPico}
            >
              {connectionState === 'connecting' ? (
                <Loader2 size={13} className="icon-spin" />
              ) : (
                <Plug size={13} />
              )}
              <span>
                {connectionState === 'connecting'
                  ? t.connection.connecting
                  : locale === 'de'
                    ? 'Verbinden'
                    : 'Connect'}
              </span>
            </button>
          )}

          <button
            type="button"
            className={`btn ${connectionState === 'simulated' ? 'btn-active' : 'btn-ghost'}`}
            onClick={onToggleSimulate}
            title={
              locale === 'de'
                ? 'Ohne echte Hardware im Simulationsmodus testen'
                : 'Test without physical hardware in Simulation mode'
            }
          >
            <Play size={12} />
            <span>{connectionState === 'simulated' ? t.connection.exitSim : t.connection.simulate}</span>
          </button>
        </div>
      </div>

      {/* Right: Tools, Language, Star on GitHub & Overflow */}
      <div className="topbar-group">
        <div className="topbar-group" data-tour="assist-tools">
          <button
            type="button"
            className="btn"
            onClick={onScanHardware}
            disabled={!isActive || isScanning}
            title={t.scan.stage1Desc}
          >
            {isScanning ? <Loader2 size={13} className="icon-spin" /> : <Radar size={13} />}
            <span>{isScanning ? t.scan.scanning : t.connection.scanHardware}</span>
          </button>

          <button
            type="button"
            className={`btn ${rulesOpen ? 'btn-active' : 'btn-ghost'}`}
            onClick={onToggleRules}
            title={t.programming.tabRules}
          >
            <GitBranch size={13} />
            <span>{t.app.rulesDrawer}</span>
          </button>

          <button
            type="button"
            className={`btn ${aiChatOpen ? 'btn-active' : 'btn-ghost'}`}
            onClick={onToggleAiChat}
            title={t.app.aiChatDrawer}
          >
            <MessageSquareCode size={13} />
            <span>{t.app.aiChatDrawer}</span>
          </button>

          <button
            type="button"
            className={`btn btn-icon ${hasByokKey ? 'btn-active' : 'btn-ghost'}`}
            onClick={onOpenByok}
            title={t.byok.drawerTitle}
            aria-label={t.byok.drawerTitle}
          >
            <KeyRound size={14} />
          </button>

          <button
            type="button"
            className="btn btn-icon btn-ghost"
            onClick={onOpenHelp}
            title={t.app.tabHelp}
            aria-label={t.app.tabHelp}
          >
            <HelpCircle size={15} />
          </button>
        </div>

        <div className="topbar-divider" />

        <div className="seg-toggle seg-toggle-sm" role="group" aria-label="Language">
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
          title={t.app.starOnGithub}
          aria-label={t.app.starOnGithub}
        >
          <Github size={14} />
          <span className="topbar-gh-label">{t.app.starOnGithub}</span>
        </a>

        <div className="menu-anchor" ref={menuRef}>
          <button
            type="button"
            className="btn btn-icon btn-ghost"
            onClick={() => setMenuOpen((v) => !v)}
            title={t.hardware.moreTools}
            aria-label={t.hardware.moreTools}
            aria-expanded={menuOpen}
          >
            <MoreHorizontal size={16} />
          </button>

          {menuOpen && (
            <div className="menu-popover" role="menu">
              <button
                type="button"
                className="menu-item danger"
                role="menuitem"
                disabled={!isActive}
                onClick={() => {
                  setMenuOpen(false);
                  onEmergencyStop();
                }}
              >
                <OctagonX size={14} />
                <span>{t.connection.estop}</span>
              </button>
              <button
                type="button"
                className="menu-item"
                role="menuitem"
                disabled={!isActive}
                onClick={() => {
                  setMenuOpen(false);
                  onSoftReset();
                }}
              >
                <RotateCcw size={14} />
                <span>{t.connection.softReset}</span>
              </button>
              <button
                type="button"
                className="menu-item"
                role="menuitem"
                disabled={!isActive || isScanning}
                onClick={() => {
                  setMenuOpen(false);
                  onInspectFiles();
                }}
              >
                <FileSearch size={14} />
                <span>{t.connection.inspectFiles}</span>
              </button>
              <div className="menu-sep" />
              <button
                type="button"
                className="menu-item"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenStartPage();
                }}
              >
                <Cpu size={14} />
                <span>{t.app.startPageLabel}</span>
              </button>
              <button
                type="button"
                className="menu-item"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenWelcome();
                }}
              >
                <Info size={14} />
                <span>{t.app.welcomeMenuLabel}</span>
              </button>
              <button
                type="button"
                className="menu-item"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onStartTour();
                }}
              >
                <Compass size={14} />
                <span>{t.welcome.startTour}</span>
              </button>
              {canInstall && (
                <>
                  <div className="menu-sep" />
                  <button
                    type="button"
                    className="menu-item"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      void promptInstall();
                    }}
                  >
                    <Download size={14} />
                    <span>{locale === 'de' ? 'Als App installieren' : 'Install App (PWA)'}</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
