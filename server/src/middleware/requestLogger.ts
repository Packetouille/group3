import type { RequestHandler } from "express";
import { logger } from "../utils/logger";

/** Logs each response: errors at error/warn, everything else at debug (hidden in production). */
export const requestLogger: RequestHandler = (req, res, next) => {
  const start = Date.now();

  res.on("finish", () => {
    const message = `${req.method} ${req.originalUrl} ${res.statusCode} (${Date.now() - start}ms)`;
    const context = { requestId: req.requestId };

    if (res.statusCode >= 500) logger.error(context, message);
    else if (res.statusCode >= 400) logger.warn(context, message);
    else logger.debug(context, message);
  });

  next();
};
