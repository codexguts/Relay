import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import type { FirestoreErrorInfo } from '../lib/firebase';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  firestoreDetails: FirestoreErrorInfo | null;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      firestoreDetails: null,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let firestoreDetails: FirestoreErrorInfo | null = null;
    try {
      const parsed = JSON.parse(error.message) as FirestoreErrorInfo;
      if (parsed && typeof parsed === 'object' && 'operationType' in parsed) {
        firestoreDetails = parsed;
      }
    } catch {
      // Plain non-JSON error
    }

    return {
      hasError: true,
      errorMessage: firestoreDetails ? firestoreDetails.error : error.message || 'An unexpected error occurred.',
      firestoreDetails,
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Application error caught by ErrorBoundary:', error);
  }

  handleReload = (): void => {
    this.setState({ hasError: false, errorMessage: '', firestoreDetails: null });
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isQuotaError = this.state.errorMessage.toLowerCase().includes('quota exceeded');

    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {isQuotaError ? 'Daily Firestore Quota Reached' : 'Something went wrong'}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {isQuotaError
                  ? 'Your Firebase free-tier daily quota has been reached and resets at midnight Pacific time.'
                  : this.state.errorMessage}
              </p>
            </div>
          </div>

          {this.state.firestoreDetails && (
            <div className="text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-slate-600 dark:text-slate-400 space-y-1 overflow-x-auto">
              <div>Operation: {this.state.firestoreDetails.operationType}</div>
              {this.state.firestoreDetails.path && (
                <div>Path: {this.state.firestoreDetails.path}</div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-4 h-4" />
              Reload workspace
            </button>
          </div>
        </div>
      </div>
    );
  }
}
