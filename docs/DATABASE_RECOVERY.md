# Database recovery and baseline runbook

## First: preserve evidence

Before repairing a failed migration:

1. Keep the GitHub failure artifact and the complete CLI log.
2. Record the Git commit, environment, migration filenames, and actual remote ledger versions.
3. Do not delete rows, drop objects, disable RLS, or run remote `db reset` to make the error go away.
4. Take a recovery backup. PRODUCTION runs create a schema-only backup artifact; user-data backups must also be enabled or taken separately under the production data policy.

## Legacy TEST baseline (one-time)

The repository history is incomplete: early tables were applied outside Git. This is a brownfield baseline problem, not an ordinary pending migration.

A safe baseline review must:

- capture the actual TEST schema without reading or copying user rows;
- compare it with the application's required tables, functions, triggers, policies, and data expectations;
- decide which old migration files are historical evidence and which active files still need to run;
- produce a replayable, reviewed migration set and update `supabase/migration-manifest.json`;
- validate a fresh local replay where possible before the next remote apply.

Do not simply mark every old version as applied. `supabase migration repair --status applied` changes bookkeeping only; it does not prove that SQL ran. Do not use `--include-all` on a nonempty legacy database. If the ledger contains versions unknown to Git, stop and reconcile them deliberately.

The baseline capture can be made with the pinned CLI on a trusted machine:

```bash
npx supabase@3.8.0 db dump \
  --remote="$TEST_SUPABASE_PROJECT_REF" \
  --schema public \
  --file /secure/review/khelayon-test-schema.sql
```

This is a schema-only read, not an apply. Review the resulting file and follow the baseline decision above before committing or loading anything. Never paste the dump, connection string, or token into chat.

## Failed migration

1. Read the failed filename and SQLSTATE/message in the workflow log.
2. Check `artifacts/<environment>-apply-result.json` and the remote ledger captured by the run.
3. Determine whether the failed statement was transactional and whether earlier migrations committed. The CLI log and ledger are evidence; do not guess.
4. Fix the cause with a new reviewed migration or a reviewed correction to an unapplied file. If a file was already applied, do not edit it in place.
5. Re-run the normal TEST workflow. It will show the remaining safe pending set or stop on drift. Do not use automatic history repair.
6. Only after TEST passes should PRODUCTION be considered.

If verification fails after a successful push, the run is a failure even though some DDL may have committed. Inspect the verification artifact and use a roll-forward fix; do not claim success.

## Drift and unknown remote versions

- **Remote version missing locally:** restore the correct file from Git history or deliberately reconcile it. Never silently skip it.
- **Local version older than the remote head:** stop. Do not use `--include-all` unless a reviewed analysis proves the files are independent and safe.
- **Applied filename changed:** restore the original name or add an explicit reviewed migration-history decision. The pipeline blocks this by default.
- **Dashboard/SQL Editor changed the schema:** capture and review the difference, then version it. From now on, make remote schema changes only through the migration pipeline.

## Backup and rollback strategy

- Keep Supabase automatic backups enabled where the plan supports them, or schedule an appropriately protected data dump on a trusted machine.
- Keep schema-only baselines separate from data backups. Never copy TEST users, registrations, payments, or tournament rows to PRODUCTION.
- The normal project practice is an additive roll-forward fix, not a destructive production rollback. Any destructive or irreversible operation requires a separate explicit approval, a current backup, and a tested recovery plan.
- The PRODUCTION workflow's schema backup is useful for schema recovery but is **not** a substitute for a user-data backup.

## Emergency stop

If a migration appears to corrupt data or authorization:

1. Stop further migration runs and application deploys.
2. Preserve logs and take a current backup.
3. Restrict access through the existing authorized administrator process; do not disable RLS.
4. Restore from the appropriate backup only under an explicit incident approval, or apply a reviewed roll-forward fix after TEST verification.
