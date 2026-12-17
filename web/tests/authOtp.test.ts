import { test } from "node:test";
import assert from "node:assert/strict";
import {
  describeOtpError,
  RESEND_COOLDOWN_SECONDS,
} from "../src/lib/authOtp.ts";

test("resend cooldown is sensible (60s)", () => {
  assert.equal(RESEND_COOLDOWN_SECONDS, 60);
});

test("expired code maps to the expired state", () => {
  const r = describeOtpError({ code: "otp_expired", message: "Token has expired" }, "verify");
  assert.equal(r.kind, "expired");
  assert.match(r.message, /expired/i);
});

test("combined Supabase message without code maps to invalid", () => {
  const r = describeOtpError(
    { message: "Token has expired or is invalid" },
    "verify"
  );
  assert.equal(r.kind, "invalid");
});

test("wrong code maps to the invalid state", () => {
  const r = describeOtpError({ message: "Invalid token" }, "verify");
  assert.equal(r.kind, "invalid");
  assert.match(r.message, /6 digits/i);
});

test("rate limits map to the rate-limited state with send-specific copy", () => {
  const send = describeOtpError(
    { code: "over_email_send_rate_limit", message: "For security purposes, you can only request this after 60 seconds" },
    "send"
  );
  assert.equal(send.kind, "rate_limited");
  assert.match(send.message, /wait/i);

  const verify = describeOtpError({ code: "over_request_rate_limit", message: "" }, "verify");
  assert.equal(verify.kind, "rate_limited");
});

test("network failures map to the network state", () => {
  assert.equal(describeOtpError(new TypeError("Failed to fetch"), "verify").kind, "network");
  assert.equal(describeOtpError({ message: "network error" }, "send").kind, "network");
});

test("anything else maps to generic with context wording", () => {
  const r = describeOtpError({ message: "something odd happened" }, "verify");
  assert.equal(r.kind, "generic");
  assert.match(r.message, /verification failed/i);
  const s = describeOtpError(undefined, "send");
  assert.equal(s.kind, "generic");
  assert.match(s.message, /could not send/i);
});
