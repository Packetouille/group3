import { useGetReviewQuery } from "../store/api/notesApi";
import type { ResumeDocument } from "../store/api/resumeApi";
import { useOpenReview } from "./useReview";

/**
 * Pending suggestions by where they'd go on `document`, and opening the review at one. One aimed at an entry that's
 * no longer on the resume is left to the review, so a section's dot always has a chip to go with it.
 */
export function useResumeSuggestions(document: ResumeDocument | undefined) {
  const openReview = useOpenReview();
  const suggestions = (useGetReviewQuery().data?.suggestions ?? []).filter(
    ({ target }) =>
      !("itemId" in target) ||
      (document?.[target.section] as { id: string }[] | undefined)?.some((item) => item.id === target.itemId)
  );
  return {
    // Whether a section has any, for its dot in "Your details".
    inSection: (section: keyof ResumeDocument) => suggestions.some(({ target }) => target.section === section),
    // An entry's, in the review's order.
    forItem: (itemId: string) => suggestions.filter(({ target }) => "itemId" in target && target.itemId === itemId),
    openReview,
  };
}
