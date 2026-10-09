export type AuthMode = "signUp" | "logIn";

export interface AuthForm {
  fullName: string;
  email: string;
  password: string;
}

export type AuthErrors = Partial<Record<keyof AuthForm, string>>;

function emailError(email: string) {
  if (!email.trim()) return "Enter your email address.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return "Enter an email address like you@university.edu.";
}

export function validateSignUp({ fullName, email, password }: AuthForm): AuthErrors {
  const name = fullName.trim();
  return {
    // The server's limit for a profile's name.
    fullName: !name ? "Enter your name." : name.length > 100 ? "Use 100 characters or fewer." : undefined,
    email: emailError(email),
    // The same minimum is set in the Supabase project; its maximum is 72 bytes.
    password:
      password.length < 8
        ? "Use at least 8 characters."
        : new TextEncoder().encode(password).length > 72
          ? "Use a shorter password: 72 characters at most, fewer with accents or emoji."
          : undefined,
  };
}

export function validateLogIn({ email, password }: AuthForm): AuthErrors {
  return { email: emailError(email), password: password ? undefined : "Enter your password." };
}

// Supabase's error codes in plain words.
const authMessages: Record<string, string> = {
  invalid_credentials: "That email and password don't match.",
  user_already_exists: "An account with that email already exists. Log in instead.",
  email_exists: "An account with that email already exists. Log in instead.",
  weak_password: "Use a stronger password, with at least 8 characters.",
  email_address_invalid: "Enter an email address like you@university.edu.",
  over_request_rate_limit: "Too many tries. Wait a minute, then try again.",
  over_email_send_rate_limit: "Too many tries. Wait a minute, then try again.",
  signup_disabled: "New accounts are turned off right now.",
};

/** What to show when Supabase refuses a sign-up or log-in, or the request fails. */
export function authErrorMessage(error: unknown) {
  const { code, name } = (error ?? {}) as { code?: string; name?: string };
  if (code && authMessages[code]) return authMessages[code];
  if (name === "AuthRetryableFetchError") return "Can't reach the sign-in service. Check your connection.";
  return "Something went wrong. Please try again.";
}

/** Where to go after logging in: the requested page if it's on this site, else the workspace. */
export function redirectTarget(requested: string | null) {
  if (!requested?.startsWith("/")) return "/workspace";
  // Read the way the browser will: "//site", "/\site", and "/<tab>/site" are another site,
  // and "/.//site" becomes "//site".
  const url = new URL(requested, window.location.origin);
  if (url.origin !== window.location.origin || url.pathname.startsWith("//")) return "/workspace";
  // The landing page would send a signed-in user straight back.
  return url.pathname === "/" ? "/workspace" : url.pathname + url.search + url.hash;
}
