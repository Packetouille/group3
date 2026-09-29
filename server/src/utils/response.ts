import { STATUS_CODES } from "node:http";
import type { Response } from "express";
import type { ApiErrorResponse, ApiSuccessResponse, ValidationErrorDetail } from "../types/api";

export function sendSuccess<T>(res: Response, statusCode: number, data: T): void {
  const body: ApiSuccessResponse<T> = { success: true, data };
  res.status(statusCode).json(body);
}

export function sendError(
  res: Response,
  statusCode: number,
  message: string,
  requestId?: string,
  details?: ValidationErrorDetail[]
): void {
  const body: ApiErrorResponse = {
    success: false,
    error: STATUS_CODES[statusCode] ?? "Error",
    message,
    ...(details && { details }),
    ...(requestId && { requestId }),
  };
  res.status(statusCode).json(body);
}
