import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  error: Error | null;
  showDetails: boolean;
}

const CHUNK_RELOAD_KEY = 'robobench_chunk_reload_ts';

function isChunkLoadError(err: Error): boolean {
  const msg = `${err.name} ${err.message}`.toLowerCase();
  return (
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('chunkloaderror') ||
    msg.includes('loading chunk')
  );
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null, showDetails: false };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error, showDetails: false };
  }

  componentDidCatch(error: Error): void {
    // If a fresh deployment replaced a lazy-loaded JS chunk, auto-reload cleanly once
    if (isChunkLoadError(error)) {
      try {
        const last = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
        if (Date.now() - last > 15000) {
          window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
          window.location.reload();
        }
      } catch {
        // Ignore storage errors
      }
    }
  }

  render(): React.ReactNode {
    const { error, showDetails } = this.state;
    if (!error) return this.props.children;

    const isChunk = isChunkLoadError(error);

    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
          background: 'var(--bg-canvas)',
          color: 'var(--text-primary)',
        }}
      >
        <div className="modal-box" style={{ maxWidth: 500 }}>
          <div className="modal-header">
            <div className="flex-row">
              <AlertTriangle size={16} color="#F59E0B" />
              <strong>
                {isChunk
                  ? 'Neue RoboBench-Version verfügbar'
                  : 'Unerwarteter UI-Fehler'}
              </strong>
            </div>
          </div>

          <div className="modal-body">
            <p className="welcome-copy" style={{ color: 'var(--text-primary)' }}>
              {isChunk
                ? 'RoboBench wurde aktualisiert, während dieser Tab offen war. Ein kurzes Neuladen lädt die aktuellen Dateien.'
                : 'Ein Bereich der Oberfläche ist abgestürzt. Du kannst versuchen weiterzuarbeiten oder die Seite neu laden.'}
            </p>

            {showDetails && (
              <pre className="error-notice-details">
                {error.stack || error.message}
              </pre>
            )}
          </div>

          <div className="modal-footer" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => this.setState((prev) => ({ ...prev, showDetails: !prev.showDetails }))}
            >
              {showDetails ? 'Details ausblenden' : 'Details anzeigen'}
            </button>
            <div className="flex-row" style={{ gap: 8 }}>
              {!isChunk && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => this.setState({ error: null, showDetails: false })}
                >
                  Weiter versuchen
                </button>
              )}
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => window.location.reload()}
              >
                <RotateCcw size={12} />
                <span>Seite neu laden</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
