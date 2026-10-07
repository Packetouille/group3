import { baseApi, unwrap } from "./baseApi";

export type TargetLevel = "internship" | "entry_level" | "both";

export interface Profile {
  id: string;
  displayName: string;
  targetRole: string | null;
  targetLevel: TargetLevel;
  openToRemote: boolean;
  onboardingCompletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateProfileRequest {
  displayName?: string;
  targetRole?: string | null;
  targetLevel?: TargetLevel;
  openToRemote?: boolean;
  onboardingComplete?: true;
}

export const profileApi = baseApi
  .enhanceEndpoints({ addTagTypes: ["Profile", "Resume", "Review", "Jobs"] })
  .injectEndpoints({
    endpoints: (build) => ({
      // profile is null until first-login setup.
      getMe: build.query<{ profile: Profile | null }, void>({
        query: () => "/me",
        transformResponse: unwrap<{ profile: Profile | null }>,
        providesTags: ["Profile"],
      }),
      // Also creates the empty resume. Until now, the resume, review, and jobs returned 404.
      setUpProfile: build.mutation<{ profile: Profile }, { displayName: string }>({
        query: (body) => ({ url: "/me", method: "POST", body }),
        transformResponse: unwrap<{ profile: Profile }>,
        invalidatesTags: ["Profile", "Resume", "Review", "Jobs"],
      }),
      updateProfile: build.mutation<{ profile: Profile }, UpdateProfileRequest>({
        query: (body) => ({ url: "/me", method: "PATCH", body }),
        transformResponse: unwrap<{ profile: Profile }>,
        invalidatesTags: ["Profile"],
      }),
    }),
  });

export const { useGetMeQuery, useSetUpProfileMutation, useUpdateProfileMutation } = profileApi;
