import type { BaseQueryFn, FetchArgs, FetchBaseQueryError, FetchBaseQueryMeta } from "@reduxjs/toolkit/query";
import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { supabase } from "../../lib/supabase";

// Every successful server response is wrapped as { success: true, data }.
export interface Envelope<T> {
  success: true;
  data: T;
}

export const unwrap = <T>(response: Envelope<T>) => response.data;

// For the two AI endpoints and job search; the server gives OpenAI 60 seconds.
export const longTimeout = 90_000;

const rawBaseQuery = fetchBaseQuery({
  // A full URL, because tests run fetch in Node, which can't resolve a bare "/api".
  baseUrl: new URL("/api", window.location.origin).href,
  timeout: 15_000,
  // supabase-js refreshes a token that's about to expire before returning it.
  prepareHeaders: async (headers) => {
    const { data } = await supabase.auth.getSession();
    if (data.session) headers.set("Authorization", `Bearer ${data.session.access_token}`);
    return headers;
  },
});

// A 401 gets one token refresh and retry, then signs the user out. Nothing else signs out: a 503 means a service is down.
// FetchBaseQueryMeta lets transformResponse read the status, like 201 (new) versus 200 (a saved result).
const baseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError, {}, FetchBaseQueryMeta> = async (
  args,
  api,
  extraOptions
) => {
  let result = await rawBaseQuery(args, api, extraOptions);
  if (result.error?.status !== 401) return result;
  const { data } = await supabase.auth.refreshSession();
  if (data.session) result = await rawBaseQuery(args, api, extraOptions);
  // "local" only clears this browser's session; the server already rejected the token.
  if (result.error?.status === 401) await supabase.auth.signOut({ scope: "local" });
  return result;
};

export interface FieldError {
  field: string;
  message: string;
  code: string;
}

export interface ApiErrorMessage {
  message: string;
  details?: FieldError[];
  requestId?: string;
}

const isFetchBaseQueryError = (error: unknown): error is FetchBaseQueryError =>
  typeof error === "object" && error !== null && "status" in error;

export const isNotFound = (error: unknown) => isFetchBaseQueryError(error) && error.status === 404;

/** What to show for a failed request: the server's message (always safe to show), or a plain one. */
export function apiErrorMessage(error: unknown): ApiErrorMessage {
  if (isFetchBaseQueryError(error)) {
    if (error.status === "FETCH_ERROR") return { message: "Can't reach the server." };
    if (error.status === "TIMEOUT_ERROR") return { message: "That took too long. Please try again." };
    const body = error.data as Partial<ApiErrorMessage> | null | undefined;
    if (typeof body?.message === "string") {
      return { message: body.message, details: body.details, requestId: body.requestId };
    }
  }
  return { message: "Something went wrong. Please try again." };
}

export interface HealthStatus {
  status: "ok" | "degraded";
  database: "up" | "down";
}

// Each feature adds its tags and endpoints with enhanceEndpoints and injectEndpoints.
export const baseApi = createApi({
  reducerPath: "api",
  baseQuery,
  // The default waits for every pending request, so a 60-second AI call would hold back every other refresh.
  invalidationBehavior: "immediately",
  tagTypes: [],
  endpoints: (build) => ({
    getHealth: build.query<HealthStatus, void>({
      query: () => "/health",
      transformResponse: unwrap<HealthStatus>,
    }),
  }),
});

export const { useGetHealthQuery } = baseApi;
