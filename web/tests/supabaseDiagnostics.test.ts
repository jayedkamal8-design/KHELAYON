import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { logSupabaseError, supabaseLoadError } from "../src/lib/logSupabaseError.ts";

/**
 * Production incident regression tests (error digest 328613613):
 *
 * 1. Supabase failures must surface their real code/message in server logs
 *    (never behind a bare "Could not load …"), with truncation and no raw
 *    data paths.
 * 2. Public read surfaces must use the cookie-free client — constructing the
 *    cookie-based Supabase client during prerendering loads the Auth session,
 *    whose Date.now() calls break Next.js 16 prerendering.
 * 3. Auth-dependent segments must render blocking (instant = false).
 */

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

test("supabaseLoadError keeps the user message but appends the real error code", () => {
  const err = supabaseLoadError(
    "explore.tournaments",
    { code: "PGRST204", message: "Could not find the 'banner_url' column" },
    "Could not load public tournaments"
  );
  assert.equal(err.message, "Could not load public tournaments (PGRST204)");
  const unknown = supabaseLoadError("x", { message: "boom" }, "Could not load");
  assert.equal(unknown.message, "Could not load (unknown error)");
});

test("logSupabaseError logs schema metadata only, clipped, as JSON", () => {
  const lines: string[] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => void lines.push(args.map(String).join(" "));
  try {
    logSupabaseError("dashboard.matches", {
      code: "PGRST204",
      message: "x".repeat(500),
      details: "details",
      hint: "hint",
    });
  } finally {
    console.error = original;
  }
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^\[supabase\] dashboard\.matches failed: \{.*\}$/);
  const payload = JSON.parse(lines[0].slice(lines[0].indexOf("{"))) as Record<string, string>;
  assert.equal(payload.code, "PGRST204");
  assert.equal(payload.details, "details");
  assert.equal(payload.hint, "hint");
  assert.ok(payload.message.length <= 241, "long messages must be clipped");
});

test("public read surfaces never construct the cookie-based Supabase client", () => {
  const publicModules = [
    "src/app/explore/page.tsx",
    "src/app/pricing/page.tsx",
    "src/app/org/[id]/page.tsx",
    "src/app/t/[slug]/live/[matchId]/page.tsx",
    "src/app/t/[slug]/registered/[reference]/page.tsx",
    "src/app/api/live/[slug]/[matchId]/route.ts",
    "src/lib/publicTournament.ts",
    "src/lib/supabase/public.ts",
  ];
  for (const mod of publicModules) {
    const text = read(mod);
    assert.doesNotMatch(
      text,
      /from ["']@\/lib\/supabase\/server["']/,
      `${mod} must use the cookie-free public client (prerender safety)`
    );
    if (mod !== "src/lib/supabase/public.ts") {
      assert.match(text, /@\/lib\/supabase\/public/, `${mod} should read via createPublicClient`);
    }
  }
  // The cookie-free client must never persist or refresh sessions.
  const publicClient = read("src/lib/supabase/public.ts");
  assert.match(publicClient, /persistSession:\s*false/);
  assert.match(publicClient, /autoRefreshToken:\s*false/);
});

test("auth-dependent segments render blocking instead of prerendering", () => {
  for (const mod of [
    "src/app/dashboard/layout.tsx",
    "src/app/admin/layout.tsx",
    "src/app/admin-setup/page.tsx",
    "src/app/t/[slug]/register/page.tsx",
  ]) {
    assert.match(read(mod), /export const instant = false;/, `${mod} must export instant = false`);
  }
});

test("the named failing surfaces log the real Supabase error", () => {
  for (const [mod, needle] of [
    ["src/app/explore/page.tsx", "explore.tournaments"],
    ["src/lib/tournaments.ts", "tournaments.myTournaments"],
    ["src/lib/dashboardMatches.ts", "dashboard.matches"],
  ] as const) {
    const text = read(mod);
    assert.match(text, /supabaseLoadError\(/, `${mod} must use supabaseLoadError`);
    assert.ok(text.includes(needle), `${mod} must tag its diagnostics scope`);
  }
});

test("no Supabase read path hides the real error behind a bare throw", () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]
    );
  const offenders: string[] = [];
  for (const file of walk(new URL("../src/", import.meta.url).pathname)) {
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(/throw new Error\("(Could not load [^"]*)"\)/g)) {
      offenders.push(`${file}: ${m[1]}`);
    }
  }
  assert.deepEqual(offenders, [], "use supabaseLoadError so logs keep the real code");
});

test("authed layouts switch to request-time rendering before any auth read", () => {
  for (const [mod, firstRead] of [
    ["src/app/dashboard/layout.tsx", "createClient("],
    ["src/app/admin/layout.tsx", "requireAdmin("],
  ] as const) {
    const text = read(mod);
    assert.match(text, /import \{ io \} from "next\/cache";/, `${mod} must import io from next/cache`);
    const ioAt = text.indexOf("await io(");
    const readAt = text.indexOf(firstRead);
    assert.ok(ioAt >= 0, `${mod} must call await io()`);
    assert.ok(readAt > ioAt, `${mod} must await io() before ${firstRead}`);
  }
});

test("policy helpers are recursion-proof (plpgsql + security definer)", () => {
  const sql = readFileSync(
    new URL("../../supabase/migrations/20261229000000_fix_rls_recursion.sql", import.meta.url),
    "utf8"
  );
  const funcs = [...sql.matchAll(/create or replace function public\.(\w+)\([\s\S]*?language (\w+)([\s\S]*?)as \$\$/g)];
  assert.ok(funcs.length >= 6, "expected the six policy helpers to be redefined");
  for (const [, name, lang, mods] of funcs) {
    assert.equal(lang, "plpgsql", `${name} must be plpgsql (never inlined into a policy)`);
    assert.match(mods, /security definer/, `${name} must be security definer`);
  }
  assert.ok(sql.includes("kh_is_match_scorekeeper"), "scorekeeper policy reads must go through a definer helper");
  const policyBody = sql.split("create policy tournaments_select_scorekeepers")[1]?.split(";")[0] ?? "";
  assert.ok(
    policyBody.length > 0 && !policyBody.includes("match_scorekeepers"),
    "tournaments_select_scorekeepers must not run an invoker-level subquery over matches"
  );
});

test("the Full-Time save path is reachable (role values must match the database)", () => {
  // Regression: role lookups used SPACED names ("tournament owner") while the
  // database stores underscores ("tournament_owner"), so canManage was always
  // false and the Finish controls never rendered.
  for (const file of [
    "src/app/dashboard/tournaments/[id]/matches/[matchId]/live/page.tsx",
  ]) {
    const text = read(file);
    assert.ok(text.includes('"organization_owner"'), `${file} must use underscore role names`);
    assert.ok(!text.includes('"organization owner"'), `${file} must not use spaced role names`);
  }
  const live = read("src/app/dashboard/tournaments/[id]/matches/[matchId]/live/LiveConsole.tsx");
  assert.ok(
    live.includes("{live && hasControl && state.started && ("),
    "any scorer in control must reach the Finish section (save for review)"
  );
  const actions = read("src/app/dashboard/tournaments/[id]/matches/[matchId]/live/actions.ts");
  assert.ok(
    actions.includes("getScoringContext"),
    "finishLiveMatch must use the scorekeeper-aware access model"
  );
});
