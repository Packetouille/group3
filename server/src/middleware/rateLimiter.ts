import type { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { defaultRateLimit, endpointRateLimits, rateLimitSkipPaths, type RateLimitConfig } from "../config/rateLimiter";
import { HttpException } from "../utils/httpExceptions";
import { logger } from "../utils/logger";

// ponytail: in-memory counters, so limits reset on restart and aren't shared across server
// instances. Fine for one server; switch to a shared store (e.g. Redis) if we run several.
function createLimiter({ windowMs, limit }: RateLimitConfig) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (req, _res, next) => {
      logger.warn({ requestId: req.requestId, path: req.path }, "Rate limit exceeded");
      next(new HttpException(429, "Too many requests. Please try again later."));
    },
  });
}

// One limiter per configured endpoint, one shared limiter for everything else. Built up
// front so the set of limiters is fixed and can't grow with arbitrary request paths.
const defaultLimiter = createLimiter(defaultRateLimit);
const endpointLimiters = new Map(
  Object.entries(endpointRateLimits).map(([endpoint, config]) => [endpoint, createLimiter(config)])
);

export const rateLimiter: RequestHandler = (req, res, next) => {
  if (rateLimitSkipPaths.includes(req.path)) {
    next();
    return;
  }
  const limiter = endpointLimiters.get(`${req.method} ${req.path}`) ?? defaultLimiter;
  return limiter(req, res, next);
};
