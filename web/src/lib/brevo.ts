/**
 * Brevo (formerly Sendinblue) transactional email — the only place the app
 * talks to Brevo.
 *
 * Configuration (server-side environment variables, never exposed to the
 * browser):
 *   BREVO_API_KEY       — Brevo SMTP key (Settings → SMTP & API → API keys)
 *   BREVO_SENDER_EMAIL  — a sender address verified in the Brevo console
 *   BREVO_SENDER_NAME   — sender display name (default "KHELAYON")
 *
 * Delivery honesty contract: this function returns ok:true ONLY when the
 * Brevo API accepted the message (2xx). Callers must never report "sent"
 * unless they received ok:true, and must keep a copyable fallback when not.
 */

export type EmailAddress = { email: string; name?: string };

export type EmailResult =
  | { ok: true; messageId: string }
  | { ok: false; reason: string; configured: boolean };

const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

type Fetcher = (input: string, init: RequestInit) => Promise<Response>;

export type SendEmailParams = {
  to: EmailAddress;
  subject: string;
  html: string;
  text: string;
  /** Injected in tests; defaults to global fetch. */
  fetcher?: Fetcher;
  /** Milliseconds before the request aborts. Default 10s. */
  timeoutMs?: number;
};

function envConfig(): {
  apiKey: string | undefined;
  senderEmail: string | undefined;
  senderName: string;
} {
  return {
    apiKey: process.env.BREVO_API_KEY?.trim() || undefined,
    senderEmail: process.env.BREVO_SENDER_EMAIL?.trim() || undefined,
    senderName: process.env.BREVO_SENDER_NAME?.trim() || "KHELAYON",
  };
}

/**
 * Send one transactional email through Brevo. Never throws — failures are
 * returned as { ok: false, reason } so callers can report them honestly.
 */
export async function sendEmail(params: SendEmailParams): Promise<EmailResult> {
  const { apiKey, senderEmail, senderName } = envConfig();
  if (!apiKey || !senderEmail) {
    return {
      ok: false,
      configured: false,
      reason:
        "no email service is configured on this server (set BREVO_API_KEY and BREVO_SENDER_EMAIL)",
    };
  }

  const to = params.to.email.trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) {
    return { ok: false, configured: true, reason: "the recipient address is not valid" };
  }

  const fetcher: Fetcher = params.fetcher ?? ((input, init) => fetch(input, init));
  const timeoutMs = params.timeoutMs ?? 10_000;

  let response: Response;
  try {
    response = await fetcher(BREVO_ENDPOINT, {
      method: "POST",
      headers: {
        accept: "application/json",
        "api-key": apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: to }],
        subject: params.subject,
        htmlContent: params.html,
        textContent: params.text,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return { ok: false, configured: true, reason: `the email service could not be reached (${message})` };
  }

  if (!response.ok) {
    let detail = `the email service refused the message (HTTP ${response.status})`;
    try {
      const body = (await response.json()) as { message?: string };
      if (body?.message) detail = `the email service refused the message: ${body.message}`;
    } catch {
      // keep the HTTP-status detail
    }
    return { ok: false, configured: true, reason: detail };
  }

  let messageId = "";
  try {
    const body = (await response.json()) as { messageId?: string };
    messageId = body?.messageId ?? "";
  } catch {
    // a 2xx without a parseable body is still accepted
  }
  return { ok: true, messageId };
}
