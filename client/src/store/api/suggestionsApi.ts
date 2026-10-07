import { baseApi, unwrap } from "./baseApi";
import type { Bullet, Resume } from "./resumeApi";

export type SuggestionStatus = "pending" | "accepted" | "edited" | "dismissed";
type ListSection = "education" | "coursework" | "skills" | "projects" | "experience";
type BulletSection = "projects" | "experience";

// What the suggestion changes; the operation decides the target's shape and the values' types.
export type SuggestionChange =
  | {
      operation: "set_field";
      target: { section: "contact"; field: string } | { section: ListSection; itemId: string; field: string };
      beforeValue: unknown;
      proposedValue: unknown;
    }
  | { operation: "add_item"; target: { section: ListSection }; beforeValue: null; proposedValue: unknown }
  | {
      operation: "append_bullet";
      target: { section: BulletSection; itemId: string };
      beforeValue: null;
      proposedValue: Bullet;
    }
  | {
      operation: "replace_bullet";
      target: { section: BulletSection; itemId: string; bulletId: string };
      beforeValue: string;
      proposedValue: string;
    };

export type Suggestion = SuggestionChange & {
  id: string;
  status: SuggestionStatus;
  title: string;
  rationale: string;
  // The words from the note that support the change.
  evidence: { noteId: string; excerpt: string }[];
  baseResumeVersion: number;
  createdAt: string;
};

export interface DismissedSuggestion {
  suggestion: { id: string; status: "dismissed"; reviewedAt: string };
}

export const suggestionsApi = baseApi
  .enhanceEndpoints({ addTagTypes: ["Review", "Resume", "Jobs", "Job"] })
  .injectEndpoints({
    endpoints: (build) => ({
      // editedText is the user's own wording in place of the proposal. Returns the updated resume.
      acceptSuggestion: build.mutation<Resume, { suggestionId: string; editedText?: string }>({
        query: ({ suggestionId, ...body }) => ({ url: `/suggestions/${suggestionId}/accept`, method: "POST", body }),
        transformResponse: unwrap<Resume>,
        invalidatesTags: ["Review", "Resume", "Jobs", "Job"],
      }),
      dismissSuggestion: build.mutation<DismissedSuggestion, string>({
        query: (suggestionId) => ({ url: `/suggestions/${suggestionId}/dismiss`, method: "POST" }),
        transformResponse: unwrap<DismissedSuggestion>,
        invalidatesTags: ["Review"],
      }),
    }),
  });

export const { useAcceptSuggestionMutation, useDismissSuggestionMutation } = suggestionsApi;
