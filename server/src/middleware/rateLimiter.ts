import type { RequestHandler } from "express";
import { type Options, rateLimit } from "express-rate-limit";
import {
  defaultRateLimit,
  endpointRateLimits,
  rateLimitSkipPaths,
  type RateLimitConfig,
  studentRateLimit,
} from "../config/rateLimiter";
import { HttpException } from "../utils/httpExceptions";
import { logger } from "../utils/logger";

// In-memory counters: they reset on restart, which is fine for the single local server.
function createLimiter({ windowMs, limit }: RateLimitConfig, options: Partial<Options> = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (req, _res, next) => {
      logger.warn({ requestId: req.requestId, path: req.path, userId: req.user?.id }, "Rate limit exceeded");
      next(new HttpException(429, "Too many requests. Please try again later."));
    },
    ...options,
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

/** Limits each signed-in student; use after authenticate. Each route that creates one keeps its own count. */
export const createStudentLimiter = (options: Partial<Options> = {}) =>
  createLimiter(studentRateLimit, { keyGenerator: (req) => req.user!.id, ...options });

/**
 * For AI routes where a 200 returns a saved result without calling OpenAI, so it doesn't count. The request that
 * loses a race also gets a 200 after its call, so simultaneous requests can undercount; fine for one local server.
 */
export const savedResultsDontCount: Partial<Options> = {
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode === 200,
};
