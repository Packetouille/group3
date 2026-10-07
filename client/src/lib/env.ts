// Both values are public by design: Supabase's publishable key is meant for browsers.
export const env = {
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
  supabasePublishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
};

export const missingEnv = (["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"] as const).filter(
  (name) => !import.meta.env[name]
);
