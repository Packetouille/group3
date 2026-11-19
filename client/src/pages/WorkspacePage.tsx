import { Download } from "lucide-react";
import { ExportDialog } from "../components/features/Export/ExportDialog";
import { AnalyzerPanel } from "../components/features/Jobs/AnalyzerPanel";
import { OpeningsPanel } from "../components/features/Jobs/OpeningsPanel";
import { LookingFor } from "../components/features/Profile/LookingFor";
import { ResumePanel } from "../components/features/Resume/ResumePanel";
import { UpdatesPanel } from "../components/features/Updates/UpdatesPanel";
import { Button } from "../components/ui/Button";
import { useJobAnalysis } from "../hooks/useJobAnalysis";
import { useJobSearch } from "../hooks/useJobSearch";
import { useResumePreview } from "../hooks/useResumePreview";
import { useGetMeQuery } from "../store/api/profileApi";

export function WorkspacePage() {
  // ProtectedRoute renders this page only once the profile has loaded.
  const profile = useGetMeQuery().data?.profile;
  const firstName = profile?.displayName.split(/\s+/)[0];
  const analysis = useJobAnalysis();
  const search = useJobSearch(analysis.clear);
  const preview = useResumePreview();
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
        <div className="flex flex-wrap items-center gap-6">
          {profile && <LookingFor profile={profile} />}
          <Button onClick={preview.open}>
            <Download aria-hidden className="size-4" />
            Export resume
          </Button>
        </div>
      </header>
      {/* Column by column on wide screens, so phones stack resume, updates, openings, analyzer. Columns can
          shrink below their content, so a long unbroken line truncates instead of widening the page. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-flow-col lg:grid-cols-[minmax(0,8fr)_minmax(0,7fr)] lg:grid-rows-[auto_auto]">
        <ResumePanel onPreview={preview.open} />
        <UpdatesPanel />
        <OpeningsPanel analysis={analysis} search={search} />
        <AnalyzerPanel analysis={analysis} searching={search.searching} />
      </div>
      <ExportDialog preview={preview} />
    </>
  );
}
