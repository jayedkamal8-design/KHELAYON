import test from "node:test";
import assert from "node:assert/strict";
import {
  invitationEmailHtml,
  invitationEmailSubject,
  invitationEmailText,
} from "../src/lib/invitationEmail.ts";

/**
 * Invitation email content: the message must carry the one-time link, say
 * truthfully what the link does, and never promise more access than the
 * invitation grants.
 */

const base = {
  tournamentName: "Spring Cup",
  sport: "football",
  inviterName: "Rafi",
  scope: "tournament" as const,
  matchSummaries: [] as string[],
  inviteUrl: "https://khelayon.app/invite/AbC123-_x",
  expiresAt: "2026-12-21T12:00:00Z",
};

test("subject and text carry the inviter, tournament and the one-time link", () => {
  const subject = invitationEmailSubject(base);
  assert.match(subject, /Rafi invited you to score Spring Cup/);

  const text = invitationEmailText(base);
  assert.ok(text.includes(base.inviteUrl), "the link must appear in the text email");
  assert.match(text, /works once and expires/);
  assert.match(text, /every match in Spring Cup/);
  assert.match(text, /stay with the organizer/);
});

test("match-scoped invitations list exactly the assigned matches", () => {
  const input = {
    ...base,
    scope: "matches" as const,
    matchSummaries: ["Match 3 · Group A", "Semi-final 1"],
  };
  const text = invitationEmailText(input);
  assert.match(text, /2 assigned matches/);
  assert.ok(text.includes("Match 3 · Group A"));
  assert.ok(text.includes("Semi-final 1"));
  assert.doesNotMatch(text, /every match/);

  const html = invitationEmailHtml(input);
  assert.ok(html.includes("<li>Match 3 · Group A</li>"));
});

test("html escapes untrusted names and keeps the raw link as its own line", () => {
  const input = {
    ...base,
    tournamentName: `Cup <script>alert("x")</script>`,
  };
  const html = invitationEmailHtml(input);
  assert.doesNotMatch(html, /<script>/);
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(html.includes(`<a href="${base.inviteUrl}">`));
});

test("an invitation without an inviter still reads correctly", () => {
  const input = { ...base, inviterName: null };
  const subject = invitationEmailSubject(input);
  assert.equal(subject, "You are invited to score Spring Cup");
  assert.doesNotMatch(invitationEmailText(input), /Invited by/);
});
