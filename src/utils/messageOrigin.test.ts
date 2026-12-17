import { afterEach, describe, expect, it } from "vitest";
import { isTrustedMessageOrigin, trustedParentOrigin } from "./messageOrigin";

const originalParent = window.parent;

function frameWith(ancestors: string[], referrer: string) {
  Object.defineProperty(window, "parent", { configurable: true, value: {} });
  Object.defineProperty(window.location, "ancestorOrigins", { configurable: true, value: ancestors });
  Object.defineProperty(document, "referrer", { configurable: true, value: referrer });
}

afterEach(() => {
  Object.defineProperty(window, "parent", { configurable: true, value: originalParent });
  Object.defineProperty(document, "referrer", { configurable: true, value: "" });
});

describe("isTrustedMessageOrigin", () => {
  it("accepts https Reddit and Devvit hosts and their subdomains", () => {
    for (const origin of ["https://reddit.com", "https://www.reddit.com", "https://x.devvit.net", "https://i.redd.it", "https://a.snoo.dev"]) {
      expect(isTrustedMessageOrigin(origin)).toBe(true);
    }
  });

  it("rejects look-alike hosts, plain http and garbage", () => {
    for (const origin of ["https://evilreddit.com", "https://reddit.com.evil.io", "http://www.reddit.com", "null", "", "javascript:alert(1)"]) {
      expect(isTrustedMessageOrigin(origin)).toBe(false);
    }
  });

  it("allows local development over http or https", () => {
    expect(isTrustedMessageOrigin("http://localhost:5173")).toBe(true);
    expect(isTrustedMessageOrigin("https://127.0.0.1:8443")).toBe(true);
    expect(isTrustedMessageOrigin("ftp://localhost")).toBe(false);
  });
});

describe("trustedParentOrigin", () => {
  it("returns null when the page is not framed", () => {
    expect(trustedParentOrigin()).toBeNull();
  });

  it("prefers a trusted ancestor origin", () => {
    frameWith(["https://www.reddit.com"], "https://evil.example/page");
    expect(trustedParentOrigin()).toBe("https://www.reddit.com");
  });

  it("falls back to a trusted referrer and ignores untrusted ones", () => {
    frameWith(["https://evil.example"], "https://new.reddit.com/r/games/comments/1");
    expect(trustedParentOrigin()).toBe("https://new.reddit.com");

    frameWith([], "not a url");
    expect(trustedParentOrigin()).toBeNull();
  });
});
