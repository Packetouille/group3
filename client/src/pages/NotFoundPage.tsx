import { Link } from "react-router";
import { Logo } from "../components/ui/Logo";

export function NotFoundPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <Logo className="mb-6" />
      <h1 className="text-3xl font-semibold tracking-tight text-ink">Page not found</h1>
      <p className="text-muted">That page doesn't exist.</p>
      <Link to="/" className="font-semibold text-brand hover:underline">
        Go to the home page
      </Link>
    </main>
  );
}
