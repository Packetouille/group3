import { useGetJobsQuery, useSearchJobsMutation, type JobSearchFilters } from "../store/api/jobsApi";
import { useGetMeQuery } from "../store/api/profileApi";

export type JobSearch = ReturnType<typeof useJobSearch>;

/**
 * The openings' filters (the latest search's, or before the first one the profile's, in the US) and searching with
 * changes to them. `onSearched` runs after a search succeeds.
 */
export function useJobSearch(onSearched: () => void) {
  const profile = useGetMeQuery().data?.profile;
  const jobs = useGetJobsQuery();
  const [searchJobs, request] = useSearchJobsMutation();
  const saved: JobSearchFilters = jobs.data?.lastJobSearch?.filters ?? {
    roleLevel: profile?.targetLevel ?? "internship",
    location: "US",
    openToRemote: profile?.openToRemote ?? true,
  };
  // The new jobs reach the page with the list's refetch; until then, the search is still running.
  const refetching =
    request.isSuccess && !jobs.isError && (jobs.fulfilledTimeStamp ?? 0) < (request.fulfilledTimeStamp ?? 0);
  const searching = request.isLoading || refetching;
  // While a search runs, or after it fails, the filters show what was asked for.
  const filters = searching || request.isError ? { ...saved, ...request.originalArgs } : saved;

  async function search(changes: Partial<JobSearchFilters> = {}) {
    if (searching) return;
    const result = await searchJobs({ ...filters, ...changes });
    if (!("error" in result)) onSearched();
  }

  return { filters, searching, error: request.isError ? request.error : undefined, search };
}
