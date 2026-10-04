// sequelize-cli config (migrations and seeders). The app connects in src/database/index.ts.
try {
  process.loadEnvFile();
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

// Supabase project ref: "postgres.REF" (pooler) or "db.REF.supabase.co" (direct).
const projectRef = (url) => {
  const { username, hostname } = new URL(url);
  return username.split(".")[1] ?? hostname.split(".")[1] ?? url;
};

const config = {
  use_env_variable: "DATABASE_URL",
  dialect: "postgres",
  dialectOptions: { ssl: { require: true, rejectUnauthorized: false } },
};

module.exports = {
  development: config,
  production: config,
  // Getter so the check only runs when the test environment is used.
  get test() {
    const { DATABASE_URL, TEST_DATABASE_URL } = process.env;
    if (!TEST_DATABASE_URL || (DATABASE_URL && projectRef(TEST_DATABASE_URL) === projectRef(DATABASE_URL))) {
      throw new Error(
        "TEST_DATABASE_URL must be set in server/.env and point to a different Supabase project than DATABASE_URL."
      );
    }
    return { ...config, use_env_variable: "TEST_DATABASE_URL" };
  },
};
