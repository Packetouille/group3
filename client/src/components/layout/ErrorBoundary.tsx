import { Component, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

// Catches a crash while rendering, so the page shows a way out instead of going blank. React logs the error.
export class ErrorBoundary extends Component<ErrorBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="text-2xl font-semibold text-slate-900">Something went wrong</h1>
        <p className="text-slate-600">Reload the page to try again.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-lg bg-slate-900 px-4 py-2 font-medium text-white"
        >
          Reload
        </button>
        {/* A full page load, so it recovers even when this page crashes every time. */}
        <a href="/" className="font-medium text-violet-700 underline">
          Go to the home page
        </a>
      </main>
    );
  }
}
