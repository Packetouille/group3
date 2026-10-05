import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from "jose";
import { env } from "../config/env";
import { HttpException } from "../utils/httpExceptions";
import { logger } from "../utils/logger";

export interface AuthUser {
  id: string;
}

// jose reports a failed key download as one of these; any other jose error is a bad token.
const keyFetchErrors = new Set(["ERR_JOSE_GENERIC", "ERR_JWKS_TIMEOUT", "ERR_JWKS_INVALID"]);

/** Verifies Supabase access tokens against the project's public keys. */
export function createTokenVerifier(keys: JWTVerifyGetKey, supabaseUrl: string) {
  return async (token: string): Promise<AuthUser> => {
    try {
      const { payload } = await jwtVerify(token, keys, {
        issuer: `${supabaseUrl}/auth/v1`,
        audience: "authenticated",
        algorithms: ["ES256"],
        requiredClaims: ["exp"],
      });
      if (typeof payload.sub !== "string" || payload.is_anonymous === true) {
        throw new HttpException(401, "Sign in to continue");
      }
      return { id: payload.sub };
    } catch (error) {
      if (error instanceof HttpException) throw error;
      if (error instanceof errors.JOSEError && !keyFetchErrors.has(error.code)) {
        throw new HttpException(401, "Sign in to continue");
      }
      logger.warn({ err: error }, "Could not load Supabase signing keys");
      throw new HttpException(503, "Sign-in is temporarily unavailable. Please try again.");
    }
  };
}

// createRemoteJWKSet caches the keys and re-fetches them when Supabase rotates keys.
export const verifyAccessToken = createTokenVerifier(
  createRemoteJWKSet(new URL(`${env.SUPABASE_URL}/auth/v1/.well-known/jwks.json`)),
  env.SUPABASE_URL
);
