import { createLocalJWKSet, errors, exportJWK, generateKeyPair, type KeyLike, SignJWT } from "jose";
import { createTokenVerifier } from "../../../src/services/authService";
import { HttpException } from "../../../src/utils/httpExceptions";

const supabaseUrl = "https://project.supabase.co";
let verify: ReturnType<typeof createTokenVerifier>;
let signingKey: KeyLike;
let otherKey: KeyLike;

beforeAll(async () => {
  const pair = await generateKeyPair("ES256");
  signingKey = pair.privateKey;
  otherKey = (await generateKeyPair("ES256")).privateKey;
  const publicJwk = { ...(await exportJWK(pair.publicKey)), kid: "key-1", alg: "ES256" };
  verify = createTokenVerifier(createLocalJWKSet({ keys: [publicJwk] }), supabaseUrl);
});

const token = (
  options: { claims?: object; sub?: string | null; issuer?: string; audience?: string; expires?: number | string } = {},
  key: KeyLike | Uint8Array = signingKey,
  header: { alg: string; kid: string } = { alg: "ES256", kid: "key-1" }
) => {
  const jwt = new SignJWT({ role: "authenticated", ...options.claims })
    .setProtectedHeader(header)
    .setIssuer(options.issuer ?? `${supabaseUrl}/auth/v1`)
    .setAudience(options.audience ?? "authenticated")
    .setIssuedAt()
    .setExpirationTime(options.expires ?? "1h");
  if (options.sub !== null) jwt.setSubject(options.sub ?? "user-123");
  return jwt.sign(key);
};

const statusOf = (promise: Promise<unknown>) =>
  promise.then(
    () => 200,
    (error: unknown) => (error instanceof HttpException ? error.statusCode : "not an HttpException")
  );

describe("createTokenVerifier", () => {
  it("returns the user ID from a valid token", async () => {
    await expect(verify(await token())).resolves.toEqual({ id: "user-123" });
  });

  it("rejects expired, wrong-project, and tampered tokens with 401", async () => {
    const past = Math.floor(Date.now() / 1000) - 60;
    const tokens = [
      await token({ expires: past }),
      await token({ issuer: "https://other.supabase.co/auth/v1" }),
      await token({ audience: "anon" }),
      await token({}, otherKey),
      await token({}, signingKey, { alg: "ES256", kid: "unknown-key" }),
      await token({}, new TextEncoder().encode("a-shared-secret-at-least-32-bytes!"), { alg: "HS256", kid: "key-1" }),
      "not-a-token",
    ];
    for (const bad of tokens) expect(await statusOf(verify(bad))).toBe(401);
  });

  it("rejects anonymous users and tokens without a subject or expiry", async () => {
    expect(await statusOf(verify(await token({ claims: { is_anonymous: true } })))).toBe(401);
    expect(await statusOf(verify(await token({ sub: null })))).toBe(401);
    const noExpiry = await new SignJWT({ role: "authenticated" })
      .setProtectedHeader({ alg: "ES256", kid: "key-1" })
      .setIssuer(`${supabaseUrl}/auth/v1`)
      .setAudience("authenticated")
      .setSubject("user-123")
      .sign(signingKey);
    expect(await statusOf(verify(noExpiry))).toBe(401);
  });

  it("returns 503 when the keys can't be fetched", async () => {
    const outages = [
      new errors.JOSEError("Expected 200 OK from the JSON Web Key Set HTTP response"),
      new errors.JWKSInvalid(),
      new errors.JWKSTimeout(),
      new TypeError("fetch failed"),
    ];
    for (const outage of outages) {
      const unavailable = createTokenVerifier(async () => {
        throw outage;
      }, supabaseUrl);
      await expect(unavailable(await token())).rejects.toMatchObject({ statusCode: 503, cause: outage });
    }
  });
});
