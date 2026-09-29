// sequelize-cli config (migrations and seeders). The app connects in src/database/index.ts.
try {
  process.loadEnvFile();
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

const config = {
  use_env_variable: "DATABASE_URL",
  dialect: "postgres",
  dialectOptions: { ssl: { require: true, rejectUnauthorized: false } },
};

module.exports = { development: config, production: config };
