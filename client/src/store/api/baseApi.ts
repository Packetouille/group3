import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

// Every successful server response is wrapped as { success: true, data }.
export interface Envelope<T> {
  success: true;
  data: T;
}

export const unwrap = <T>(response: Envelope<T>) => response.data;

export interface HealthStatus {
  status: "ok" | "degraded";
  database: "up" | "down";
}

// Each feature adds its tags and endpoints with enhanceEndpoints and injectEndpoints.
export const baseApi = createApi({
  reducerPath: "api",
  // A full URL, because tests run fetch in Node, which can't resolve a bare "/api".
  baseQuery: fetchBaseQuery({ baseUrl: new URL("/api", window.location.origin).href }),
  tagTypes: [],
  endpoints: (build) => ({
    getHealth: build.query<HealthStatus, void>({
      query: () => "/health",
      transformResponse: unwrap<HealthStatus>,
    }),
  }),
});

export const { useGetHealthQuery } = baseApi;
