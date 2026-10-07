import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import { makeStore, type AppDispatch, type AppStore } from "../../src/store";
import { baseApi } from "../../src/store/api/baseApi";
import { jobsApi } from "../../src/store/api/jobsApi";
import { notesApi } from "../../src/store/api/notesApi";
import { profileApi } from "../../src/store/api/profileApi";
import { resumeApi } from "../../src/store/api/resumeApi";
import { suggestionsApi } from "../../src/store/api/suggestionsApi";
import { server } from "../server";

const jobId = "8fb0e426-334c-44a7-bfba-b25fdd386f8f";
const otherJobId = "3c9d2a17-5b6e-4f80-9a1b-2c3d4e5f6a7b";
const noteId = "0d6f3a1e-8b2c-4d5e-9f60-718293a4b5c6";
const suggestionId = "8c2e4f6a-1b3d-4e5f-8a7b-9c0d1e2f3a4b";
const emptyResume = {
  contact: { fullName: "", email: "", phone: "", location: "", links: [] },
  education: [],
  coursework: [],
  skills: [],
  projects: [],
  experience: [],
};

const ok = (data: unknown) => HttpResponse.json({ success: true, data });

// Answers every endpoint, and counts how many times each query loads.
function answerApi() {
  const loads: Record<string, number> = {};
  const load = (query: string) => {
    loads[query] = (loads[query] ?? 0) + 1;
    return ok({});
  };
  server.use(
    http.get("/api/me", () => load("profile")),
    http.get("/api/resume", () => load("resume")),
    http.get("/api/review", () => load("review")),
    http.get("/api/jobs", () => load("jobs")),
    http.get("/api/jobs/:id", ({ params }) => load(params.id === jobId ? "job" : "otherJob")),
    // The mutations, by exact route, so a wrong URL or method fails as an unanswered request.
    http.post("/api/me", () => ok({})),
    http.patch("/api/me", () => ok({})),
    http.put("/api/resume", () => ok({})),
    http.post("/api/notes", () => ok({})),
    http.post("/api/notes/:id/suggestions", () => ok({})),
    http.post("/api/notes/:id/answer", () => ok({})),
    http.post("/api/notes/:id/skip", () => ok({})),
    http.post("/api/suggestions/:id/accept", () => ok({})),
    http.post("/api/suggestions/:id/dismiss", () => ok({})),
    http.post("/api/jobs/search", () => ok({})),
    http.post("/api/jobs/:id/comparison", () => ok({}))
  );
  return loads;
}

const finishLoading = (store: AppStore) => Promise.all(store.dispatch(baseApi.util.getRunningQueriesThunk()));

const mutations: [string, (dispatch: AppDispatch) => Promise<unknown>, string[]][] = [
  [
    "setting up the profile",
    (dispatch) => dispatch(profileApi.endpoints.setUpProfile.initiate({ displayName: "Jane Doe" })),
    ["profile", "resume", "review", "jobs"],
  ],
  [
    "updating the profile",
    (dispatch) => dispatch(profileApi.endpoints.updateProfile.initiate({ openToRemote: true })),
    ["profile"],
  ],
  [
    "saving the resume",
    (dispatch) => dispatch(resumeApi.endpoints.saveResume.initiate({ document: emptyResume, version: 1 })),
    ["resume", "jobs", "job", "otherJob"],
  ],
  [
    "adding a note",
    (dispatch) =>
      dispatch(notesApi.endpoints.createNote.initiate({ category: "course", body: "Finished Statistics 101." })),
    ["review"],
  ],
  [
    "generating suggestions",
    (dispatch) => dispatch(notesApi.endpoints.generateSuggestions.initiate(noteId)),
    ["review"],
  ],
  [
    "answering a question",
    (dispatch) =>
      dispatch(notesApi.endpoints.answerQuestion.initiate({ noteId, category: "project", body: "I used R." })),
    ["review"],
  ],
  ["skipping a question", (dispatch) => dispatch(notesApi.endpoints.skipQuestion.initiate(noteId)), ["review"]],
  [
    "accepting a suggestion",
    (dispatch) => dispatch(suggestionsApi.endpoints.acceptSuggestion.initiate({ suggestionId })),
    ["review", "resume", "jobs", "job", "otherJob"],
  ],
  [
    "dismissing a suggestion",
    (dispatch) => dispatch(suggestionsApi.endpoints.dismissSuggestion.initiate(suggestionId)),
    ["review"],
  ],
  ["searching for jobs", (dispatch) => dispatch(jobsApi.endpoints.searchJobs.initiate({})), ["jobs"]],
  ["comparing a job", (dispatch) => dispatch(jobsApi.endpoints.compareJob.initiate(jobId)), ["jobs", "job"]],
];

it.each(mutations)("%s refreshes only the queries it changes", async (_mutation, run, refreshed) => {
  const loads = answerApi();
  const store = makeStore();
  store.dispatch(profileApi.endpoints.getMe.initiate());
  store.dispatch(resumeApi.endpoints.getResume.initiate());
  store.dispatch(notesApi.endpoints.getReview.initiate());
  store.dispatch(jobsApi.endpoints.getJobs.initiate());
  store.dispatch(jobsApi.endpoints.getJob.initiate(jobId));
  store.dispatch(jobsApi.endpoints.getJob.initiate(otherJobId));
  await finishLoading(store);
  expect(loads).toEqual({ profile: 1, resume: 1, review: 1, jobs: 1, job: 1, otherJob: 1 });

  await run(store.dispatch);
  const expected = Object.fromEntries(Object.keys(loads).map((query) => [query, refreshed.includes(query) ? 2 : 1]));
  await vi.waitFor(() => expect(loads).toEqual(expected));
  // Every refresh starts at once, so none can arrive after this.
  await finishLoading(store);
  expect(loads).toEqual(expected);
});

it("refreshes right away, even while a slow AI call or search is still running", async () => {
  const loads = answerApi();
  let finishSearch = () => {};
  server.use(
    http.post("/api/jobs/search", () => new Promise<Response>((resolve) => (finishSearch = () => resolve(ok({})))))
  );
  const store = makeStore();
  store.dispatch(notesApi.endpoints.getReview.initiate());
  await finishLoading(store);

  const search = store.dispatch(jobsApi.endpoints.searchJobs.initiate({}));
  await store.dispatch(suggestionsApi.endpoints.dismissSuggestion.initiate(suggestionId));
  await vi.waitFor(() => expect(loads.review).toBe(2));
  finishSearch();
  await search;
});
