import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * Static database-policy regression tests. There is no live database in CI,
 * so these scan the SQL that defines the schema and functions and enforce the
 * security rules the project depends on. They fail when a migration breaks a
 * rule — the exact class of mistake that has bitten this project before.
 */

const MIGRATIONS_DIR = new URL("../..//supabase/migrations/", import.meta.url).pathname;

const files = readdirSync(MIGRATIONS_DIR)
  .filter((f) => f.endsWith(".sql"))
  .sort();
const sql: Record<string, string> = {};
for (const f of files) sql[f] = readFileSync(join(MIGRATIONS_DIR, f), "utf8");

test("the migration set is non-trivial and every file parses as text", () => {
  assert.ok(files.length >= 25, `expected the full migration set, found ${files.length} files`);
  // The Milestone-1 foundation and grants must be present (they were once lost).
  assert.ok(files.includes("20261206000000_milestone1_foundation.sql"));
  assert.ok(files.includes("20261206000100_milestone1_grants.sql"));
  assert.match(sql["20261206000000_milestone1_foundation.sql"], /create table public\.tournaments/);
});

test("every SECURITY DEFINER function pins its search_path", () => {
  const offenders: string[] = [];
  for (const [f, s] of Object.entries(sql)) {
    for (const m of s.matchAll(/create or replace function([\s\S]*?)\$\$;/gi)) {
      const block = m[0];
      if (/security\s+definer/i.test(block) && !/search_path/i.test(block)) {
        const name = block.match(/function\s+((?:public\.)?\w+)/i);
        offenders.push(`${f}: ${name?.[1] ?? "?"}`);
      }
    }
  }
  assert.deepEqual(offenders, []);
});

test("core tables have row level security enabled", () => {
  // Covered by migration 0001 + later migrations; tables created only on the
  // live TEST project (entries, payments, ...) are listed in docs/PRODUCTION.md
  // and verified there with a live query.
  for (const t of ["profiles", "organizations", "organization_members", "tournaments", "role_assignments", "audit_logs", "platform_admins"]) {
    const ok = Object.values(sql).some((s) =>
      new RegExp(`alter\\s+table\\s+public\\.${t}\\s+enable\\s+row\\s+level\\s+security`, "i").test(s)
    );
    assert.ok(ok, `no migration enables RLS on public.${t}`);
  }
});

test("no secrets or service-role keys in the web application", () => {
  const srcRoot = new URL("../src/", import.meta.url).pathname;
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]
    );
  for (const f of walk(srcRoot)) {
    if (!/\.(ts|tsx|js|mjs)$/.test(f)) continue;
    const s = readFileSync(f, "utf8");
    assert.ok(!/service_role/i.test(s), `${f} mentions service_role`);
    assert.ok(!/SUPABASE_SECRET|SECRET_KEY|PRIVATE_KEY/.test(s), `${f} references a secret name`);
  }
});

test("public_registration never returns phone numbers or emails", () => {
  const s = sql["20261226000000_team_registration_payment.sql"];
  const block = s.split("function public.public_registration")[1]?.split("$$;")[0] ?? "";
  assert.ok(block.length > 0, "public_registration must exist");
  // Contact data lives in the caller-only register_online; the public reader
  // may only expose display names, references and the organizer's payment info.
  assert.ok(!/\bphone\b/i.test(block), "public_registration must not read phone");
  assert.ok(!/\bemail\b/i.test(block), "public_registration must not read email");
});

test("register_online keeps its duplicate-registration guard and roster rules", () => {
  const s = sql["20261226000000_team_registration_payment.sql"] + (sql["20261225000000_register_online_hardening.sql"] ?? "");
  assert.match(s, /already registered for this tournament/i);
  assert.match(s, /team_members/, "roster rows must be saved");
  assert.match(s, /advisory_xact_lock/, "concurrent registrations must serialize");
});

test("organizer payment config columns carry explicit grants (the 0013 rule)", () => {
  // tournaments is column-granted; every added column needs its own grant.
  const s = sql["20261226000000_team_registration_payment.sql"];
  assert.match(s, /grant select \(payment_methods, payment_required_before_approval\)/i);
  assert.match(s, /grant update \(payment_methods, payment_required_before_approval\)/i);
  assert.match(s, /grant select \(logo_url\) on public\.teams/i);
});

