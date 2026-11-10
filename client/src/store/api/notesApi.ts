import { QueryStatus } from "@reduxjs/toolkit/query";
import type { RootState } from "../index";
import { baseApi, longTimeout, unwrap } from "./baseApi";
import type { Suggestion } from "./suggestionsApi";

export type NoteCategory = "course" | "project" | "work" | "other";

export interface Note {
  id: string;
  // Set when this note answers another note's question.
  parentNoteId: string | null;
  category: NoteCategory;
  body: string;
  followUpQuestion: string | null;
  followUpSkippedAt: string | null;
  // null until suggestions are generated.
  generatedAt: string | null;
  createdAt: string;
}

export interface NoteInput {
  category: NoteCategory;
  body: string;
}

export interface Review {
  // Pending suggestions plus open questions: the number on the Review button.
  count: number;
  suggestions: (Suggestion & { note: Note })[];
  questions: Note[];
  // Notes without suggestions yet, for example after a failed AI call.
  waitingNotes: Note[];
}

export const notesApi = baseApi.enhanceEndpoints({ addTagTypes: ["Review"] }).injectEndpoints({
  endpoints: (build) => ({
    getReview: build.query<Review, void>({
      query: () => "/review",
      transformResponse: unwrap<Review>,
      providesTags: ["Review"],
    }),
    // Saves the note without calling the AI; generateSuggestions does that.
    createNote: build.mutation<{ note: Note }, NoteInput>({
      query: (body) => ({ url: "/notes", method: "POST", body }),
      transformResponse: unwrap<{ note: Note }>,
      invalidatesTags: ["Review"],
    }),
    // Calls OpenAI. Repeating it returns the saved result.
    generateSuggestions: build.mutation<{ note: Note; suggestions: Suggestion[] }, string>({
      query: (noteId) => ({ url: `/notes/${noteId}/suggestions`, method: "POST", timeout: longTimeout }),
      transformResponse: unwrap<{ note: Note; suggestions: Suggestion[] }>,
      invalidatesTags: ["Review"],
    }),
    // Returns the answer, a new note; generate its suggestions next.
    answerQuestion: build.mutation<{ note: Note }, NoteInput & { noteId: string }>({
      query: ({ noteId, ...body }) => ({ url: `/notes/${noteId}/answer`, method: "POST", body }),
      transformResponse: unwrap<{ note: Note }>,
      invalidatesTags: ["Review"],
    }),
    skipQuestion: build.mutation<{ note: Note }, string>({
      query: (noteId) => ({ url: `/notes/${noteId}/skip`, method: "POST" }),
      transformResponse: unwrap<{ note: Note }>,
      invalidatesTags: ["Review"],
    }),
  }),
});

export const {
  useGetReviewQuery,
  useCreateNoteMutation,
  useGenerateSuggestionsMutation,
  useAnswerQuestionMutation,
  useSkipQuestionMutation,
} = notesApi;

// Whether any note is being read, from the panel or the review; each is an OpenAI call, so one runs at a time.
export const selectReadingNote = (state: RootState) =>
  Object.values(state.api.mutations).some(
    (mutation) => mutation?.endpointName === "generateSuggestions" && mutation.status === QueryStatus.pending
  );
