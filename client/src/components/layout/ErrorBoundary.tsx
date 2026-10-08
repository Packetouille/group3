import { Component, type ReactNode } from "react";
import { Button } from "../ui/Button";
import { Logo } from "../ui/Logo";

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
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <Logo className="mb-6" />
        <h1 className="text-3xl font-semibold tracking-tight text-ink">Something went wrong</h1>
        <p className="text-muted">Reload the page to try again.</p>
        <Button onClick={() => window.location.reload()} className="mt-2">
          Reload
        </Button>
        {/* A full page load, so it recovers even when this page crashes every time. */}
        <a href="/" className="font-semibold text-brand hover:underline">
          Go to the home page
        </a>
      </main>
    );
  }
}
