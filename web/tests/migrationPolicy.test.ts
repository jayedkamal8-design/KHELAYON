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
const all = Object.values(sql).join("\n-- ----\n");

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
