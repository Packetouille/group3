import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { validate } from "../../../src/middleware/validate";
import { HttpException } from "../../../src/utils/httpExceptions";

const bodySchema = z.object({
  name: z.string().trim().min(1),
  gradYear: z.coerce.number().int(),
});

function run(middleware: ReturnType<typeof validate>, req: object): jest.Mock {
  const next = jest.fn();
  middleware(req as Request, {} as Response, next as NextFunction);
  return next;
}

describe("validate", () => {
  it("replaces the body with the parsed values", () => {
    const req = { body: { name: "  Ada ", gradYear: "2027" } };
    const next = run(validate({ body: bodySchema }), req);

    expect(next).toHaveBeenCalledWith();
    expect(req.body).toEqual({ name: "Ada", gradYear: 2027 });
  });

  it("throws a 400 listing each invalid field", () => {
    let error: unknown;
    try {
      run(validate({ body: bodySchema }), { body: { name: " ", gradYear: "soon" } });
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).statusCode).toBe(400);
    expect((error as HttpException).details?.map((detail) => detail.field)).toEqual(["name", "gradYear"]);
  });

  it("replaces req.query even though Express 5 exposes it as a read-only getter", () => {
    const req = Object.create({
      get query() {
        return { page: "2" };
      },
    });
    run(validate({ query: z.object({ page: z.coerce.number() }) }), req);

    expect(req.query).toEqual({ page: 2 });
  });
});
