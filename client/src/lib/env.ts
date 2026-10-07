// Both values are public by design: Supabase's publishable key is meant for browsers.
export const env = {
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
  supabasePublishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
};

// The Supabase client only starts with a full web address, so anything else counts as missing.
const isWebAddress = (value?: string) => !!value && /^https?:\/\//i.test(value) && URL.canParse(value);

export const missingEnv = (["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"] as const).filter((name) =>
  name === "VITE_SUPABASE_URL" ? !isWebAddress(import.meta.env[name]) : !import.meta.env[name]
);
