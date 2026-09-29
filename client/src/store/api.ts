import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

// Every successful server response is wrapped as { success: true, data }.
interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface HealthStatus {
  status: "ok" | "degraded";
  database: "up" | "down";
}

export const api = createApi({
  reducerPath: "api",
  baseQuery: fetchBaseQuery({ baseUrl: "/api" }),
  endpoints: (build) => ({
    getHealth: build.query<HealthStatus, void>({
      query: () => "/health",
      transformResponse: (response: ApiSuccess<HealthStatus>) => response.data,
    }),
  }),
});

export const { useGetHealthQuery } = api;
