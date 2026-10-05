import { HttpException } from "../../src/utils/httpExceptions";

// "Bearer test:<userId>" signs in as that user; API tests mock authService with this module.
export const verifyAccessToken = async (token: string) => {
  const [prefix, id] = token.split(":");
  if (prefix !== "test" || !id) throw new HttpException(401, "Sign in to continue");
  return { id };
};
