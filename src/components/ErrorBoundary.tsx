import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UI ErrorBoundary caught error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="lavender-backdrop flex min-h-screen items-center justify-center p-6">
          <div className="glass-surface max-w-md rounded-3xl p-8 text-center">
            <h1 className="text-2xl font-semibold text-[#231F36]">Something paused unexpectedly</h1>
            <p className="mt-3 text-sm leading-relaxed text-[#665F80]">
              We ran into a display issue while loading this view. Reloading usually clears it up.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#6B52CC] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#5840B5]"
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
