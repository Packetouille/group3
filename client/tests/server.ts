import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import type { JobList } from "../src/store/api/jobsApi";
import type { Note, Review } from "../src/store/api/notesApi";
import type { Profile } from "../src/store/api/profileApi";
import type { Resume } from "../src/store/api/resumeApi";

export const profile: Profile = {
  id: "6a3b1c52-7d1e-4f0a-9b8e-2f4c6d8e0a1b",
  displayName: "John Doe",
  targetRole: "Software engineering",
  targetLevel: "internship",
  openToRemote: true,
  onboardingCompletedAt: "2026-09-15T14:00:00.000Z",
  createdAt: "2026-09-15T14:00:00.000Z",
  updatedAt: "2026-09-15T14:00:00.000Z",
};

// John's Supabase session, as the session listener receives it.
export const johnSession = {
  user: { id: profile.id, email: "john.doe@example.com", user_metadata: { full_name: "John Doe" } },
};

export const emptyReview: Review = { count: 0, suggestions: [], questions: [], waitingNotes: [] };

// John's seeded note and its pending suggestion, which rewrites a bullet of the Campus Inventory Tracker.
export const johnsNote: Note = {
  id: "0d6f3a1e-8b2c-4d5e-9f60-718293a4b5c6",
  parentNoteId: null,
  category: "project",
  body: "I finished our Campus Inventory Tracker using React and SQL. I designed the database schema and built the item search and filtering.",
  followUpQuestion: "Did you build this alone or with a team, and which parts were yours?",
  followUpSkippedAt: null,
  generatedAt: "2026-10-06T18:28:09.000Z",
  createdAt: "2026-10-06T18:28:00.000Z",
};

export const johnsSuggestion: Review["suggestions"][number] = {
  id: "8c2e4f6a-1b3d-4e5f-8a7b-9c0d1e2f3a4b",
  status: "pending",
  title: "Clarify your contribution",
  operation: "replace_bullet",
  target: { section: "projects", itemId: "tracker", bulletId: "tracker-1" },
  beforeValue: "Built an inventory web app for a class project.",
  proposedValue:
    "Built a campus inventory tracker using React and SQL; designed the database schema and implemented item search and filtering.",
  rationale: "Names the tools you used and makes your contribution clear, so an employer can see your experience.",
  evidence: [
    { noteId: johnsNote.id, excerpt: "I designed the database schema and built the item search and filtering" },
  ],
  baseResumeVersion: 2,
  createdAt: "2026-10-06T18:28:09.000Z",
  note: johnsNote,
};

export const emptyResume: Resume = {
  document: {
    contact: { fullName: "", email: "", phone: "", location: "", links: [] },
    education: [],
    coursework: [],
    skills: [],
    projects: [],
    experience: [],
  },
  version: 1,
  savedAt: "2026-09-15T14:00:00.000Z",
};

export const noJobs: JobList = { lastJobSearch: null, jobs: [] };

// Answers the API in tests. By default the user is set up, with an empty resume, nothing to review, and no
// job search, which is what the workspace loads; each test adds or replaces responses with server.use(...).
export const server = setupServer(
  http.get("/api/me", () => HttpResponse.json({ success: true, data: { profile } })),
  http.get("/api/review", () => HttpResponse.json({ success: true, data: emptyReview })),
  http.get("/api/resume", () => HttpResponse.json({ success: true, data: emptyResume })),
  http.get("/api/jobs", () => HttpResponse.json({ success: true, data: noJobs }))
);
