import { Sparkles } from "lucide-react";
import { useGetReviewQuery } from "../../../store/api/notesApi";
import { plural } from "../../../utils/format";
import { Badge } from "../../ui/Badge";
import { ErrorState } from "../../ui/ErrorState";
import { Panel } from "../../ui/Panel";
import { EmptyState, LoadingLines } from "../../ui/Status";

// The note composer and the review come in E5; for now, what's waiting.
export function UpdatesPanel() {
  const { data, isError, error, refetch } = useGetReviewQuery();
  return (
    <Panel
      title="What’s new with you?"
      description="A class, a project, a small win. Give your resume something new."
      icon={<Sparkles aria-hidden className="size-5 text-brand" />}
      action={data && data.count > 0 && <Badge tone="brand">{data.count} to review</Badge>}
    >
      {data ? (
        data.count === 0 && data.waitingNotes.length === 0 ? (
          <EmptyState
            title="Nothing waiting for review"
            description="Share something new, and the suggestions for your resume will wait here for you."
          />
        ) : (
          <ul className="space-y-2 text-ink">
            {data.suggestions.length > 0 && <li>{plural(data.suggestions.length, "suggestion")} to review</li>}
            {data.questions.length > 0 && <li>{plural(data.questions.length, "question")} to answer</li>}
            {data.waitingNotes.length > 0 && (
              <li>{plural(data.waitingNotes.length, "note")} still waiting for suggestions</li>
            )}
          </ul>
        )
      ) : isError ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <LoadingLines label="Loading your updates" />
      )}
    </Panel>
  );
}
