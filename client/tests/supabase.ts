import { vi } from "vitest";

type SessionResult = { data: { session: { access_token: string } | null }; error: null };
type AuthResult = {
  data: { session: { access_token: string } | null };
  error: { code?: string; name?: string; message: string } | null;
};

export const session = (accessToken: string | null): SessionResult => ({
  data: { session: accessToken ? { access_token: accessToken } : null },
  error: null,
});

// Stands in for src/lib/supabase in every test (see setup.ts), so tests never reach Supabase.
// By default the user is signed in, a refresh fails, and sign-up and log-in succeed; a test changes that
// with mockImplementation. Nothing here emits session events: tests dispatch sessionChanged instead.
export const supabase = {
  auth: {
    getSession: vi.fn(async () => session("test-token")),
    refreshSession: vi.fn(async () => session(null)),
    signOut: vi.fn(async (_options?: { scope: "local" }) => ({ error: null })),
    signUp: vi.fn(async (_credentials: object): Promise<AuthResult> => session("test-token")),
    signInWithPassword: vi.fn(async (_credentials: object): Promise<AuthResult> => session("test-token")),
  },
};
