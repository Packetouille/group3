import { ArrowRight, Briefcase, Check, Clock, ExternalLink } from "lucide-react";
import type { JobAnalysis } from "../../../hooks/useJobAnalysis";
import { useGetJobsQuery, type JobList } from "../../../store/api/jobsApi";
import { fitBadge, formatWhen, jobWhere } from "../../../utils/format";
import { Badge } from "../../ui/Badge";
import { ErrorState } from "../../ui/ErrorState";
import { Panel } from "../../ui/Panel";
import { EmptyState, LoadingLines } from "../../ui/Status";

interface OpeningsPanelProps {
  analysis: JobAnalysis;
}

// Searching and filters come in JOB.2; for now, the latest search's jobs.
export function OpeningsPanel({ analysis }: OpeningsPanelProps) {
  const { data, isError, error, refetch } = useGetJobsQuery();
  const { jobId, anyComparing, compare } = analysis;
  const jobs = data?.jobs ?? [];
  return (
    <Panel
      title="Openings to explore"
      description="Potential matches for your saved resume"
      icon={<Briefcase aria-hidden className="size-5 text-brand" />}
      titleBadge={jobs.length > 0 && <Badge>{jobs.length}</Badge>}
      action={jobs.some((job) => job.source === "demo") && <Badge>Demo listings</Badge>}
    >
      {data ? (
        <>
          {jobs.length > 0 ? (
            <JobsList jobs={jobs} selectedId={jobId} comparing={anyComparing} onCompare={compare} />
          ) : data.lastJobSearch ? (
            <EmptyState
              title="No openings matched"
              description="The last search found nothing that fits. A new search may find more."
            />
          ) : (
            <EmptyState
              title="No openings yet"
              description="A job search finds openings that fit what you’re looking for."
            />
          )}
          {data.lastJobSearch && (
            <p className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-4 text-xs text-muted">
              <span className="flex items-center gap-2">
                <Clock aria-hidden className="size-4" />
                Searched {formatWhen(data.lastJobSearch.searchedAt)}
              </span>
              Confirm availability at the source.
            </p>
          )}
        </>
      ) : isError ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <LoadingLines label="Loading your openings" />
      )}
    </Panel>
  );
}

interface JobsListProps {
  jobs: JobList["jobs"];
  selectedId: string | null;
  // A comparison is running, so the other jobs wait.
  comparing: boolean;
  onCompare: (jobId: string) => void;
}

function JobsList({ jobs, selectedId, comparing, onCompare }: JobsListProps) {
  return (
    <ul className="space-y-3">
      {jobs.map((job) => (
        <li
          key={job.id}
          className={`flex gap-4 rounded-xl border p-4 ${job.id === selectedId ? "border-brand/60 bg-brand-soft/40" : "border-line-soft"}`}
        >
          <span
            aria-hidden
            className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft font-semibold text-brand"
          >
            {job.company[0]}
          </span>
          <div className="min-w-0 flex-1">
            {/* Badges stay top right beside a long title; phones let them wrap below so nothing spills. */}
            <div className="flex flex-wrap items-start justify-between gap-2 sm:flex-nowrap">
              <h3 className="min-w-0 font-semibold text-ink">{job.title}</h3>
              {job.latestComparison && (
                <span className="flex flex-wrap gap-1 sm:shrink-0 sm:flex-col sm:items-end">
                  <Badge tone={fitBadge[job.latestComparison.fitLabel].tone}>
                    {fitBadge[job.latestComparison.fitLabel].text}
                  </Badge>
                  {job.latestComparison.outOfDate && <Badge>Resume changed since</Badge>}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-muted">{[job.company, jobWhere(job)].filter(Boolean).join(" · ")}</p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <a
                href={job.sourceUrl}
                target="_blank"
                rel="noreferrer"
                // The full name for screen readers, which can't see which job or the new-tab icon.
                aria-label={`Employer site for ${job.title} (opens in a new tab)`}
                className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"
              >
                Employer site
                <ExternalLink aria-hidden className="size-3.5" />
              </a>
              {job.id === selectedId ? (
                <span className="flex items-center gap-1 text-sm font-semibold text-brand">
                  Selected for analysis
                  <Check aria-hidden className="size-4" />
                </span>
              ) : (
                <button
                  type="button"
                  disabled={comparing}
                  onClick={() => onCompare(job.id)}
                  className="flex items-center gap-1 text-sm font-semibold text-brand hover:text-brand-dark disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Compare resume
                  <ArrowRight aria-hidden className="size-4" />
                </button>
              )}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
