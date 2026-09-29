import type { RequestHandler } from "express";
import type { z } from "zod";
import { HttpException } from "../utils/httpExceptions";

type RequestPart = "body" | "params" | "query";

/**
 * Validates request parts against zod schemas and replaces them with the parsed values.
 * Usage: router.post("/", validate({ body: CreateNoteSchema }), handler)
 */
export const validate =
  (schemas: Partial<Record<RequestPart, z.ZodType>>): RequestHandler =>
  (req, _res, next) => {
    for (const part of ["params", "query", "body"] as const) {
      const schema = schemas[part];
      if (!schema) continue;

      const result = schema.safeParse(req[part]);
      if (!result.success) {
        const details = result.error.issues.map((issue) => ({
          field: issue.path.map(String).join("."),
          message: issue.message,
          code: issue.code,
        }));
        throw new HttpException(400, "Validation failed", details);
      }

      // Express 5 makes req.query a read-only getter, so shadow it rather than assign.
      Object.defineProperty(req, part, { value: result.data, writable: true, enumerable: true, configurable: true });
    }
    next();
  };
