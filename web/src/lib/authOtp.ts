// Email OTP helpers: error classification for the sign-in / verification
// screens. The OTP itself is handled ONLY by Supabase Auth (signInWithOtp /
// verifyOtp) — codes are never stored, compared or verified in application
// code. This module maps server error responses to clear UI states.

export const RESEND_COOLDOWN_SECONDS = 60;

export type OtpErrorKind =
  | "invalid"
  | "expired"
  | "rate_limited"
  | "network"
  | "generic";

export type OtpError = { kind: OtpErrorKind; message: string };

function readError(error: unknown): { code: string; message: string } {
  if (error && typeof error === "object") {
    const e = error as { code?: unknown; message?: unknown };
    return {
      code: typeof e.code === "string" ? e.code.toLowerCase() : "",
      message: typeof e.message === "string" ? e.message.toLowerCase() : "",
    };
  }
  return { code: "", message: typeof error === "string" ? error.toLowerCase() : "" };
}

// Classify an error from supabase.auth.signInWithOtp / verifyOtp.
// `context` only changes the wording, never the classification.
export function describeOtpError(error: unknown, context: "send" | "verify"): OtpError {
  const { code, message } = readError(error);

  // Network failures: fetch throws TypeError, or the SDK reports a fetch error.
  if (error instanceof TypeError || message.includes("fetch") || message.includes("network")) {
    return {
      kind: "network",
      message: "Network problem — check your connection and try again.",
    };
  }

  if (
    code.includes("rate_limit") ||
    code === "over_request_rate_limit" ||
    message.includes("rate limit") ||
    message.includes("too many")
  ) {
    return {
      kind: "rate_limited",
      message:
        context === "send"
          ? "Too many codes requested. Wait a few minutes before sending another."
          : "Too many attempts. Wait a few minutes and try again.",
    };
  }

  if (code === "otp_expired" || (message.includes("expired") && !message.includes("invalid"))) {
    return {
      kind: "expired",
      message: "That code has expired. Send a new one to continue.",
    };
  }

  if (message.includes("invalid") || message.includes("token")) {
    return {
      kind: "invalid",
      message:
        context === "send"
          ? "That email address doesn't look valid. Check it and try again."
          : "That code doesn't match. Check the 6 digits and try again.",
    };
  }

  return {
    kind: "generic",
    message:
      context === "send"
        ? "Could not send the code. Please try again."
        : "Verification failed. Please try again.",
  };
}
