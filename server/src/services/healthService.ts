import { sequelize } from "../database";
import { logger } from "../utils/logger";

export interface HealthStatus {
  status: "ok" | "degraded";
  database: "up" | "down";
}

export async function checkHealth(): Promise<HealthStatus> {
  try {
    await sequelize.authenticate();
    return { status: "ok", database: "up" };
  } catch (error) {
    logger.warn({ err: error }, "Health check: database unreachable");
    return { status: "degraded", database: "down" };
  }
}
