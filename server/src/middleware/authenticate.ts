import type { RequestHandler } from "express";
import { verifyAccessToken } from "../services/authService";
import { HttpException } from "../utils/httpExceptions";

/** Requires a Supabase access token (`Authorization: Bearer <token>`) and sets req.user. */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? "")?.[1];
  if (!token) throw new HttpException(401, "Sign in to continue");
  req.user = await verifyAccessToken(token);
  next();
};
