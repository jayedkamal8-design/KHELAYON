/**
 * Invitation email content — pure builders so tests can assert exactly what
 * gets sent. The wording is deliberately honest: a one-time link, expiring,
 * and nothing claiming broader access than the invitation grants.
 */

export type InvitationEmailInput = {
  tournamentName: string;
  sport: string | null;
  inviterName: string | null;
  scope: "tournament" | "matches";
  matchSummaries: string[];
  inviteUrl: string;
  expiresAt: string; // ISO
};

function scopeLine(input: InvitationEmailInput): string {
  if (input.scope === "tournament") {
    return `Access covers every match in ${input.tournamentName}.`;
  }
  const matches = input.matchSummaries.length;
  return `Access covers ${matches} assigned match${matches === 1 ? "" : "es"}:\n${input.matchSummaries
    .map((m) => `  - ${m}`)
    .join("\n")}`;
}

function expiryLine(input: InvitationEmailInput): string {
  const when = new Date(input.expiresAt).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });
  return `This invitation works once and expires ${when} (UTC).`;
}

export function invitationEmailSubject(input: InvitationEmailInput): string {
  return input.inviterName
    ? `${input.inviterName} invited you to score ${input.tournamentName}`
    : `You are invited to score ${input.tournamentName}`;
}

export function invitationEmailText(input: InvitationEmailInput): string {
  return [
    "You have been invited to be a scorekeeper.",
    "",
    `Tournament: ${input.tournamentName}${input.sport ? ` (${input.sport})` : ""}`,
    input.inviterName ? `Invited by: ${input.inviterName}` : null,
    "",
    scopeLine(input),
    "",
    "Accept the invitation here:",
    input.inviteUrl,
    "",
    "You will sign in (Google or magic link) and can then record match events and",
    "scores for your assigned matches. Tournament settings, registrations,",
    "payments and result confirmation stay with the organizer.",
    "",
    expiryLine(input),
  ]
    .filter((line) => line !== null)
    .join("\n");
}

export function invitationEmailHtml(input: InvitationEmailInput): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const matchesHtml =
    input.scope === "matches" && input.matchSummaries.length > 0
      ? `<ul>${input.matchSummaries.map((m) => `<li>${esc(m)}</li>`).join("")}</ul>`
      : `<p>${esc(scopeLine(input))}</p>`;
  return [
    `<p>You have been invited to be a scorekeeper.</p>`,
    `<p><strong>${esc(input.tournamentName)}</strong>${input.sport ? ` (${esc(input.sport)})` : ""}<br/>`,
    input.inviterName ? `Invited by: ${esc(input.inviterName)}</p>` : `</p>`,
    matchesHtml,
    `<p><a href="${esc(input.inviteUrl)}">Accept the invitation</a></p>`,
    `<p>${esc(input.inviteUrl)}</p>`,
    `<p>You will sign in (Google or magic link) and can then record match events and scores ` +
      `for your assigned matches. Tournament settings, registrations, payments and result ` +
      `confirmation stay with the organizer.</p>`,
    `<p>${esc(expiryLine(input))}</p>`,
  ].join("\n");
}
