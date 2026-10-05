export interface RateLimitConfig {
  windowMs: number;
  limit: number;
}

// Applies to every request that has no entry in endpointRateLimits.
export const defaultRateLimit: RateLimitConfig = { windowMs: 60_000, limit: 100 };

// Tighter limits for specific endpoints, keyed "METHOD /full/path", e.g.
// "POST /api/auth/login": { windowMs: 60_000, limit: 5 },
export const endpointRateLimits: Record<string, RateLimitConfig> = {};

export const rateLimitSkipPaths: readonly string[] = ["/api/health"];

// Per student, for each AI endpoint and job search: they cost money or call many job boards.
export const studentRateLimit: RateLimitConfig = { windowMs: 60 * 60_000, limit: 20 };