test("helper grants never open admin-only functions to anon", () => {
  for (const [f, s] of Object.entries(sql)) {
    for (const m of s.matchAll(/grant execute on function public\.(\w+)\([^)]*\) to ([^;]+);/gi)) {
      const target = m[2].toLowerCase();
      const fn = m[1].toLowerCase();
      if (fn.startsWith("admin_") || fn === "admin_bootstrap_grant") {
        assert.ok(!target.includes("anon"), `${f}: ${fn} granted to anon`);
        assert.ok(!target.includes("public"), `${f}: ${fn} granted to public`);
      }
    }
  }
});

// ---------------------------------------------------------------------------
// Scorekeeper invitation system (migration 20261227000000)

test("scorekeeper invitation tables exist with RLS enabled", () => {
  const s = sql["20261227000000_scorekeeper_invitations.sql"];
  assert.ok(s, "migration 20261227000000_scorekeeper_invitations.sql must exist");
  for (const t of [
    "scorekeeper_invitations",
    "scorekeeper_invitation_matches",
    "match_scorekeepers",
    "scoring_sessions",
  ]) {
    assert.match(s, new RegExp(`create table (if not exists )?public\\.${t}\\b`, "i"), `missing table ${t}`);
    assert.match(
      s,
      new RegExp(`alter\\s+table\\s+public\\.${t}\\s+enable\\s+row\\s+level\\s+security`, "i"),
      `RLS not enabled on ${t}`
    );
  }
});

