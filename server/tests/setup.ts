// Env vars the app needs at import time. Tests never open a database connection.
process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";
process.env.CORS_ORIGINS ??= "http://localhost:5173";
process.env.SUPABASE_URL ??= "https://supabase.invalid";
// Tests never make paid OpenAI calls, even with a key exported in the shell.
process.env.OPENAI_API_KEY = "";
