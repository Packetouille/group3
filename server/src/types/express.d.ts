import type { AuthUser } from "../services/authService";

declare global {
  namespace Express {
    interface Request {
      /** Set by the requestId middleware on every request. */
      requestId: string;
      /** Set by the authenticate middleware on protected routes. */
      user?: AuthUser;
    }
  }
}

export {};
