import pino from "pino";
import { env } from "../config/env";

const defaultLevel = { development: "debug", test: "silent", production: "info" }[env.NODE_ENV];

export const logger = pino({
  level: env.LOG_LEVEL ?? defaultLevel,
  redact: ["password", "*.password", "token", "*.token", "authorization", "*.authorization"],
  transport: env.NODE_ENV === "development" ? { target: "pino-pretty" } : undefined,
});
