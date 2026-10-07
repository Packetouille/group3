import { createClient } from "@supabase/supabase-js";
import { env } from "./env";

// Keeps the session in localStorage and refreshes the access token before it expires.
// main.tsx loads the app only when both settings exist, so they're set here.
export const supabase = createClient(env.supabaseUrl!, env.supabasePublishableKey!);
