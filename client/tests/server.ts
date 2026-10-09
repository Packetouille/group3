import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import type { Review } from "../src/store/api/notesApi";
import type { Profile } from "../src/store/api/profileApi";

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

// Answers the API in tests. By default the user is set up with nothing to review, which the app shell loads;
// each test adds or replaces responses with server.use(...).
export const server = setupServer(
  http.get("/api/me", () => HttpResponse.json({ success: true, data: { profile } })),
  http.get("/api/review", () => HttpResponse.json({ success: true, data: emptyReview }))
);
