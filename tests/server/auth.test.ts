import { describe, expect, test } from "vitest";
import { extractBearerToken, isAuthorizedToken, readTokenFromUrl } from "../../src/server/auth";

describe("auth", () => {
  test("accepts an exact bearer token match", () => {
    expect(isAuthorizedToken("secret", "secret")).toBe(true);
    expect(extractBearerToken("Bearer secret")).toBe("secret");
  });

  test("rejects missing, malformed, and incorrect tokens", () => {
    expect(isAuthorizedToken(undefined, "secret")).toBe(false);
    expect(isAuthorizedToken("wrong", "secret")).toBe(false);
    expect(extractBearerToken("Basic secret")).toBeUndefined();
    expect(extractBearerToken(undefined)).toBeUndefined();
  });

  test("reads a websocket token from query parameters", () => {
    expect(readTokenFromUrl("/ws/sessions/abc?token=secret")).toBe("secret");
    expect(readTokenFromUrl("/ws/sessions/abc")).toBeUndefined();
  });
});