test("invitation tokens are stored as hashes, never raw; single-use with expiry and revocation", () => {
  const s = sql["20261227000000_scorekeeper_invitations.sql"];
  // The only token column is a 64-hex sha256 digest with a uniqueness check.
  assert.match(s, /token_hash\s+text\s+not null unique check \(token_hash ~ '\^\[0-9a-f\]\{64\}\$'\)/i);
  assert.doesNotMatch(
    s,
    /create table public\.scorekeeper_invitations \([\s\S]*?\btoken\s+text\b/i,
    "the raw invitation token must never be stored"
  );
  // The accept path claims the row atomically: pending AND unrevoked AND unexpired.
  const accept = s.slice(s.indexOf("accept_scorekeeper_invitation"));
  assert.match(accept, /accepted_at is null/);
  assert.match(accept, /revoked_at is null/);
  assert.match(accept, /expires_at > now\(\)/);
  // Everything is audited.
  for (const action of [
    "scorekeeper_invitation.created",
    "scorekeeper_invitation.accepted",
    "scorekeeper_invitation.revoked",
    "scorekeeper_invitation.resent",
    "scoring.claim",
    "match_event.add",
  ]) {
    assert.ok(s.includes(`'${action}'`), `audit action ${action} missing`);
  }
});

test("scoring authorization: kh_can_score + results guard + restored claim/ping", () => {
  const s = sql["20261227000000_scorekeeper_invitations.sql"];
  assert.match(s, /create or replace function public\.kh_can_score\(p_match uuid\)/i);
  assert.match(s, /create or replace function public\.kh_is_tournament_boss\(p_tournament uuid\)/i);
  // Results can only be entered/changed by the tournament boss — a table-level
  // trigger, so direct RPC calls cannot bypass it.
  assert.match(s, /create or replace function public\.match_results_boss_guard\(\)/i);
  assert.match(s, /create trigger match_results_boss_guard/i);
  assert.match(s, /before insert or update on public\.match_results/i);
  // claim_scoring/ping_scoring are restored with the app's exact contract:
  // drop-first, 2-minute stale takeover, force takeover restricted, grants.
  assert.match(s, /drop function if exists public\.claim_scoring\(uuid, boolean\)/i);
  assert.match(s, /drop function if exists public\.ping_scoring\(uuid\)/i);
  assert.match(s, /interval '2 minutes'/i);
  assert.match(s, /grant execute on function public\.claim_scoring\(uuid, boolean\) to authenticated/i);
  // The app-facing scoring functions accept assigned match scorekeepers and
  // audit what they do.
  const addEvent = s.slice(s.indexOf("add_match_event("));
  assert.match(addEvent.slice(0, addEvent.indexOf("\n$$;") + 4), /kh_can_score/);
  assert.match(addEvent.slice(0, addEvent.indexOf("\n$$;") + 4), /match_event\.add/);
  // Every definer in this migration pins its search_path, including the
  // drop+create functions the global scan above does not see.
  for (const m of s.matchAll(/create (?:or replace )?function([\s\S]*?)\$\$;/gi)) {
    const block = m[0];
    if (/security\s+definer/i.test(block)) {
      assert.match(block, /search_path/i, `unpinned search_path in ${block.slice(0, 80)}`);
    }
  }
});

test("the dead spaced role names are gone from the scoring/void functions", () => {
  // Role names with a space ('tournament owner') never matched the
  // role_assignments enum, so only the creator could cancel an event or edit
  // a result. The 20261227 migration restores these functions with the
  // underscored role names. Comments are stripped before checking.
  const s = sql["20261227000000_scorekeeper_invitations.sql"]
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n");
  assert.doesNotMatch(s, /'(organization owner|tournament owner|tournament manager)'/);
  assert.match(s, /'organization_owner', 'tournament_owner', 'tournament_manager'/);
});

test("scorekeeper read policies are additive and scoped to scoring access", () => {
  const s = sql["20261227000000_scorekeeper_invitations.sql"];
  for (const p of [
    "tournaments_select_scorekeepers",
    "matches_select_scorekeepers",
    "match_events_select_scorekeepers",
    "match_lineups_select_scorekeepers",
    "entries_select_scorekeepers",
  ]) {
    assert.match(s, new RegExp(`create policy ${p} on public\\.\\w+\\s+for select to authenticated`, "i"));
  }
  // No policy grants scorekeepers any write access to these tables.
  for (const p of [
    "tournaments_select_scorekeepers",
    "matches_select_scorekeepers",
    "match_events_select_scorekeepers",
  ]) {
    const start = s.indexOf(`create policy ${p}`);
    const block = s.slice(start, s.indexOf(";", start) + 1);
    assert.match(block, /for select/i);
    assert.doesNotMatch(block, /for (all|insert|update|delete)/i);
  }
});

// ---------------------------------------------------------------------------
// Brevo email delivery (migration 20261228000000)

test("invitation delivery state is persisted only through an organizer-only RPC", () => {
  const s = sql["20261228000000_brevo_email_delivery.sql"];
  assert.ok(s, "migration 20261228000000_brevo_email_delivery.sql must exist");
  assert.match(s, /alter table public\.scorekeeper_invitations\s+add column if not exists email_sent_at timestamptz/i);
  assert.match(s, /create or replace function public\.mark_scorekeeper_invitation_emailed\(p_invitation uuid\)/i);
  // Boss check + audit + pinned search_path + no anon access.
  assert.match(s, /kh_is_tournament_boss/);
  assert.match(s, /'scorekeeper_invitation\.emailed'/);
  assert.match(s, /revoke all on function public\.mark_scorekeeper_invitation_emailed\(uuid\) from public, anon/i);
  assert.match(s, /grant execute on function public\.mark_scorekeeper_invitation_emailed\(uuid\) to authenticated/i);
  for (const m of s.matchAll(/create (?:or replace )?function([\s\S]*?)\$\$;/gi)) {
    if (/security\s+definer/i.test(m[0])) assert.match(m[0], /search_path/i);
  }
  // The Brevo API key must never appear in any SQL or web source as a value.
  for (const [f, text] of Object.entries(sql)) {
    assert.doesNotMatch(text, /BREVO_API_KEY\s*=\s*["'][^"']+["']/i, `hardcoded Brevo key in ${f}`);
  }
});

test("the web app holds the Brevo key only in server-side code", () => {
  const srcRoot = new URL("../src/", import.meta.url).pathname;
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]
    );
  for (const file of walk(srcRoot)) {
    const text = readFileSync(file, "utf8");
    if (/BREVO_API_KEY/.test(text)) {
      // Only the Brevo client and server actions may read the key.
      assert.ok(
        /lib\/brevo\.ts$|scorekeepers\/actions\.ts$/.test(file),
        `BREVO_API_KEY referenced in ${file}`
      );
    }
    if (/api\.brevo\.com/.test(text)) {
      assert.ok(/lib\/brevo\.ts$/.test(file), `Brevo endpoint outside the client: ${file}`);
    }
  }
});
