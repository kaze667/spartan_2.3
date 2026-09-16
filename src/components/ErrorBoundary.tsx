import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw, LayoutDashboard } from 'lucide-react';

interface Props {
  children: ReactNode;
  /** Optional label shown in the fallback ("la page Nutrition a rencontré..."). */
  section?: string;
  /** Called when the user chooses to go back to a safe view instead of retrying. */
  onReset?: () => void;
}

interface State {
  hasError: boolean;
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Logged for diagnostics; a future iteration could forward this to a
    // monitoring service instead of just the console.
    console.error(`[ErrorBoundary${this.props.section ? ` – ${this.props.section}` : ''}]`, error, info.componentStack);
  }

  private handleRetry = () => {
    this.setState({ hasError: false });
  };

  private handleReset = () => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        className="flex flex-col items-center justify-center text-center gap-4 rounded-2xl px-6 py-12 my-6"
        style={{ background: 'rgba(255, 90, 90, 0.05)', border: '1px solid rgba(255, 90, 90, 0.25)' }}
      >
        <div
          className="w-12 h-12 rounded-full flex items-center justify-center"
          style={{ background: 'rgba(255, 90, 90, 0.12)' }}
        >
          <AlertTriangle size={22} style={{ color: '#ff6a6a' }} />
        </div>
        <div>
          <p className="font-semibold" style={{ color: '#f0f2fa' }}>
            {this.props.section ? `Un problème est survenu sur ${this.props.section}.` : 'Un problème est survenu.'}
          </p>
          <p className="text-sm mt-1" style={{ color: '#9698b0' }}>
            Le reste de l'application fonctionne toujours. Tu peux réessayer ou revenir au tableau de bord.
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={this.handleRetry}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors"
            style={{ background: 'rgba(0, 200, 255, 0.12)', border: '1px solid rgba(0, 200, 255, 0.3)', color: '#4de8ff' }}
          >
            <RefreshCw size={14} />
            Réessayer
          </button>
          {this.props.onReset && (
            <button
              onClick={this.handleReset}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors"
              style={{ background: 'rgba(216, 218, 240, 0.06)', border: '1px solid rgba(216, 218, 240, 0.15)', color: '#d8daf0' }}
            >
              <LayoutDashboard size={14} />
              Tableau de bord
            </button>
          )}
        </div>
      </div>
    );
  }
}