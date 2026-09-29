declare global {
  namespace Express {
    interface Request {
      /** Set by the requestId middleware on every request. */
      requestId: string;
    }
  }
}

export {};
