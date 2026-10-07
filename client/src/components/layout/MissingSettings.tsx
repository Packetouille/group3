import { missingEnv } from "../../lib/env";

// Shown instead of the app when client/.env is missing a setting.
export function MissingSettings() {
  return (
    <main className="mx-auto max-w-xl p-6">
      <h1 className="text-xl font-semibold text-slate-900">The client's settings are missing</h1>
      <p className="mt-2 text-slate-600">
        Add {missingEnv.join(" and ")} to <code>client/.env</code> (copy <code>client/.env.example</code>), then restart{" "}
        <code>npm run dev</code>.
      </p>
    </main>
  );
}
