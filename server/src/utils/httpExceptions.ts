import { STATUS_CODES } from "node:http";
import type { ValidationErrorDetail } from "../types/api";

/**
 * An error with an HTTP status, e.g. `throw new HttpException(404, "Resume not found")`.
 * The error handler turns it into a JSON error response.
 */
export class HttpException extends Error {
  readonly statusCode: number;
  readonly details?: ValidationErrorDetail[];

  constructor(statusCode: number, message?: string, details?: ValidationErrorDetail[]) {
    super(message ?? STATUS_CODES[statusCode] ?? "Error");
    this.name = "HttpException";
    this.statusCode = statusCode;
    this.details = details;
  }
}
