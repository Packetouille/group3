import { AnalyzerPanel } from "../components/features/Jobs/AnalyzerPanel";
import { OpeningsPanel } from "../components/features/Jobs/OpeningsPanel";
import { ResumePanel } from "../components/features/Resume/ResumePanel";
import { UpdatesPanel } from "../components/features/Updates/UpdatesPanel";
import { useJobAnalysis } from "../hooks/useJobAnalysis";
import { useGetMeQuery } from "../store/api/profileApi";
import { targetLevelText } from "../utils/format";

export function WorkspacePage() {
  // ProtectedRoute renders this page only once the profile has loaded.
  const profile = useGetMeQuery().data?.profile;
  const firstName = profile?.displayName.split(/\s+/)[0];
  const analysis = useJobAnalysis();
  return (
    <>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-muted uppercase">Your career, in progress</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Let’s build your next chapter{firstName ? `, ${firstName}` : ""}.
          </h1>
          <p className="mt-2 text-muted">A home for your experience. A starting point for what’s next.</p>
        </div>
        {profile?.targetRole && (
          <div className="lg:text-right">
            <p className="text-sm text-muted">Looking for</p>
            <p className="font-semibold text-ink">
              {profile.targetRole} · {targetLevelText[profile.targetLevel]}
            </p>
          </div>
        )}
      </header>
      {/* Column by column on wide screens, so phones stack resume, updates, openings, analyzer. */}
      <div className="grid gap-6 lg:grid-flow-col lg:grid-cols-[8fr_7fr] lg:grid-rows-[auto_auto]">
        <ResumePanel />
        <UpdatesPanel />
        <OpeningsPanel analysis={analysis} />
        <AnalyzerPanel analysis={analysis} />
      </div>
    </>
  );
}
