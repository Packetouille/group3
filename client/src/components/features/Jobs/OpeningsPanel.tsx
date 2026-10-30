import { ArrowRight, Briefcase, Check, Clock, ExternalLink, LoaderCircle } from "lucide-react";
import type { JobAnalysis } from "../../../hooks/useJobAnalysis";
import type { JobSearch } from "../../../hooks/useJobSearch";
import { useGetJobsQuery, type JobList } from "../../../store/api/jobsApi";
import { fitBadge, formatWhen, jobWhere } from "../../../utils/format";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { ErrorState } from "../../ui/ErrorState";
import { Notice } from "../../ui/Notice";
import { Panel } from "../../ui/Panel";
import { EmptyState, LoadingLines } from "../../ui/Status";
import { JobFilters } from "./JobFilters";

interface OpeningsPanelProps {
  analysis: JobAnalysis;
  search: JobSearch;
}

// The latest search's jobs, with its filters; a search and a comparison wait for each other.
export function OpeningsPanel({ analysis, search }: OpeningsPanelProps) {
  const { data, isError, error, refetch } = useGetJobsQuery();
  const { jobId, anyComparing, compare } = analysis;
  const jobs = data?.jobs ?? [];
  const busy = search.searching || anyComparing;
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
          <JobFilters search={search} disabled={busy} />
          {search.searching ? (
            <p role="status" className="mb-4 flex items-center gap-2 text-sm text-muted">
              <LoaderCircle aria-hidden className="size-4 animate-spin text-brand" />
              Searching job boards… This can take a few seconds.
            </p>
          ) : search.error ? (
            <Notice error={search.error} disabled={anyComparing} onAction={() => void search.search()} />
          ) : (
            // A failed refresh keeps the list it had; say so, since it may be out of date.
            isError && <Notice error={error} onAction={() => void refetch()} />
          )}
          {/* The list being replaced can't be used while the search runs. */}
          <div inert={search.searching} className={search.searching ? "opacity-50" : undefined}>
            {jobs.length > 0 ? (
              <JobsList jobs={jobs} selectedId={jobId} comparing={anyComparing} onCompare={compare} />
            ) : data.lastJobSearch ? (
              <EmptyState
                title="No openings matched"
                description="Try another location or role level, or include remote jobs."
              />
            ) : (
              <EmptyState
                title="No openings yet"
                description="A job search finds openings that fit what you’re looking for."
                action={
                  <Button busy={search.searching} disabled={anyComparing} onClick={() => void search.search()}>
                    Find openings
                  </Button>
                }
              />
            )}
          </div>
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
