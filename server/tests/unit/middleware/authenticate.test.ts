jest.mock("../../../src/services/authService", () => ({ verifyAccessToken: jest.fn() }));

import type { NextFunction, Request, Response } from "express";
import { authenticate } from "../../../src/middleware/authenticate";
import { verifyAccessToken } from "../../../src/services/authService";
import { HttpException } from "../../../src/utils/httpExceptions";

const verify = jest.mocked(verifyAccessToken);

const run = async (authorization?: string) => {
  const req = { headers: { authorization } } as Request;
  const next = jest.fn() as NextFunction;
  await authenticate(req, {} as Response, next);
  return { req, next };
};

beforeEach(() => verify.mockReset());

describe("authenticate", () => {
  it("rejects requests without exactly one Bearer token", async () => {
    for (const header of [undefined, "", "Bearer", "Bearer ", "Basic abc", "Bearer a.b.c extra"]) {
      await expect(run(header)).rejects.toMatchObject({ statusCode: 401 });
    }
    expect(verify).not.toHaveBeenCalled();
  });

  it("sets req.user from a verified token, accepting any case for Bearer", async () => {
    verify.mockResolvedValue({ id: "user-123" });
    const { req, next } = await run("bearer   a.b.c");
    expect(verify).toHaveBeenCalledWith("a.b.c");
    expect(req.user).toEqual({ id: "user-123" });
    expect(next).toHaveBeenCalledWith();
  });

  it("passes the verifier's error on", async () => {
    verify.mockRejectedValue(new HttpException(503, "Sign-in is temporarily unavailable. Please try again."));
    await expect(run("Bearer a.b.c")).rejects.toMatchObject({ statusCode: 503 });
  });
});
