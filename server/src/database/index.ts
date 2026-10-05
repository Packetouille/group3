import { Sequelize } from "sequelize";
import { env } from "../config/env";

export const sequelize = new Sequelize(env.DATABASE_URL, {
  dialect: "postgres",
  logging: false,
  // Keep in sync with config/config.js (used by sequelize-cli for migrations).
  // Encrypted, but the server certificate isn't verified (pass Supabase's CA as `ca` to verify).
  dialectOptions: { ssl: { require: true, rejectUnauthorized: false } },
  define: { underscored: true },
});
