import { useState } from "react";
import { useOutletContext } from "react-router";
import {
  selectReadingNote,
  useAnswerQuestionMutation,
  useGenerateSuggestionsMutation,
  useGetReviewQuery,
  useSkipQuestionMutation,
  type Note,
  type Review as ReviewData,
} from "../store/api/notesApi";
import { selectSavingResume, useGetResumeQuery } from "../store/api/resumeApi";
import { useAcceptSuggestionMutation, useDismissSuggestionMutation } from "../store/api/suggestionsApi";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { showToast } from "../store/slices/toastsSlice";
import { changeTexts } from "../utils/format";
import { useDialog } from "./useDialog";

/**
 * Opens the review, at a suggestion or question if one is given; given several, at the first still listed. The app
 * shell passes it to the page.
 */
export type OpenReview = (id?: string | string[]) => void;
export const useOpenReview = () => useOutletContext<OpenReview>();

// What the review lists: pending suggestions, then open follow-up questions (a question's id is its note's).
type ReviewEntry =
  | { kind: "suggestion"; id: string; note: Note; suggestion: ReviewData["suggestions"][number] }
  | { kind: "question"; id: string; note: Note };

export type Review = ReturnType<typeof useReview>;

/** The review dialog: what's waiting, the entry shown, and deciding a suggestion or answering a question. */
export function useReview() {
  const dispatch = useAppDispatch();
  const { ref, open: show } = useDialog();
  const review = useGetReviewQuery();
  const resume = useGetResumeQuery().data?.document;
  const [acceptSuggestion, accepting] = useAcceptSuggestionMutation();
  const [dismissSuggestion, dismissing] = useDismissSuggestionMutation();
  const [answerQuestion, answering] = useAnswerQuestionMutation();
  const [skipQuestion, skipping] = useSkipQuestionMutation();
  const [generateSuggestions, generating] = useGenerateSuggestionsMutation();
  const anyReading = useAppSelector(selectReadingNote);
  // An accepted suggestion must not land on top of resume edits: ones being saved, or ones the editor holds.
  const savingResume = useAppSelector(selectSavingResume);
  const unsavedResume = useAppSelector((state) => state.resumeEditor.unsaved);
  const [selectedId, setSelectedId] = useState<string>();
  // The person's own wording, for the entry it was typed in: an edit of a suggestion, or an answer to a question.
  const [draft, setDraft] = useState<{ id: string; text: string } | null>(null);
  const [draftError, setDraftError] = useState<string>();

  // A decided entry leaves the list at once, rather than when the review reloads.
  const decided = [
    accepting.isSuccess && accepting.originalArgs?.suggestionId,
    dismissing.isSuccess && dismissing.originalArgs,
    skipping.isSuccess && skipping.originalArgs,
    answering.isSuccess && answering.originalArgs?.noteId,
  ];
  const entries: ReviewEntry[] = [
    ...(review.data?.suggestions ?? []).map((suggestion) => ({
      kind: "suggestion" as const,
      id: suggestion.id,
      note: suggestion.note,
      suggestion,
    })),
    ...(review.data?.questions ?? []).map((note) => ({ kind: "question" as const, id: note.id, note })),
  ];
  const items = entries.filter((entry) => !decided.includes(entry.id));
  const asked = items.find((item) => item.id === selectedId);
  // A suggestion or question that was just generated arrives with the review's reload.
  const waitingForSelected = !asked && selectedId !== undefined && review.isFetching;
  const selected = asked ?? items[0];
  const draftText = draft && draft.id === selected?.id ? draft.text : null;
  // An answer's suggestions arrive with the review's reload; until then, it's still being read.
  const reading =
    generating.isLoading ||
    (generating.isSuccess &&
      !review.isError &&
      (review.fulfilledTimeStamp ?? 0) < (generating.fulfilledTimeStamp ?? 0));
  const deciding = accepting.isLoading || dismissing.isLoading || skipping.isLoading || answering.isLoading || reading;
  const decisionError =
    (accepting.isError && accepting.originalArgs?.suggestionId === selected?.id && accepting.error) ||
    (dismissing.isError && dismissing.originalArgs === selected?.id && dismissing.error) ||
    (skipping.isError && skipping.originalArgs === selected?.id && skipping.error) ||
    (answering.isError && answering.originalArgs?.noteId === selected?.id && answering.error) ||
    undefined;
  // A decision about an entry that's gone, like answering a question skipped in another tab (a 409).
  const listed = (id: string | undefined) => items.some((item) => item.id === id);
  const lostError =
    (accepting.isError && !listed(accepting.originalArgs?.suggestionId) && accepting.error) ||
    (dismissing.isError && !listed(dismissing.originalArgs) && dismissing.error) ||
    (skipping.isError && !listed(skipping.originalArgs) && skipping.error) ||
    (answering.isError && !listed(answering.originalArgs?.noteId) && answering.error) ||
    undefined;
  // What reading an answer gave, until the next pick: a failure, or nothing to change.
  const answerResult = reading
    ? undefined
    : generating.isError
      ? { error: generating.error }
      : generating.isSuccess && generating.data.suggestions.length === 0
        ? { nothingNew: true as const }
        : undefined;

  function select(id: string | undefined) {
    setSelectedId(id);
    setDraft(null);
    setDraftError(undefined);
  }

  function clearAnswerResult() {
    if (generating.isSuccess || generating.isError) generating.reset();
  }

  // A pick by the person clears what the last answer gave.
  function pick(id: string | undefined) {
    clearAnswerResult();
    select(id);
  }

  function open(id?: string | string[]) {
    // What arrives while it's open joins the list without moving away from what's shown.
    if (ref.current?.open) return;
    const ids = typeof id === "string" ? [id] : (id ?? []);
    // Opening at a new entry clears what an earlier answer gave; otherwise a failed read stays to be seen.
    if (ids.length) clearAnswerResult();
    // One just decided is passed over; one just generated isn't listed yet, and arrives with the review's reload.
    select(ids.find(listed) ?? ids[0] ?? items[0]?.id);
    show();
  }

  function nextAfter(id: string) {
    const index = items.findIndex((item) => item.id === id);
    return (items[index + 1] ?? items[index - 1])?.id;
  }

  // One decision's error shows at a time.
  function clearErrors() {
    for (const decision of [accepting, dismissing, skipping, answering]) if (decision.isError) decision.reset();
  }

  async function accept() {
    if (selected?.kind !== "suggestion" || deciding || savingResume || unsavedResume) return;
    let editedText: string | undefined;
    if (draftText !== null) {
      const text = draftText.trim();
      if (!text) return setDraftError("Write your version, or cancel to keep the suggestion.");
      // Unchanged text is a plain accept.
      if (text !== changeTexts(selected.suggestion).proposed) editedText = text;
    }
    clearErrors();
    const next = nextAfter(selected.id);
    const result = await acceptSuggestion({ suggestionId: selected.id, editedText });
    if ("error" in result) return;
    dispatch(showToast("Saved to your resume."));
    select(next);
  }

  async function dismiss() {
    if (selected?.kind !== "suggestion" || deciding) return;
    clearErrors();
    const next = nextAfter(selected.id);
    const result = await dismissSuggestion(selected.id);
    if (!("error" in result)) select(next);
  }

  async function skip() {
    if (selected?.kind !== "question" || deciding) return;
    clearErrors();
    const next = nextAfter(selected.id);
    const result = await skipQuestion(selected.id);
    if (!("error" in result)) select(next);
  }

  async function readAnswer(noteId: string) {
    const generated = await generateSuggestions(noteId);
    if (!("error" in generated)) select(generated.data.suggestions[0]?.id);
  }

  async function answer() {
    if (selected?.kind !== "question" || deciding || anyReading) return;
    const text = (draftText ?? "").trim();
    if (!text) return setDraftError("Write your answer, or skip the question.");
    clearErrors();
    clearAnswerResult();
    // The answer is a new note of the same kind; its suggestions come from both notes.
    const saved = await answerQuestion({ noteId: selected.id, category: selected.note.category, body: text });
    if ("error" in saved) return;
    select(undefined);
    await readAnswer(saved.data.note.id);
  }

  return {
    ref,
    open,
    count: review.data?.count ?? 0,
    loaded: review.data !== undefined,
    loadError: review.isError ? review.error : undefined,
    retryLoad: review.refetch,
    resume,
    items,
    selected,
    waitingForSelected,
    pick,
    draft: draftText,
    draftError,
    startEditing: () => {
      if (selected?.kind !== "suggestion") return;
      setSelectedId(selected.id);
      setDraft({ id: selected.id, text: changeTexts(selected.suggestion).proposed });
    },
    // Typing keeps this entry shown, even if new ones arrive ahead of it.
    editDraft: (text: string) => {
      if (!selected) return;
      setSelectedId(selected.id);
      setDraft({ id: selected.id, text });
      setDraftError(undefined);
    },
    cancelEditing: () => select(selected?.id),
    accepting: accepting.isLoading,
    savingResume,
    unsavedResume,
    answering: answering.isLoading,
    deciding,
    // Another note is being read, from the panel; answering waits for it.
    otherReading: anyReading && !reading,
    reading,
    decisionError,
    lostError,
    accept,
    dismiss,
    skip,
    answer,
    answerResult,
    next: () => pick(items[0]?.id),
    retryAnswer: () => generating.originalArgs && !anyReading && readAnswer(generating.originalArgs),
  };
}
