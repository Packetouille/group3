import { setupServer } from "msw/node";

// Answers the API in tests; each test adds the responses it needs with server.use(...).
export const server = setupServer();
