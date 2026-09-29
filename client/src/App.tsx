import { useGetHealthQuery } from "./store/api";

type ServiceState = "checking" | "up" | "down";

const badgeStyles: Record<ServiceState, string> = {
  checking: "bg-slate-100 text-slate-600",
  up: "bg-green-100 text-green-800",
  down: "bg-red-100 text-red-800",
};

function ServiceStatus({ label, state }: { label: string; state: ServiceState }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-slate-700">{label}</dt>
      <dd className={`rounded-full px-3 py-1 text-sm font-medium ${badgeStyles[state]}`}>{state}</dd>
    </div>
  );
}

export default function App() {
  const { data, isLoading, isError } = useGetHealthQuery();

  const apiState: ServiceState = isLoading ? "checking" : isError ? "down" : "up";
  const databaseState: ServiceState = isLoading ? "checking" : (data?.database ?? "down");

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <section className="w-full max-w-sm rounded-xl bg-white p-6 shadow">
        <h1 className="text-2xl font-semibold text-slate-900">Group 3</h1>
        <p className="mt-1 text-sm text-slate-500">Setup check</p>
        <dl className="mt-6 space-y-3">
          <ServiceStatus label="API" state={apiState} />
          <ServiceStatus label="Database" state={databaseState} />
        </dl>
      </section>
    </main>
  );
}
