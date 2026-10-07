import { baseApi, longTimeout, unwrap } from "./baseApi";
import type { TargetLevel } from "./profileApi";
import type { ResumeDocument } from "./resumeApi";

export interface JobSearchFilters {
  roleLevel: TargetLevel;
  location: string;
  openToRemote: boolean;
}

export interface Job {
  id: string;
  // Its rank in the search, from 1.
  position: number;
  source: "greenhouse" | "lever" | "ashby" | "demo";
  title: string;
  company: string;
  location: string | null;
  workplace: "remote" | "hybrid" | "onsite" | "unknown";
  // "other" is a senior role.
  roleLevel: "internship" | "entry_level" | "other" | "unknown";
  sourceUrl: string;
  publishedAt: string | null;
  searchedAt: string;
}

export type FitLabel = "strong" | "good" | "partial" | "insufficient_evidence";

export interface JobList {
  // null, with no jobs, before the first search.
  lastJobSearch: { searchedAt: string; filters: JobSearchFilters } | null;
  // outOfDate: the resume changed since the comparison.
  jobs: (Job & { latestComparison: { fitLabel: FitLabel; outOfDate: boolean } | null })[];
}

// Where the resume shows a requirement, and the exact words.
export interface ResumeEvidence {
  section: keyof ResumeDocument;
  itemId?: string;
  bulletId?: string;
  field?: string;
  quote: string;
}

export interface Requirement {
  requirement: string;
  postingExcerpt: string;
  assessment: "demonstrated" | "missing" | "unverified";
  explanation: string;
  resumeEvidence: ResumeEvidence[];
}

export interface Comparison {
  id: string;
  result: { fitLabel: FitLabel; summary: string; requirements: Requirement[] };
  resumeVersion: number;
  resumeSavedAt: string;
  // The resume that was compared, so the evidence can be shown after the resume changes.
  resumeSnapshot: ResumeDocument;
  createdAt: string;
  outOfDate: boolean;
}

export interface JobDetail {
  job: Job & { descriptionText: string };
  comparison: Comparison | null;
}

export const jobsApi = baseApi.enhanceEndpoints({ addTagTypes: ["Jobs", "Job"] }).injectEndpoints({
  endpoints: (build) => ({
    getJobs: build.query<JobList, void>({
      query: () => "/jobs",
      transformResponse: unwrap<JobList>,
      providesTags: ["Jobs"],
    }),
    getJob: build.query<JobDetail, string>({
      query: (jobId) => `/jobs/${jobId}`,
      transformResponse: unwrap<JobDetail>,
      providesTags: (_result, _error, jobId) => [{ type: "Job", id: jobId }],
    }),
    // Missing filters come from the profile; send {} to use them all.
    searchJobs: build.mutation<JobList, Partial<JobSearchFilters>>({
      query: (body) => ({ url: "/jobs/search", method: "POST", body, timeout: longTimeout }),
      transformResponse: unwrap<JobList>,
      invalidatesTags: ["Jobs"],
    }),
    // Calls OpenAI, unless the latest comparison already used the current resume.
    compareJob: build.mutation<JobDetail, string>({
      query: (jobId) => ({ url: `/jobs/${jobId}/comparison`, method: "POST", timeout: longTimeout }),
      transformResponse: unwrap<JobDetail>,
      invalidatesTags: (_result, _error, jobId) => [{ type: "Job", id: jobId }, "Jobs"],
    }),
  }),
});

export const { useGetJobsQuery, useGetJobQuery, useSearchJobsMutation, useCompareJobMutation } = jobsApi;
