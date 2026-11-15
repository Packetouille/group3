import { QueryStatus } from "@reduxjs/toolkit/query";
import type { RootState } from "../index";
import { baseApi, unwrap } from "./baseApi";

// Months are "YYYY-MM" or null. Every id is a UUID the client creates, unique across the document.
export interface Bullet {
  id: string;
  text: string;
}

export interface ResumeLink {
  id: string;
  label: string;
  url: string;
}

export interface Education {
  id: string;
  school: string;
  degree: string;
  major: string;
  startMonth: string | null;
  endMonth: string | null;
  inProgress: boolean;
}

// A course or a skill.
export interface NamedItem {
  id: string;
  name: string;
}

export interface Project {
  id: string;
  name: string;
  context: string;
  startMonth: string | null;
  endMonth: string | null;
  ongoing: boolean;
  technologies: string[];
  url: string;
  bullets: Bullet[];
}

export interface Experience {
  id: string;
  title: string;
  organization: string;
  location: string;
  startMonth: string | null;
  endMonth: string | null;
  current: boolean;
  bullets: Bullet[];
}

export interface ResumeDocument {
  contact: { fullName: string; email: string; phone: string; location: string; links: ResumeLink[] };
  education: Education[];
  coursework: NamedItem[];
  skills: NamedItem[];
  projects: Project[];
  experience: Experience[];
}

// The server's limits (docs/api/api_reference.md, "The resume document"): characters, then list lengths.
export const resumeLimits = {
  text: 200,
  phone: 30,
  bulletText: 1000,
  links: 5,
  items: 50,
  bullets: 20,
  technologies: 20,
};

export interface Resume {
  document: ResumeDocument;
  version: number;
  savedAt: string;
}

export const resumeApi = baseApi.enhanceEndpoints({ addTagTypes: ["Resume", "Jobs", "Job"] }).injectEndpoints({
  endpoints: (build) => ({
    getResume: build.query<Resume, void>({
      query: () => "/resume",
      transformResponse: unwrap<Resume>,
      providesTags: ["Resume"],
    }),
    // version is the one the client loaded; a 409 means the resume changed since.
    saveResume: build.mutation<Resume, { document: ResumeDocument; version: number }>({
      query: (body) => ({ url: "/resume", method: "PUT", body }),
      transformResponse: unwrap<Resume>,
      // The jobs' comparisons may now be out of date.
      invalidatesTags: ["Resume", "Jobs", "Job"],
    }),
  }),
});

export const { useGetResumeQuery, useSaveResumeMutation } = resumeApi;

// Whether the resume is being saved; accepting a suggestion and comparing wait for it, so they use what's on screen.
export const selectSavingResume = (state: RootState) =>
  Object.values(state.api.mutations).some(
    (mutation) => mutation?.endpointName === "saveResume" && mutation.status === QueryStatus.pending
  );
