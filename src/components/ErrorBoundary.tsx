import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'An unexpected rendering error occurred.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.error) readable = parsed.error;
    } catch {
      // Plain error string
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error): void {
    console.error('ErrorBoundary caught error:', error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen bg-[#09090b] text-[#f4f4f5] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#111114] border border-[#232329] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-3 text-[#f97316]">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h2 className="text-lg font-semibold text-[#f4f4f5]">Something went wrong</h2>
          </div>
          <p className="text-sm text-[#a1a1aa] leading-relaxed">{this.state.message}</p>
          <button
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#f97316] hover:bg-[#ea580c] text-[#09090b] rounded-lg transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            Reload Console
          </button>
        </div>
      </div>
    );
  }
}
