import test from "node:test";
import assert from "node:assert/strict";
import { sendEmail, type SendEmailParams } from "../src/lib/brevo.ts";

/**
 * Brevo email-delivery regression tests. No network: every test injects a
 * fake fetcher. The honesty contract is pinned: ok:true ONLY when the Brevo
 * API accepted the message (2xx), and "not configured" is a distinct state so
 * callers can word it truthfully.
 */

function withEnv(env: Record<string, string | undefined>, fn: () => Promise<void>): Promise<void> {
  const saved: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(env)) {
    saved[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  return fn().finally(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
}

const baseParams = (fetcher: SendEmailParams["fetcher"]): SendEmailParams => ({
  to: { email: "scorekeeper@example.com" },
  subject: "You are invited to score Spring Cup",
  html: "<p>hello</p>",
  text: "hello",
  fetcher,
});

test("without BREVO_API_KEY the send is refused up front — nothing claims success", async () => {
  await withEnv({ BREVO_API_KEY: undefined, BREVO_SENDER_EMAIL: "noreply@khelayon.app" }, async () => {
    let called = false;
    const result = await sendEmail(
      baseParams(async () => {
        called = true;
        return new Response("{}");
      })
    );
    assert.equal(result.ok, false);
    assert.equal(result.configured, false);
    assert.equal(called, false, "must not call Brevo without configuration");
  });
});

test("a 2xx acceptance from Brevo is the only success path", async () => {
  await withEnv(
    { BREVO_API_KEY: "key-123", BREVO_SENDER_EMAIL: "noreply@khelayon.app", BREVO_SENDER_NAME: "KHELAYON" },
    async () => {
      const captured: { value?: { url: string; init: RequestInit } } = {};
      const result = await sendEmail(
        baseParams(async (url, init) => {
          captured.value = { url, init };
          return new Response(JSON.stringify({ messageId: "msg-42" }), { status: 201 });
        })
      );
      assert.deepEqual(result, { ok: true, messageId: "msg-42" });
      const request = captured.value;
      assert.ok(request);
      assert.equal(request.url, "https://api.brevo.com/v3/smtp/email");
      assert.equal(request.init.method, "POST");
      const headers = request.init.headers as Record<string, string>;
      assert.equal(headers["api-key"], "key-123");
      const body = JSON.parse(String(request.init.body)) as {
        sender: { name: string; email: string };
        to: { email: string }[];
        subject: string;
        htmlContent: string;
        textContent: string;
      };
      assert.deepEqual(body.sender, { name: "KHELAYON", email: "noreply@khelayon.app" });
      assert.deepEqual(body.to, [{ email: "scorekeeper@example.com" }]);
      assert.equal(body.subject, "You are invited to score Spring Cup");
      assert.equal(body.htmlContent, "<p>hello</p>");
      assert.equal(body.textContent, "hello");
    }
  );
});

test("a refusal from Brevo surfaces the service's own reason", async () => {
  await withEnv({ BREVO_API_KEY: "key-123", BREVO_SENDER_EMAIL: "noreply@khelayon.app" }, async () => {
    const result = await sendEmail(
      baseParams(async () =>
        new Response(JSON.stringify({ message: "invalid sender email" }), { status: 400 })
      )
    );
    assert.equal(result.ok, false);
    assert.equal(result.configured, true);
    assert.match(result.reason, /invalid sender email/);
  });
});

test("network failures are reported, never thrown", async () => {
  await withEnv({ BREVO_API_KEY: "key-123", BREVO_SENDER_EMAIL: "noreply@khelayon.app" }, async () => {
    const result = await sendEmail(
      baseParams(async () => {
        throw new Error("fetch failed");
      })
    );
    assert.equal(result.ok, false);
    assert.match(result.reason, /could not be reached/);
  });
});

test("an invalid recipient address is refused before any request", async () => {
  await withEnv({ BREVO_API_KEY: "key-123", BREVO_SENDER_EMAIL: "noreply@khelayon.app" }, async () => {
    let called = false;
    const result = await sendEmail({
      ...baseParams(async () => {
        called = true;
        return new Response("{}");
      }),
      to: { email: "not-an-email" },
    });
    assert.equal(result.ok, false);
    assert.equal(called, false);
    assert.match(result.reason, /recipient address is not valid/);
  });
});

test("a 2xx without a parseable body still counts as accepted", async () => {
  await withEnv({ BREVO_API_KEY: "key-123", BREVO_SENDER_EMAIL: "noreply@khelayon.app" }, async () => {
    const result = await sendEmail(
      baseParams(async () => new Response("", { status: 202 }))
    );
    assert.deepEqual(result, { ok: true, messageId: "" });
  });
});
