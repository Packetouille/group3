import { missingEnv } from "../../lib/env";

// Shown instead of the app when a setting in client/.env is missing or unusable.
export function MissingSettings() {
  return (
    <main className="mx-auto max-w-xl p-6">
      <h1 className="text-xl font-semibold text-slate-900">The client's settings are missing</h1>
      <p className="mt-2 text-slate-600">
        Add or fix {missingEnv.join(" and ")} in <code>client/.env</code> (copy <code>client/.env.example</code>), then
        restart <code>npm run dev</code>.
      </p>
    </main>
  );
}
