import type { Request, RequestHandler } from "express";
import { sendSuccess } from "./response";

export interface BaseContext {
  requestId: string;
}

export interface HandlerResult<TData> {
  data: TData;
  statusCode?: number;
}

/**
 * Connects a route to a controller. `extract` pulls what the controller needs out of the
 * request, so controllers never touch Express objects. Thrown errors reach the error
 * handler automatically (Express 5 forwards rejected promises).
 */
export function createHandler<TContext extends BaseContext, TData>(
  extract: (req: Request) => TContext,
  handle: (ctx: TContext) => Promise<HandlerResult<TData>>
): RequestHandler {
  return async (req, res) => {
    const { data, statusCode = 200 } = await handle(extract(req));
    if (statusCode === 204) {
      res.status(204).end();
      return;
    }
    sendSuccess(res, statusCode, data);
  };
}
