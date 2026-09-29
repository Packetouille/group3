import app from "./app";
import { env } from "./config/env";
import { sequelize } from "./database";
import { logger } from "./utils/logger";

async function start(): Promise<void> {
  try {
    await sequelize.authenticate();
    logger.info("Database connection established");
  } catch (error) {
    // Keep running so the app is usable (and /api/health reports it) while the database is unavailable.
    logger.error({ err: error }, "Database connection failed; check DATABASE_URL in server/.env");
  }

  const server = app.listen(env.PORT, (error) => {
    if (error) {
      logger.fatal({ err: error }, "Server failed to start");
      process.exit(1);
    }
    logger.info(`Server listening on http://localhost:${env.PORT}`);
  });

  const shutdown = (signal: string) => {
    logger.info(`${signal} received, shutting down`);
    server.close(async () => {
      await sequelize.close();
      process.exit(0);
    });
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

void start();
