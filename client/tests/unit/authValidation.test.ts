import { describe, expect, it } from "vitest";
import { redirectTarget, validateLogIn, validateSignUp } from "../../src/utils/authValidation";

const valid = { fullName: "Jane Doe", email: "jane.doe@example.com", password: "12345678" };

describe("validateSignUp", () => {
  it("accepts a name, an email address, and a password of 8 characters", () => {
    expect(validateSignUp(valid)).toEqual({});
  });

  it("names each problem", () => {
    expect(validateSignUp({ fullName: "  ", email: "", password: "1234567" })).toEqual({
      fullName: "Enter your name.",
      email: "Enter your email address.",
      password: "Use at least 8 characters.",
    });
  });

  it.each(["jane", "jane@", "jane@example", "jane doe@example.com"])("rejects %j as an email address", (email) => {
    expect(validateSignUp({ ...valid, email }).email).toBe("Enter an email address like you@university.edu.");
  });

  it("keeps the password within Supabase's 72 bytes", () => {
    expect(validateSignUp({ ...valid, password: "a".repeat(72) }).password).toBeUndefined();
    expect(validateSignUp({ ...valid, password: "a".repeat(73) }).password).toBe(
      "Use a shorter password: 72 characters at most, fewer with accents or emoji."
    );
    // 37 characters, 74 bytes.
    expect(validateSignUp({ ...valid, password: "é".repeat(37) }).password).toBe(
      "Use a shorter password: 72 characters at most, fewer with accents or emoji."
    );
  });

  it("keeps the name within a profile's 100 characters, not counting outer spaces", () => {
    expect(validateSignUp({ ...valid, fullName: "a".repeat(101) }).fullName).toBe("Use 100 characters or fewer.");
    expect(validateSignUp({ ...valid, fullName: ` ${"a".repeat(100)} ` }).fullName).toBeUndefined();
  });
});

describe("validateLogIn", () => {
  it("needs an email address and a password of any length", () => {
    expect(validateLogIn({ ...valid, fullName: "", password: "short" })).toEqual({});
    expect(validateLogIn({ fullName: "", email: "", password: "" })).toEqual({
      email: "Enter your email address.",
      password: "Enter your password.",
    });
  });
});

describe("redirectTarget", () => {
  it.each([
    ["/workspace?tab=jobs", "/workspace?tab=jobs"],
    [null, "/workspace"],
    ["//evil.example", "/workspace"],
    ["/\\evil.example", "/workspace"],
    // The browser drops tabs and newlines, leaving "//evil.example".
    ["/\t/evil.example", "/workspace"],
    ["/\n/evil.example", "/workspace"],
    ["/./", "/workspace"],
    ["/.//evil.example", "/workspace"],
    ["/workspace/..//evil.example", "/workspace"],
    ["//evil.example/settings", "/workspace"],
    ["/workspace#jobs", "/workspace#jobs"],
    ["https://evil.example", "/workspace"],
    ["workspace", "/workspace"],
    ["/", "/workspace"],
    ["/?redirect=/workspace", "/workspace"],
  ])("sends %j to %s", (requested, target) => {
    expect(redirectTarget(requested)).toBe(target);
  });
});
