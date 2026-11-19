import { useState } from "react";
import { selectSavingResume, useGetResumeQuery } from "../store/api/resumeApi";
import { useAppSelector } from "../store/hooks";
import { printedResume } from "../utils/format";
import { useDialog } from "./useDialog";

export type Template = "modern" | "classic";
export type ResumePreview = ReturnType<typeof useResumePreview>;

/** The preview dialog: the saved resume as it prints, and the template it's shown in. */
export function useResumePreview() {
  const { ref, open } = useDialog();
  const resume = useGetResumeQuery();
  // A save that's running would change what's shown, so the preview waits for it.
  const saving = useAppSelector(selectSavingResume);
  // Kept while the page is open, not on the account.
  const [template, setTemplate] = useState<Template>("modern");
  return {
    ref,
    open,
    template,
    setTemplate,
    saving,
    savedAt: resume.data?.savedAt,
    printed: resume.data && printedResume(resume.data.document),
    loadError: resume.isError ? resume.error : undefined,
    retryLoad: resume.refetch,
    retrying: resume.isFetching,
  };
}
