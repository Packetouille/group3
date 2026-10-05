import { verifyAccessToken } from "../../src/services/authService";

it("signs API tests in with test tokens instead of real Supabase tokens", async () => {
  await expect(verifyAccessToken("test:user-123")).resolves.toEqual({ id: "user-123" });
  await expect(verifyAccessToken("a.real.jwt")).rejects.toMatchObject({ statusCode: 401 });
});
