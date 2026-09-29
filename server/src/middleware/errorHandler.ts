import type { ErrorRequestHandler } from "express";
import { env } from "../config/env";
import { HttpException } from "../utils/httpExceptions";
import { logger } from "../utils/logger";
import { sendError } from "../utils/response";

/** Turns every error into the same JSON shape. Must be registered last. */
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  const { requestId } = req;

  if (res.headersSent) {
    next(err);
    return;
  }

  if (err instanceof HttpException) {
    if (err.statusCode >= 500) logger.error({ requestId, err }, err.message);
    sendError(res, err.statusCode, err.message, requestId, err.details);
    return;
  }

  // Client errors raised by Express itself (malformed JSON, body too large) carry a 4xx
  // status and are safe to show.
  if (err?.expose && typeof err.status === "number" && err.status < 500) {
    sendError(res, err.status, err.message, requestId);
    return;
  }

  logger.error({ requestId, err }, "Unhandled error");
  const message = env.NODE_ENV === "development" ? String(err?.message ?? err) : "An unexpected error occurred";
  sendError(res, 500, message, requestId);
};
