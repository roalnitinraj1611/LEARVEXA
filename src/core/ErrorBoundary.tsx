import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected UI rendering error.',
    };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="rounded-2xl bg-white dark:bg-[#0A0E14] border border-red-500/35 p-6 space-y-4 my-4 shadow-lg">
          <div className="flex items-center gap-2 text-red-500 font-semibold text-base">
            <AlertTriangle className="w-5 h-5" />
            Module Recovery Notice
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            A rendering error occurred in this module ({this.state.errorMessage}). Your locally stored LEARVEXA study and health records remain intact.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, errorMessage: '' })}
            className="min-h-[42px] px-4 rounded-xl bg-[#00D68F] hover:bg-[#00C07F] text-[#050607] text-xs font-semibold inline-flex items-center gap-2 transition-colors active:scale-95"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reload Module
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
