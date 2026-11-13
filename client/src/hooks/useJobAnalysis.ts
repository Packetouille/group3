import { skipToken } from "@reduxjs/toolkit/query";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { isNotFound } from "../store/api/baseApi";
import { useCompareJobMutation, useGetJobQuery } from "../store/api/jobsApi";
import { selectSavingResume } from "../store/api/resumeApi";
import { useAppStore } from "../store/hooks";

export const analyzerId = "resume-analyzer";
// The server's check (Zod's z.uuid()), so a link it would reject never becomes a request.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type JobAnalysis = ReturnType<typeof useJobAnalysis>;

/**
 * The job picked for the resume analyzer (`?job=` in the address), its saved comparison, and comparing it.
 * The workspace calls it once for the openings and the analyzer, so they share one comparison.
 */
export function useJobAnalysis() {
  const [searchParams, setSearchParams] = useSearchParams();
  // Job IDs are UUIDs; anything else in the address (a mangled link) is the same as none picked.
  const param = searchParams.get("job");
  const requestedId = param && uuid.test(param) ? param : null;
  const job = useGetJobQuery(requestedId ?? skipToken);
  const [compareJob, comparison] = useCompareJobMutation();
  const store = useAppStore();
  // The job whose comparison waits for the resume's running save, so the AI compares what's on screen.
  const [waitingFor, setWaitingFor] = useState<string>();
  // An old link, or another account's job, is the same as none picked.
  const jobId = isNotFound(job.error) ? null : requestedId;
  const forThisJob = jobId !== null && comparison.originalArgs === jobId;
  // A finished comparison reaches the page with the job's refetch; until then, say "comparing" over the old data.
  const refetching =
    comparison.isSuccess &&
    job.currentData !== undefined &&
    !job.isError &&
    (job.fulfilledTimeStamp ?? 0) < (comparison.fulfilledTimeStamp ?? 0);

  async function compare(id: string) {
    if (comparison.isLoading || waitingFor) return;
    setSearchParams(
      (params) => {
        params.set("job", id);
        return params;
      },
      { replace: true }
    );
    document.getElementById(analyzerId)?.scrollIntoView({ block: "nearest" });
    // Leaving a resume field to click Compare starts its save, or one right after the save that's running.
    while (selectSavingResume(store.getState())) {
      setWaitingFor(id);
      await new Promise<void>((resolve) => {
        const unsubscribe = store.subscribe(() => {
          if (selectSavingResume(store.getState())) return;
          unsubscribe();
          resolve();
        });
      });
      // The editor starts that next save in the same task as this one ends; check again after it.
      await new Promise((resolve) => setTimeout(resolve));
    }
    setWaitingFor(undefined);
    void compareJob(id);
  }

  // After a new search, the picked job is usually no longer in the list.
  function clear() {
    setSearchParams(
      (params) => {
        params.delete("job");
        return params;
      },
      { replace: true }
    );
  }

  return {
    jobId,
    detail: jobId ? job.currentData : undefined,
    loadError: jobId && job.isError ? job.error : undefined,
    retryLoad: job.refetch,
    // Any job, for the openings' buttons; this job, for the analyzer.
    anyComparing: comparison.isLoading || waitingFor !== undefined,
    comparing: (jobId !== null && waitingFor === jobId) || (forThisJob && (comparison.isLoading || refetching)),
    compareError: forThisJob && comparison.isError ? comparison.error : undefined,
    compare,
    clear,
  };
}
