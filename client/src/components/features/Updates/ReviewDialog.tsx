import {
  ArrowRight,
  Check,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  LoaderCircle,
  Lock,
  Pencil,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useId, type ReactNode } from "react";
import type { Review } from "../../../hooks/useReview";
import type { Note, Review as ReviewData } from "../../../store/api/notesApi";
import {
  canEdit,
  changePlace,
  changeText,
  changeTexts,
  formatWhen,
  noteKinds,
  sectionText,
} from "../../../utils/format";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { ErrorState } from "../../ui/ErrorState";
import { Notice } from "../../ui/Notice";
import { EmptyState, LoadingLines } from "../../ui/Status";
import { TextArea } from "../../ui/TextArea";

interface ReviewDialogProps {
  review: Review;
}

// One pending suggestion or question at a time, beside the note it came from (design 03).
export function ReviewDialog({ review }: ReviewDialogProps) {
  const { ref, loaded, loadError, retryLoad, items, selected, waitingForSelected, answerResult } = review;
  const listId = useId();
  return (
    <Dialog
      ref={ref}
      wide
      eyebrow="Your experience, made clearer"
      title="A stronger way to tell your story."
      description="Review the suggestion. Make it yours. You decide what gets saved."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Lock aria-hidden className="size-4 shrink-0" />
            Only an approved edit updates your saved resume.
          </span>
          <form method="dialog">
            <button type="submit" className="flex items-center gap-1 font-semibold text-brand hover:underline">
              Back to workspace
              <ArrowRight aria-hidden className="size-4" />
            </button>
          </form>
        </div>
      }
    >
      {((loaded && loadError) || review.lostError) && (
        <div className="px-6 pt-6 sm:px-8">
          {loaded && loadError && <Notice error={loadError} onAction={retryLoad} />}
          {review.lostError && <Notice error={review.lostError} />}
        </div>
      )}
      {!loaded ? (
        <div className="p-6 sm:p-8">
          {loadError ? (
            <ErrorState error={loadError} onRetry={retryLoad} />
          ) : (
            <LoadingLines label="Loading your review" />
          )}
        </div>
      ) : review.reading ? (
        <div role="status">
          <EmptyState
            icon={<LoaderCircle aria-hidden className="size-6 animate-spin text-brand" />}
            title="Reading your answer"
            description="This takes a few seconds."
          />
        </div>
      ) : answerResult ? (
        // What an answer gave stays until the person moves on, rather than switching to the next entry.
        <div className="flex flex-col items-center gap-2 px-6 py-8 text-center sm:px-8">
          {answerResult.error ? (
            <CircleAlert aria-hidden className="size-6 text-bad" />
          ) : (
            <CircleCheck aria-hidden className="size-6 text-good" />
          )}
          <p className="font-semibold text-ink">Your answer is saved</p>
          <p className="max-w-sm text-sm text-balance text-muted">
            {answerResult.error
              ? "Its suggestions didn’t come through. Try again here, or later from What’s new with you?"
              : "Nothing new to add to your resume from it. Suggestions add to projects and jobs already on your resume, so it helps to name one, and the tools you used."}
          </p>
          {answerResult.error && (
            <div className="mt-2 w-full max-w-md text-left">
              <Notice
                error={answerResult.error}
                action="Try again"
                disabled={review.otherReading}
                onAction={review.retryAnswer}
              />
            </div>
          )}
          {items.length > 0 && (
            <Button variant="secondary" onClick={review.next} className="mt-2">
              Next
              <ArrowRight aria-hidden className="size-4" />
            </Button>
          )}
        </div>
      ) : waitingForSelected ? (
        <div className="p-6 sm:p-8">
          <LoadingLines label="Loading your suggestions" />
        </div>
      ) : !selected ? (
        <EmptyState
          icon={<CircleCheck aria-hidden className="size-6 text-good" />}
          title="You’re all caught up"
          description="Share something new, and its suggestions will wait here for you."
        />
      ) : (
        <div className="flex flex-col md:flex-row">
          <aside className="border-t border-line-soft bg-paper p-6 md:w-80 md:shrink-0 md:border-t-0 md:border-r">
            <Badge tone="brand">
              <Sparkles aria-hidden className="size-3.5" />
              {selected.note.parentNoteId ? "From your answer" : "From your update"}
            </Badge>
            <h3 className="mt-3 font-semibold">The experience you shared</h3>
            <p className="mt-1 text-sm text-muted">
              {selected.note.parentNoteId
                ? "Your answer to a follow-up question"
                : `${noteKinds[selected.note.category]} note`}{" "}
              · {formatWhen(selected.note.createdAt)}
            </p>
            <blockquote className="mt-3 max-h-64 overflow-y-auto rounded-xl border border-line-soft bg-white p-4 text-sm leading-relaxed wrap-break-word whitespace-pre-line">
              “{selected.note.body}”
            </blockquote>
            <p className="mt-3 flex gap-2 text-xs text-muted">
              <ShieldCheck aria-hidden className="size-4 shrink-0 text-good" />
              {selected.kind === "suggestion"
                ? "This is the source for the suggested edit. No extra experience is assumed."
                : "The question is about this note. Your answer adds to it."}
            </p>
            <h3
              id={listId}
              className="mt-6 border-t border-line-soft pt-6 text-xs font-semibold tracking-[0.2em] text-muted uppercase"
            >
              In this review · {items.length}
            </h3>
            <ol aria-labelledby={listId} className="mt-3 space-y-1">
              {items.map((item, index) => (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-current={item.id === selected.id || undefined}
                    disabled={review.deciding}
                    onClick={() => review.pick(item.id)}
                    className="flex w-full items-start gap-3 rounded-lg p-2 text-left hover:bg-canvas disabled:cursor-not-allowed aria-[current=true]:bg-brand-soft"
                  >
                    <span className="grid size-6 shrink-0 place-items-center rounded-md border border-line-soft bg-white text-xs text-muted">
                      {index + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold wrap-break-word text-ink">
                        {item.kind === "suggestion" ? item.suggestion.title : "Add a little more detail"}
                      </span>
                      <span className="block text-xs text-muted">
                        {item.kind === "suggestion"
                          ? `${sectionText[item.suggestion.target.section]} · ${changeText(item.suggestion)}`
                          : `${noteKinds[item.note.category]} · Follow-up question`}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </aside>
          {selected.kind === "suggestion" ? (
            <Suggestion review={review} suggestion={selected.suggestion} />
          ) : (
            <Question review={review} note={selected.note} />
          )}
        </div>
      )}
    </Dialog>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <p className="text-xs font-semibold tracking-[0.2em] uppercase">{children}</p>;
}

interface SuggestionProps extends ReviewDialogProps {
  suggestion: ReviewData["suggestions"][number];
}

function Suggestion({ review, suggestion }: SuggestionProps) {
  const { resume, draft, draftError, accepting, savingResume, unsavedResume, deciding, decisionError } = review;
  const { current, proposed } = changeTexts(suggestion);
  const excerpts = suggestion.evidence.map(({ excerpt }) => `“${excerpt}”`).join(", ");
  return (
    // On a phone, the decision comes first and its source after.
    <div className="order-first min-w-0 flex-1 p-6 sm:p-8 md:order-none">
      {resume && (
        <nav aria-label="Where it goes">
          <ol className="flex flex-wrap items-center gap-1 text-sm text-muted">
            {changePlace(suggestion, resume).map((part, index) => (
              <li key={index} className="flex items-center gap-1">
                {index > 0 && <ChevronRight aria-hidden className="size-3.5" />}
                {part}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <h3 className="mt-4 text-xl font-semibold tracking-tight">{suggestion.title}</h3>

      <div className="mt-6 space-y-2 text-muted">
        <Label>Current resume</Label>
        <p className="rounded-lg border border-line bg-white px-4 py-3 wrap-break-word">
          {current ?? <span className="italic">Not on your resume yet.</span>}
        </p>
      </div>

      <div className="mt-6 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-brand">
          <Label>Suggested update</Label>
          <Badge tone="brand">
            <Sparkles aria-hidden className="size-3.5" />
            Ready for your review
          </Badge>
        </div>
        {draft === null ? (
          <p className="rounded-lg border border-brand/30 bg-brand-soft/50 px-4 py-3 wrap-break-word text-ink">
            {proposed}
          </p>
        ) : (
          <TextArea
            label="Your version"
            hideLabel
            value={draft}
            onChange={(event) => review.editDraft(event.target.value)}
            error={draftError}
            maxLength={1000}
            readOnly={deciding}
            rows={3}
            autoFocus
          />
        )}
      </div>

      <div className="mt-6 flex gap-3">
        <Sparkles aria-hidden className="mt-0.5 size-5 shrink-0 text-brand" />
        <div>
          <p className="font-semibold">Why this helps</p>
          <p className="mt-1 wrap-break-word text-muted">{suggestion.rationale}</p>
        </div>
      </div>

      <div className="mt-6 border-t border-line-soft pt-5 text-sm">
        <p className="flex items-center gap-2 font-medium text-good">
          <CircleCheck aria-hidden className="size-4 shrink-0" />
          Grounded in your note · No new numbers or names added
        </p>
        {excerpts && <p className="mt-1 pl-6 wrap-break-word text-muted">From your note: {excerpts}</p>}
      </div>

      <div className="mt-6">
        {decisionError && <Notice error={decisionError} />}
        {(savingResume || unsavedResume) && (
          <p className="mb-4 text-sm text-muted">
            {savingResume
              ? "Saving your resume…"
              : "Your resume has edits that aren’t saved yet. Fix or save them in Your resume, then accept."}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={deciding}
            onClick={review.dismiss}
            className="text-sm font-medium text-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-60"
          >
            Dismiss suggestion
          </button>
          <div className="flex gap-3">
            {draft === null ? (
              canEdit(suggestion) && (
                <Button variant="secondary" disabled={deciding} onClick={review.startEditing}>
                  <Pencil aria-hidden className="size-4" />
                  Edit
                </Button>
              )
            ) : (
              <Button variant="secondary" disabled={deciding} onClick={review.cancelEditing}>
                Cancel
              </Button>
            )}
            <Button busy={accepting} disabled={deciding || savingResume || unsavedResume} onClick={review.accept}>
              {!accepting && <Check aria-hidden className="size-4" />}
              {draft === null ? "Accept & save" : "Save my version"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface QuestionProps extends ReviewDialogProps {
  note: Note;
}

function Question({ review, note }: QuestionProps) {
  const { draft, draftError, answering, deciding, otherReading, decisionError } = review;
  return (
    // On a phone, the question comes first and its note after.
    <div className="order-first min-w-0 flex-1 p-6 sm:p-8 md:order-none">
      <p className="text-sm text-muted">Follow-up question</p>
      <h3 className="mt-4 text-xl font-semibold tracking-tight">Add a little more detail</h3>
      <p className="mt-6 rounded-lg border border-brand/30 bg-brand-soft/50 px-4 py-3 wrap-break-word text-ink">
        {note.followUpQuestion}
      </p>
      <TextArea
        className="mt-6"
        label="Your answer"
        hint="It’s saved as a new note, and its suggestions join this review."
        value={draft ?? ""}
        onChange={(event) => review.editDraft(event.target.value)}
        error={draftError}
        maxLength={10000}
        readOnly={deciding}
        rows={3}
      />
      <div className="mt-6">
        {decisionError && <Notice error={decisionError} />}
        {otherReading && <p className="mb-4 text-sm text-muted">Answering waits while another note is read.</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={deciding}
            onClick={review.skip}
            className="text-sm font-medium text-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-60"
          >
            Skip question
          </button>
          <Button busy={answering} disabled={deciding || otherReading} onClick={review.answer}>
            {!answering && <Sparkles aria-hidden className="size-4" />}
            Answer & suggest
          </Button>
        </div>
      </div>
    </div>
  );
}
