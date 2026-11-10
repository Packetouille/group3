import { useState } from "react";
import {
  selectReadingNote,
  useCreateNoteMutation,
  useGenerateSuggestionsMutation,
  useGetReviewQuery,
  type NoteCategory,
} from "../store/api/notesApi";
import { useAppSelector } from "../store/hooks";
import type { OpenReview } from "./useReview";

/** The note being written, then its suggestions, and those of notes still waiting; one generation at a time. */
export function useNoteComposer(openReview: OpenReview) {
  const [body, setBody] = useState("");
  const [category, setCategory] = useState<NoteCategory>("project");
  const [error, setError] = useState<string>();
  const review = useGetReviewQuery();
  const [createNote, saving] = useCreateNoteMutation();
  const [generateSuggestions, generating] = useGenerateSuggestionsMutation();
  // Includes an answer being read in the review.
  const anyReading = useAppSelector(selectReadingNote);

  // The note leaves the waiting list with the review's reload; until then, it's still being read.
  const reloading =
    generating.isSuccess && !review.isError && (review.fulfilledTimeStamp ?? 0) < (generating.fulfilledTimeStamp ?? 0);
  const suggestingFor = generating.isLoading || reloading ? generating.originalArgs : undefined;
  const busy = saving.isLoading || suggestingFor !== undefined || anyReading;
  const result = generating.isSuccess ? generating.data : undefined;

  async function suggest(noteId: string) {
    if (busy) return;
    const generated = await generateSuggestions(noteId);
    if ("error" in generated) return;
    const { note, suggestions } = generated.data;
    // At its first suggestion, or at its question when that's all it got.
    if (suggestions.length || note.followUpQuestion) openReview(suggestions[0]?.id ?? note.id);
  }

  async function submit() {
    if (busy) return;
    const text = body.trim();
    if (!text) return setError("Write a sentence or two about what’s new.");
    const saved = await createNote({ category, body: text });
    if ("error" in saved) return;
    setBody("");
    await suggest(saved.data.note.id);
  }

  return {
    body,
    write: (text: string) => {
      setBody(text);
      setError(undefined);
    },
    category,
    setCategory,
    error,
    saving: saving.isLoading,
    saveError: saving.isError ? saving.error : undefined,
    busy,
    // The note being read now: the one just written, or a waiting one.
    suggestingFor,
    waitingNotes: review.data?.waitingNotes ?? [],
    failed: generating.isError ? { noteId: generating.originalArgs, error: generating.error } : undefined,
    // A generation that found nothing to change and asked nothing.
    nothingNew: result !== undefined && result.suggestions.length === 0 && result.note.followUpQuestion === null,
    count: review.data?.count ?? 0,
    loadError: review.isError && !review.data ? review.error : undefined,
    retryLoad: review.refetch,
    submit,
    suggest,
  };
}
