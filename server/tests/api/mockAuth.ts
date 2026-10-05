import { HttpException } from "../../src/utils/httpExceptions";

// Replaces authService in database and API tests (jest.db.config.js): "Bearer test:<userId>" signs in.
export const verifyAccessToken = async (token: string) => {
  const [prefix, id] = token.split(":");
  if (prefix !== "test" || !id) throw new HttpException(401, "Sign in to continue");
  return { id };
};
