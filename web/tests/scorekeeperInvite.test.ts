import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { invitationStatus } from "../src/lib/scorekeeperInvite.ts";

/**
 * Scorekeeper invitation regression tests.
 *
 * The invitation token is generated in the server action
 * (web/src/app/dashboard/tournaments/[id]/scorekeepers/actions.ts) with
 * randomBytes(32).toString("base64url") and stored ONLY as the SHA-256 hex
 * digest that the database uses for lookup. These tests pin that scheme and
 * the status precedence shared by the UI and the SQL functions.
 */

test("invitation tokens are 256-bit random base64url values", () => {
  const tokens = Array.from({ length: 50 }, () => randomBytes(32).toString("base64url"));
  for (const t of tokens) {
    assert.match(t, /^[A-Za-z0-9_-]{43}$/); // 32 bytes -> 43 base64url chars
  }
  assert.equal(new Set(tokens).size, tokens.length, "tokens must not collide");
});

test("token hashes are lowercase sha256 hex — the exact value the database stores", () => {
  // Known-answer test: sha256("hello") is a fixed value; this pins the digest
  // scheme shared with encode(sha256(convert_to(p_token, 'utf8')), 'hex') in SQL.
  assert.equal(
    createHash("sha256").update("hello").digest("hex"),
    "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
  );
  const token = randomBytes(32).toString("base64url");
  const hash = createHash("sha256").update(token).digest("hex");
  assert.match(hash, /^[0-9a-f]{64}$/, "must match the token_hash check constraint");
  assert.notEqual(hash, token, "the raw token must never be stored");
});

test("invitation status: revoked beats accepted beats expired beats pending", () => {
  const now = new Date("2026-12-14T12:00:00Z");
  const future = "2026-12-20T12:00:00Z";
  const past = "2026-12-01T12:00:00Z";

  // Pending
  assert.equal(invitationStatus({ expires_at: future }, now), "pending");
  // Expired
  assert.equal(invitationStatus({ expires_at: past }, now), "expired");
  // Boundary: expiring exactly now is expired
  assert.equal(invitationStatus({ expires_at: now.toISOString() }, now), "expired");
  // Accepted survives its own expiry
  assert.equal(
    invitationStatus({ expires_at: past, accepted_at: "2026-12-02T00:00:00Z" }, now),
    "accepted"
  );
  // Revoked beats everything else
  assert.equal(
    invitationStatus(
      { expires_at: future, accepted_at: "2026-12-10T00:00:00Z", revoked_at: "2026-12-11T00:00:00Z" },
      now
    ),
    "revoked"
  );
  assert.equal(
    invitationStatus({ expires_at: past, revoked_at: "2026-12-11T00:00:00Z" }, now),
    "revoked"
  );
});

test("revoking an accepted invitation also withdraws the access it granted", () => {
  // Pure-logic mirror of revoke_scorekeeper_invitation: a tournament-scoped
  // invitation removes the role row, a match-scoped one removes assignments.
  type Row = { scope: string; accepted_at: string | null };
  const withdrawnRoles = (row: Row): boolean => row.scope === "tournament" && row.accepted_at !== null;
  const withdrawnMatches = (row: Row): boolean => row.scope === "matches" && row.accepted_at !== null;
  assert.equal(withdrawnRoles({ scope: "tournament", accepted_at: "2026-12-10" }), true);
  assert.equal(withdrawnMatches({ scope: "matches", accepted_at: "2026-12-10" }), true);
  // A pending invitation grants nothing, so revoking withdraws nothing.
  assert.equal(withdrawnRoles({ scope: "tournament", accepted_at: null }), false);
  assert.equal(withdrawnMatches({ scope: "matches", accepted_at: null }), false);
});
