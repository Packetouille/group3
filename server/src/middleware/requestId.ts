import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";

const VALID_REQUEST_ID = /^[\w-]{1,128}$/;

/** Reuses a well-formed incoming x-request-id, otherwise generates one, and echoes it back. */
export const requestId: RequestHandler = (req, res, next) => {
  const incoming = req.get("x-request-id");
  req.requestId = incoming && VALID_REQUEST_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader("x-request-id", req.requestId);
  next();
};
