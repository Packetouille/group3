import { Clock, FileText } from "lucide-react";
import { useGetResumeQuery, type ResumeDocument } from "../../../store/api/resumeApi";
import { formatWhen } from "../../../utils/format";
import { ErrorState } from "../../ui/ErrorState";
import { Panel } from "../../ui/Panel";
import { EmptyState, LoadingLines } from "../../ui/Status";

const isEmpty = ({ contact, education, coursework, skills, projects, experience }: ResumeDocument) =>
  !contact.fullName &&
  !contact.email &&
  !contact.phone &&
  !contact.location &&
  [contact.links, education, coursework, skills, projects, experience].every((list) => list.length === 0);

// The editor comes in E4; for now, whose resume this is and when it was saved.
export function ResumePanel() {
  const { data, isError, error, refetch } = useGetResumeQuery();
  return (
    <Panel
      title="Your resume"
      description="One resume. Always growing."
      icon={<FileText aria-hidden className="size-5 text-brand" />}
    >
      {data ? (
        isEmpty(data.document) ? (
          <EmptyState
            title="Your resume is empty"
            description="Add your education, skills, and projects, and it starts to take shape."
          />
        ) : (
          <div>
            <p className="text-lg font-semibold text-ink">{data.document.contact.fullName || "No name yet"}</p>
            <p className="mt-2 flex items-center gap-2 text-sm text-muted">
              <Clock aria-hidden className="size-4" />
              Saved {formatWhen(data.savedAt)}
            </p>
          </div>
        )
      ) : isError ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <LoadingLines label="Loading your resume" />
      )}
    </Panel>
  );
}
