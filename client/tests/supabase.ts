import { vi } from "vitest";

type SessionResult = { data: { session: { access_token: string } | null }; error: null };

export const session = (accessToken: string | null): SessionResult => ({
  data: { session: accessToken ? { access_token: accessToken } : null },
  error: null,
});

// Stands in for src/lib/supabase in every test (see setup.ts), so tests never reach Supabase.
// By default the user is signed in and a refresh fails; a test changes that with mockImplementation.
export const supabase = {
  auth: {
    getSession: vi.fn(async () => session("test-token")),
    refreshSession: vi.fn(async () => session(null)),
    signOut: vi.fn(async (_options?: { scope: "local" }) => ({ error: null })),
  },
};
