import { expect, it } from "vitest";
import { apiErrorMessage } from "../../src/store/api/baseApi";

it("passes on the server's message, field errors, and request ID", () => {
  const details = [{ field: "body", message: "Too small: expected string to have >=1 characters", code: "too_small" }];
  const error = {
    status: 400,
    data: { success: false, error: "Bad Request", message: "Validation failed", details, requestId: "req-1" },
  };
  expect(apiErrorMessage(error)).toEqual({ message: "Validation failed", details, requestId: "req-1" });
});

it.each([
  [
    "the server can't be reached",
    { status: "FETCH_ERROR", error: "TypeError: Failed to fetch" },
    "Can't reach the server.",
  ],
  [
    "the request takes too long",
    { status: "TIMEOUT_ERROR", error: "AbortError" },
    "That took too long. Please try again.",
  ],
  [
    "the response isn't JSON",
    { status: "PARSING_ERROR", originalStatus: 502, data: "<html>Bad Gateway</html>", error: "SyntaxError" },
    "Something went wrong. Please try again.",
  ],
  ["the response has no body", { status: 500, data: null }, "Something went wrong. Please try again."],
  [
    "the app itself failed",
    { name: "TypeError", message: "x is undefined" },
    "Something went wrong. Please try again.",
  ],
])("gives a plain message when %s", (_case, error, message) => {
  expect(apiErrorMessage(error)).toEqual({ message });
});
