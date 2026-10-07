import { Link } from "react-router";

export function NotFoundPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold text-slate-900">Page not found</h1>
      <p className="text-slate-600">That page doesn't exist.</p>
      <Link to="/" className="font-medium text-violet-700 underline">
        Go to the home page
      </Link>
    </main>
  );
}
