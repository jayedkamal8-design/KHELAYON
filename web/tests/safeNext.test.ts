import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeNextPath } from "../src/lib/safeNext.ts";

test("accepts plain in-app paths", () => {
  assert.equal(sanitizeNextPath("/dashboard"), "/dashboard");
  assert.equal(sanitizeNextPath("/t/world-cup"), "/t/world-cup");
  assert.equal(sanitizeNextPath("/t/world-cup?tab=register"), "/t/world-cup?tab=register");
  assert.equal(sanitizeNextPath("/t/world-cup#entries"), "/t/world-cup#entries");
  assert.equal(sanitizeNextPath("  /dashboard  "), "/dashboard");
});

test("rejects empty and missing values", () => {
  assert.equal(sanitizeNextPath(null), null);
  assert.equal(sanitizeNextPath(undefined), null);
  assert.equal(sanitizeNextPath(""), null);
  assert.equal(sanitizeNextPath("   "), null);
});

test("rejects absolute and protocol-relative URLs", () => {
  assert.equal(sanitizeNextPath("https://evil.com"), null);
  assert.equal(sanitizeNextPath("http://evil.com"), null);
  assert.equal(sanitizeNextPath("//evil.com"), null);
  assert.equal(sanitizeNextPath("javascript:alert(1)"), null);
  assert.equal(sanitizeNextPath("evil.com"), null);
});

test("rejects backslash tricks that browsers normalise to //", () => {
  assert.equal(sanitizeNextPath("/\\evil.com"), null);
  assert.equal(sanitizeNextPath("\\\\evil.com"), null);
  assert.equal(sanitizeNextPath("/ok\\path"), null);
  assert.equal(sanitizeNextPath("\\"), null);
});

test("rejects control characters", () => {
  assert.equal(sanitizeNextPath("/dash\nboard"), null);
  assert.equal(sanitizeNextPath("/\u0000x"), null);
});
