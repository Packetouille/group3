import { ArrowRight, LoaderCircle, ShieldCheck, Sparkles } from "lucide-react";
import { useNoteComposer } from "../../../hooks/useNoteComposer";
import { useOpenReview } from "../../../hooks/useReview";
import { formatWhen, noteKindOptions, noteKinds, plural } from "../../../utils/format";
import { Button } from "../../ui/Button";
import { Notice } from "../../ui/Notice";
import { Panel } from "../../ui/Panel";
import { SegmentedControl } from "../../ui/SegmentedControl";
import { TextArea } from "../../ui/TextArea";

// The note composer and what's waiting from earlier notes (design 02).
export function UpdatesPanel() {
  const openReview = useOpenReview();
  const composer = useNoteComposer(openReview);
  const { busy, suggestingFor, failed, nothingNew } = composer;
  return (
    <Panel
      title="What’s new with you?"
      description="A class, a project, a small win. Give your resume something new."
      icon={<Sparkles aria-hidden className="size-5 text-brand" />}
      action={
        composer.count > 0 && (
          <Button variant="ghost" onClick={() => openReview()} className="shrink-0">
            Review {composer.count}
            <ArrowRight aria-hidden className="size-4" />
          </Button>
        )
      }
    >
      {composer.loadError && <Notice error={composer.loadError} onAction={composer.retryLoad} />}
      {composer.saveError && <Notice error={composer.saveError} onAction={composer.submit} disabled={busy} />}
      {nothingNew && (
        <Notice
          message={
            nothingNew.asked
              ? "No changes to suggest yet. There’s a follow-up question about your note."
              : "No changes to suggest from that note. Try naming what you built and the tools you used."
          }
        />
      )}
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void composer.submit();
        }}
      >
        <TextArea
          label="What’s new?"
          hideLabel
          placeholder="I finished… Say what you built, the tools you used, and the part that was yours."
          value={composer.body}
          onChange={(event) => composer.write(event.target.value)}
          error={composer.error}
          maxLength={10000}
          readOnly={busy}
        />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            label="Kind of update"
            options={noteKindOptions}
            value={composer.category}
            onChange={composer.setCategory}
          />
          <Button type="submit" busy={busy}>
            {!busy && <Sparkles aria-hidden className="size-4" />}
            Suggest updates
          </Button>
        </div>
      </form>
      <p className="mt-4 flex items-center gap-2 text-xs text-muted">
        <ShieldCheck aria-hidden className="size-4 shrink-0 text-brand" />
        You’ll review every suggestion before your resume changes.
      </p>

      {composer.questions > 0 && (
        <p className="mt-4 text-sm text-ink">{plural(composer.questions, "question")} to answer</p>
      )}

      {composer.waitingNotes.length > 0 && (
        <section aria-labelledby="waiting-notes" className="mt-6 border-t border-line-soft pt-5">
          <h3 id="waiting-notes" className="text-sm font-semibold text-ink">
            Waiting for suggestions
          </h3>
          <ul className="mt-3 space-y-3">
            {composer.waitingNotes.map((note) => {
              const error = failed?.noteId === note.id ? failed.error : undefined;
              return (
                <li key={note.id} className="rounded-xl border border-line-soft p-4">
                  {error && <Notice error={error} />}
                  <p className="line-clamp-2 text-sm wrap-break-word text-ink">{note.body}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    <span>
                      {noteKinds[note.category]} note · {formatWhen(note.createdAt)}
                    </span>
                    {note.id === suggestingFor ? (
                      <span role="status" className="flex items-center gap-1.5 font-medium text-brand">
                        <LoaderCircle aria-hidden className="size-3.5 animate-spin" />
                        Reading your note… this takes a few seconds.
                      </span>
                    ) : (
                      <Button
                        variant="ghost"
                        disabled={busy}
                        onClick={() => void composer.suggest(note.id)}
                        className="px-3 py-1.5"
                      >
                        {error ? "Try again" : "Get suggestions"}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </Panel>
  );
}
