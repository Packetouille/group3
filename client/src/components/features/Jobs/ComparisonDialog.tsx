import { ArrowLeftRight, CircleCheck, CircleMinus, CircleQuestionMark, ExternalLink } from "lucide-react";
import type { Ref } from "react";
import type { Comparison, Job, JobDetail, Requirement } from "../../../store/api/jobsApi";
import { assessmentBadge, assessments, evidencePath, fitBadge, formatWhen, jobWhere } from "../../../utils/format";
import { Badge } from "../../ui/Badge";
import { Dialog } from "../../ui/Dialog";

const icons = { demonstrated: CircleCheck, missing: CircleMinus, unverified: CircleQuestionMark };

interface AssessmentIconProps {
  assessment: Requirement["assessment"];
}

export function AssessmentIcon({ assessment }: AssessmentIconProps) {
  const Icon = icons[assessment];
  return <Icon aria-hidden className="size-4.5 shrink-0 text-ink" />;
}

const sourceText: Record<Job["source"], string> = {
  greenhouse: "Greenhouse",
  lever: "Lever",
  ashby: "Ashby",
  demo: "employer page",
};

interface ComparisonDialogProps {
  ref: Ref<HTMLDialogElement>;
  job: JobDetail["job"];
  comparison: Comparison;
}

export function ComparisonDialog({ ref, job, comparison }: ComparisonDialogProps) {
  const { fitLabel, summary, requirements } = comparison.result;
  const fit = fitBadge[fitLabel];
  const demo = job.source === "demo";
  const sorted = assessments.flatMap((assessment) => requirements.filter((item) => item.assessment === assessment));
  return (
    <Dialog
      ref={ref}
      eyebrow={
        <>
          Resume <ArrowLeftRight aria-hidden className="size-3.5" /> Job comparison
        </>
      }
      title={job.title}
      description={[job.company, jobWhere(job), demo && "Fictional demo listing"].filter(Boolean).join(" · ")}
      footer={
        <div className="flex flex-wrap justify-between gap-2">
          <span>
            Source: {sourceText[job.source]} · Searched {formatWhen(job.searchedAt)}
          </span>
          {demo && <span>Demo content</span>}
        </div>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Badge tone={fit.tone}>Potential match · {fit.text}</Badge>
          {comparison.outOfDate && <Badge>Resume changed since</Badge>}
        </div>
        <p className="text-sm text-muted">Based on resume saved {formatWhen(comparison.resumeSavedAt)}</p>
      </div>
      {summary && <p className="mt-4 text-ink">{summary}</p>}
      <ul className="mt-2 divide-y divide-line-soft border-b border-line-soft">
        {sorted.map((requirement) => (
          <li key={requirement.requirement} className="flex items-start gap-3 py-4">
            <span className="mt-0.5">
              <AssessmentIcon assessment={requirement.assessment} />
            </span>
            <div className="min-w-0 flex-1">
              {/* The badge shares the name's line, so the details below get the full width on a phone. */}
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <p className="font-semibold text-ink">{requirement.requirement}</p>
                <Badge tone={assessmentBadge[requirement.assessment].tone}>
                  {assessmentBadge[requirement.assessment].text}
                </Badge>
              </div>
              {requirement.assessment === "demonstrated" && requirement.resumeEvidence.length > 0 ? (
                requirement.resumeEvidence.map((evidence, index) => (
                  <p key={index} className="mt-1 text-sm text-muted">
                    {evidencePath(evidence, comparison.resumeSnapshot)}
                  </p>
                ))
              ) : (
                <>
                  <p className="mt-1 text-sm text-muted">{requirement.explanation}</p>
                  <p className="mt-1 text-sm text-muted">The posting says: “{requirement.postingExcerpt}”</p>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex justify-end">
        <a
          href={job.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-dark"
        >
          View employer posting
          <ExternalLink aria-hidden className="size-4" />
        </a>
      </div>
      <p className="mt-6 text-sm text-muted">
        A potential match is not an eligibility guarantee. Check the original posting for current requirements and
        availability.
      </p>
    </Dialog>
  );
}
