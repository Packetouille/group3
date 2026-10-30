import { ArrowRight, ChartColumn, LoaderCircle } from "lucide-react";
import { useDialog } from "../../../hooks/useDialog";
import { analyzerId, type JobAnalysis } from "../../../hooks/useJobAnalysis";
import { apiErrorMessage } from "../../../store/api/baseApi";
import type { Comparison } from "../../../store/api/jobsApi";
import { assessmentBadge, assessments, formatWhen } from "../../../utils/format";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { ErrorState } from "../../ui/ErrorState";
import { Panel } from "../../ui/Panel";
import { EmptyState, LoadingLines } from "../../ui/Status";
import { AssessmentIcon, ComparisonDialog } from "./ComparisonDialog";

interface AnalyzerPanelProps {
  analysis: JobAnalysis;
}

export function AnalyzerPanel({ analysis }: AnalyzerPanelProps) {
  const { jobId, detail, loadError, retryLoad, anyComparing, comparing, compareError, compare } = analysis;
  const { ref: dialogRef, open: openDialog } = useDialog();
  const job = detail?.job;
  return (
    <Panel
      id={analyzerId}
      title="Resume analyzer"
      description={job ? `Your resume → ${job.title} · ${job.company}` : "Your resume, compared with a job"}
      icon={<ChartColumn aria-hidden className="size-5 text-brand" />}
      action={job && <Badge tone="brand">Selected job</Badge>}
    >
      {!jobId ? (
        <EmptyState
          title="Pick a job to compare"
          description="Choose an opening to see which of its requirements your resume shows."
        />
      ) : comparing ? (
        <div role="status">
          <EmptyState
            icon={<LoaderCircle aria-hidden className="size-6 animate-spin text-brand" />}
            title="Comparing your resume with this job"
            description="This can take up to a minute."
          />
        </div>
      ) : detail ? (
        detail.comparison ? (
          <>
            <Result
              comparison={detail.comparison}
              compareError={compareError}
              loadError={loadError}
              busy={anyComparing}
              onCompare={() => compare(detail.job.id)}
              onRetryLoad={retryLoad}
              onOpen={openDialog}
            />
            <ComparisonDialog ref={dialogRef} job={detail.job} comparison={detail.comparison} />
          </>
        ) : compareError ? (
          <ErrorState error={compareError} onRetry={() => compare(detail.job.id)} />
        ) : loadError ? (
          <ErrorState error={loadError} onRetry={retryLoad} />
        ) : (
          <EmptyState
            title="Not compared yet"
            description="See which of this job’s requirements your resume shows."
            action={
              <Button disabled={anyComparing} onClick={() => compare(detail.job.id)}>
                Compare
              </Button>
            }
          />
        )
      ) : loadError ? (
        <ErrorState error={loadError} onRetry={retryLoad} />
      ) : (
        <LoadingLines label="Loading the comparison" />
      )}
    </Panel>
  );
}

const colors = {
  demonstrated: { text: "text-good", bar: "bg-good/50" },
  missing: { text: "text-bad", bar: "bg-bad/50" },
  unverified: { text: "text-warn", bar: "bg-warn/50" },
};

interface ResultProps {
  comparison: Comparison;
  // A failed attempt to compare again, or to refresh the job.
  compareError: unknown;
  loadError: unknown;
  // Another comparison is running.
  busy: boolean;
  onCompare: () => void;
  onRetryLoad: () => void;
  onOpen: () => void;
}

function Result({ comparison, compareError, loadError, busy, onCompare, onRetryLoad, onOpen }: ResultProps) {
  const groups = assessments
    .map((assessment) => ({
      assessment,
      requirements: comparison.result.requirements.filter((item) => item.assessment === assessment),
    }))
    .filter((group) => group.requirements.length > 0);
  return (
    <>
      {compareError ? (
        <Notice error={compareError} disabled={busy} onAction={onCompare} />
      ) : loadError ? (
        <Notice error={loadError} onAction={onRetryLoad} />
      ) : (
        comparison.outOfDate && (
          <Notice
            message="Your resume changed since this comparison."
            action="Compare again"
            disabled={busy}
            onAction={onCompare}
          />
        )
      )}
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {groups.map(({ assessment, requirements }) => (
          <span key={assessment} className={`flex items-center gap-1.5 ${colors[assessment].text}`}>
            <span aria-hidden className="size-1.5 rounded-full bg-current" />
            {requirements.length} {assessment}
          </span>
        ))}
      </p>
      <div aria-hidden className="mt-3 flex gap-1">
        {groups.flatMap(({ assessment, requirements }) =>
          requirements.map((item) => (
            <span key={item.requirement} className={`h-1.5 flex-1 rounded-full ${colors[assessment].bar}`} />
          ))
        )}
      </div>
      <ul className="mt-3 divide-y divide-line-soft">
        {groups.map(({ assessment, requirements }) => (
          <li key={assessment} className="flex items-center justify-between gap-3 py-3">
            <span className="flex min-w-0 items-center gap-3 text-sm text-ink">
              <AssessmentIcon assessment={assessment} />
              {requirements.map((item) => item.requirement).join(", ")}
            </span>
            <Badge tone={assessmentBadge[assessment].tone}>{assessmentBadge[assessment].text}</Badge>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-4">
        <p className="text-xs text-muted">Based on resume saved {formatWhen(comparison.resumeSavedAt)}</p>
        <button
          type="button"
          onClick={onOpen}
          className="flex items-center gap-1 text-sm font-semibold text-brand hover:text-brand-dark"
        >
          See full comparison
          <ArrowRight aria-hidden className="size-4" />
        </button>
      </div>
    </>
  );
}

interface NoticeProps {
  // A failed request, shown with its reference like ErrorState; otherwise `message` is a note.
  error?: unknown;
  message?: string;
  action?: string;
  disabled?: boolean;
  onAction: () => void;
}

function Notice({ error, message, action = "Retry", disabled = false, onAction }: NoticeProps) {
  const failure = error ? apiErrorMessage(error) : undefined;
  return (
    <div
      role={failure ? "alert" : undefined}
      className={`mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg px-3 py-2 text-sm ${failure ? "bg-bad-soft text-bad" : "bg-warn-soft text-warn"}`}
    >
      <span>
        {failure?.message ?? message}
        {failure?.requestId && <span className="block text-xs opacity-80">Reference: {failure.requestId}</span>}
      </span>
      <button
        type="button"
        disabled={disabled}
        onClick={onAction}
        className="font-semibold underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
      >
        {action}
      </button>
    </div>
  );
}
