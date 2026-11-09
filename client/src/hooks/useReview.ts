import { useState } from "react";
import { useOutletContext } from "react-router";
import { useGetReviewQuery } from "../store/api/notesApi";
import { useGetResumeQuery } from "../store/api/resumeApi";
import { useAcceptSuggestionMutation, useDismissSuggestionMutation } from "../store/api/suggestionsApi";
import { useAppDispatch } from "../store/hooks";
import { showToast } from "../store/slices/toastsSlice";
import { changeTexts } from "../utils/format";
import { useDialog } from "./useDialog";

/** Opens the review, at a suggestion if one is given. The app shell passes it to the page. */
export type OpenReview = (suggestionId?: string) => void;
export const useOpenReview = () => useOutletContext<OpenReview>();

export type Review = ReturnType<typeof useReview>;

/** The review dialog: the pending suggestions, the one shown, and accepting, editing, or dismissing it. */
export function useReview() {
  const dispatch = useAppDispatch();
  const { ref, open: show } = useDialog();
  const review = useGetReviewQuery();
  const resume = useGetResumeQuery().data?.document;
  const [acceptSuggestion, accepting] = useAcceptSuggestionMutation();
  const [dismissSuggestion, dismissing] = useDismissSuggestionMutation();
  const [selectedId, setSelectedId] = useState<string>();
  // The person's own wording while they edit the shown suggestion.
  const [draft, setDraft] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<string>();

  // A decided suggestion leaves the list at once, rather than when the review reloads.
  const decided = [
    accepting.isSuccess && accepting.originalArgs?.suggestionId,
    dismissing.isSuccess && dismissing.originalArgs,
  ];
  const items = (review.data?.suggestions ?? []).filter((item) => !decided.includes(item.id));
  const asked = items.find((item) => item.id === selectedId);
  // A suggestion that was just generated arrives with the review's reload.
  const waitingForSelected = !asked && selectedId !== undefined && review.isFetching;
  const selected = asked ?? items[0];
  const deciding = accepting.isLoading || dismissing.isLoading;
  const decisionError =
    (accepting.isError && accepting.originalArgs?.suggestionId === selected?.id && accepting.error) ||
    (dismissing.isError && dismissing.originalArgs === selected?.id && dismissing.error) ||
    undefined;

  function select(id: string | undefined) {
    setSelectedId(id);
    setDraft(null);
    setDraftError(undefined);
  }

  function open(suggestionId?: string) {
    // Suggestions that arrive while it's open join the list without moving away from what's shown.
    if (ref.current?.open) return;
    select(suggestionId);
    show();
  }

  function nextAfter(id: string) {
    const index = items.findIndex((item) => item.id === id);
    return (items[index + 1] ?? items[index - 1])?.id;
  }

  async function accept() {
    if (!selected || deciding) return;
    let editedText: string | undefined;
    if (draft !== null) {
      const text = draft.trim();
      if (!text) return setDraftError("Write your version, or cancel to keep the suggestion.");
      // Unchanged text is a plain accept.
      if (text !== changeTexts(selected).proposed) editedText = text;
    }
    // One decision's error shows at a time.
    if (dismissing.isError) dismissing.reset();
    const next = nextAfter(selected.id);
    const result = await acceptSuggestion({ suggestionId: selected.id, editedText });
    if ("error" in result) return;
    dispatch(showToast("Saved to your resume."));
    select(next);
  }

  async function dismiss() {
    if (!selected || deciding) return;
    if (accepting.isError) accepting.reset();
    const next = nextAfter(selected.id);
    const result = await dismissSuggestion(selected.id);
    if (!("error" in result)) select(next);
  }

  return {
    ref,
    open,
    // Only what the dialog lists; follow-up questions join it in NOTE.2.
    count: review.data?.suggestions.length ?? 0,
    loaded: review.data !== undefined,
    loadError: review.isError ? review.error : undefined,
    retryLoad: review.refetch,
    resume,
    items,
    selected,
    waitingForSelected,
    select,
    draft,
    draftError,
    startEditing: () => selected && setDraft(changeTexts(selected).proposed),
    editDraft: (text: string) => {
      setDraft(text);
      setDraftError(undefined);
    },
    cancelEditing: () => select(selected?.id),
    accepting: accepting.isLoading,
    deciding,
    decisionError,
    accept,
    dismiss,
  };
}
