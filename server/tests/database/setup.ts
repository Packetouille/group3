import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";

// Tests never make paid OpenAI calls: with an empty key, an unmocked AI call returns 503.
process.env.OPENAI_API_KEY = "";

// Jest's process.env copy doesn't see process.loadEnvFile(), so read .env directly.
const fromFile = parseEnv(readFileSync(join(__dirname, "../../.env"), "utf8"));
for (const [key, value] of Object.entries(fromFile)) process.env[key] ??= value;

// Throws unless TEST_DATABASE_URL points to a different Supabase project than DATABASE_URL.
require("../../src/database/config/config.js").test;
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
