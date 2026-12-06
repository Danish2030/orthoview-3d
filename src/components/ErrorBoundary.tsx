import React from 'react';
import { AlertTriangle, RotateCcw, RefreshCw, Copy, Check, Download, Trash2 } from 'lucide-react';
import { triggerTextDownload } from '../core/download';
import { buildDiagnosticsReport, recordCapturedError } from '../utils/errorReporter';
import { clearManagedStorage, collectStorageBackup } from '../utils/storage';

interface ErrorBoundaryProps {
  moduleName: string;
  children: React.ReactNode;
  onResetData?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  errorStack?: string;
  componentStack?: string;
  copiedDiagnostics: boolean;
  confirmResetTarget: null | 'project' | 'all';
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  private copyResetTimer: ReturnType<typeof setTimeout> | null = null;
  private isMountedFlag = false;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      copiedDiagnostics: false,
      confirmResetTarget: null,
    };
  }

  componentDidMount(): void {
    this.isMountedFlag = true;
  }

  componentWillUnmount(): void {
    this.isMountedFlag = false;
    if (this.copyResetTimer !== null) {
      clearTimeout(this.copyResetTimer);
      this.copyResetTimer = null;
    }
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error occurred.',
      errorStack: error?.stack,
      copiedDiagnostics: false,
      confirmResetTarget: null,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    const componentStack = info.componentStack || undefined;
    recordCapturedError({
      source: 'boundary',
      moduleName: this.props.moduleName,
      message: error?.message || 'Unexpected rendering error occurred.',
      stack: error?.stack,
      componentStack,
    });
    this.setState({ componentStack });
    console.error(`[VectorDesk ErrorBoundary — ${this.props.moduleName}]`, error, componentStack);
  }

  handleRetry = () => {
    this.setState({
      hasError: false,
      errorMessage: '',
      errorStack: undefined,
      componentStack: undefined,
      copiedDiagnostics: false,
      confirmResetTarget: null,
    });
  };

  handleRequestProjectReset = () => {
    this.setState({ confirmResetTarget: 'project' });
  };

  handleRequestFullReset = () => {
    this.setState({ confirmResetTarget: 'all' });
  };

  handleConfirmReset = () => {
    if (this.state.confirmResetTarget === 'all') {
      clearManagedStorage();
    }
    if (this.state.confirmResetTarget !== null) {
      this.props.onResetData?.();
      this.handleRetry();
    }
  };

  handleCancelReset = () => {
    this.setState({ confirmResetTarget: null });
  };

  handleCopyDiagnostics = async () => {
    const report = buildDiagnosticsReport({
      moduleName: this.props.moduleName,
      errorMessage: this.state.errorMessage,
      errorStack: this.state.errorStack,
      componentStack: this.state.componentStack,
    });
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(report);
        if (!this.isMountedFlag || typeof window === 'undefined') return;
        this.setState({ copiedDiagnostics: true });
        if (this.copyResetTimer !== null) {
          clearTimeout(this.copyResetTimer);
        }
        this.copyResetTimer = setTimeout(() => {
          this.copyResetTimer = null;
          if (!this.isMountedFlag || typeof window === 'undefined') return;
          this.setState({ copiedDiagnostics: false });
        }, 2200);
        return;
      }
    } catch {
      // Fall back to file download when clipboard permission is unavailable
    }
    triggerTextDownload(report, 'vectordesk_diagnostics.json', 'application/json;charset=utf-8');
  };

  handleDownloadBackup = () => {
    const backup = collectStorageBackup();
    const json = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        moduleName: this.props.moduleName,
        storage: backup,
      },
      null,
      2
    );
    triggerTextDownload(json, 'vectordesk_backup.json', 'application/json;charset=utf-8');
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="w-full h-full min-h-[260px] flex items-center justify-center p-6"
        >
          <div className="max-w-lg w-full rounded-3xl glass-card border border-rose-500/25 p-6 text-center space-y-4 shadow-xl">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-base tracking-tight">
                {this.props.moduleName} Encountered an Error
              </h3>
              <p className="text-xs opacity-70 font-mono break-words px-2">
                {this.state.errorMessage}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={this.handleRetry}
                className="px-4 py-2 rounded-full glass-pill-active text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Module</span>
              </button>
              <button
                type="button"
                onClick={this.handleCopyDiagnostics}
                className="px-3.5 py-2 rounded-full glass-pill text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {this.state.copiedDiagnostics ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Diagnostics Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Diagnostics</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={this.handleDownloadBackup}
                className="px-3.5 py-2 rounded-full glass-pill text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Backup JSON</span>
              </button>
              {this.props.onResetData && (
                <button
                  type="button"
                  onClick={this.handleRequestProjectReset}
                  className="px-3.5 py-2 rounded-full glass-pill text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:border-rose-500/40"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-rose-400" />
                  <span>Reset Default Project</span>
                </button>
              )}
              <button
                type="button"
                onClick={this.handleRequestFullReset}
                className="px-3.5 py-2 rounded-full glass-pill text-xs font-semibold flex items-center gap-1.5 cursor-pointer text-rose-400 hover:border-rose-500/40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Reset Studio Data</span>
              </button>
            </div>
            {this.state.confirmResetTarget !== null && (
              <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-left space-y-2.5">
                <p className="text-xs leading-relaxed">
                  {this.state.confirmResetTarget === 'all'
                    ? 'Download a backup JSON first to preserve saved projects and recovery backups before clearing all managed VectorDesk storage keys.'
                    : 'Download a backup JSON first before resetting the active Pro project to defaults.'}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={this.handleDownloadBackup}
                    className="px-3 py-1.5 rounded-full bg-amber-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-amber-700"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Backup JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={this.handleConfirmReset}
                    className="px-3 py-1.5 rounded-full bg-rose-600 text-white text-xs font-semibold cursor-pointer hover:bg-rose-700"
                  >
                    {this.state.confirmResetTarget === 'all'
                      ? 'Confirm Clear Local Data'
                      : 'Confirm Reset Default Project'}
                  </button>
                  <button
                    type="button"
                    onClick={this.handleCancelReset}
                    className="px-3 py-1.5 rounded-full glass-pill text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
