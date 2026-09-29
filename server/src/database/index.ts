import { Sequelize } from "sequelize";
import { env } from "../config/env";

export const sequelize = new Sequelize(env.DATABASE_URL, {
  dialect: "postgres",
  logging: false,
  // Keep in sync with config/config.js (used by sequelize-cli for migrations).
  // ponytail: encrypted but the server certificate isn't verified. To verify, download the CA
  // certificate from the Supabase dashboard and pass it as `ca` instead of rejectUnauthorized.
  dialectOptions: { ssl: { require: true, rejectUnauthorized: false } },
  define: { underscored: true },
});
