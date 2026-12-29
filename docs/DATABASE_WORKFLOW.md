# Automated database workflow for Arena

## Canonical files

- `supabase/migrations/<14-digit>_<name>.sql` — the only active migration location.
- `supabase/migration-manifest.json` — SHA-256 inventory of every active migration.
- `supabase/tests/database_pipeline_verify.sql` — read-only catalog, foreign-key, index, trigger, function, policy, and RLS checks.
- `supabase/tests/database_pipeline_smoke.sql` — read-only integration probe.
- `scripts/database/migration.py` — plan/apply/verify/proof controls.
- `.github/workflows/database-test.yml` — automatic TEST after application checks.
- `.github/workflows/database-production.yml` — manual, protected PRODUCTION promotion only.

Every schema change must be a new SQL file in the canonical directory. Never edit an already-applied migration to make a database error disappear; add a new migration. Never put credentials in SQL, config, frontend variables, logs, pull requests, or chat.

## Repeatable feature process

1. Inspect the actual schema and the current migration ledger first. Do not assume the database is empty or that every old file was applied.
2. Create a new migration with the Supabase CLI (`supabase migration new <name>`) or write a new timestamped file. Keep it additive and backward-compatible.
3. Review it against existing objects and data. Do not drop tables/columns, truncate data, disable RLS, weaken policies, or overwrite user data without a separate explicit approval and recovery plan.
4. Run:

   ```bash
   python3 scripts/database/migration.py manifest --write
   python3 -m venv .db-venv
   .db-venv/bin/pip install -r scripts/database/requirements.txt
   .db-venv/bin/python scripts/database/migration.py check
   .db-venv/bin/python -m unittest discover -s scripts/database -p 'test_*.py' -v
   ```

   The manifest command is required after adding, removing, renaming, or editing a migration. Review the diff before committing it.
5. Commit the migration and manifest to the feature branch, then run the application gates (`tsc`, ESLint, tests, and build). The TEST workflow repeats these checks before any database write.
6. Open the **Database TEST** run. It performs a read-only connection probe, reads `supabase_migrations.schema_migrations`, and compares remote versions with the Git inventory.
7. If the plan is safe, the workflow runs `supabase db push` in order with `--skip-vault`. It does not run remote `db reset` or automatic `migration repair`.
8. After the push, the workflow reads the ledger again and requires every local version to be present. It then runs the read-only catalog/security checks, the harmless probe, and `supabase db lint`.
9. Only a confirmed apply plus successful verification creates the `database-test-proof` artifact. Inspect the actual run and artifact; do not infer success from the YAML or from a green application build.
10. Report the migration status and any error exactly. Request PRODUCTION approval only after TEST is successful.

## Status, history, and reruns

For a local authenticated run, the same controls are available:

```bash
python3 scripts/database/migration.py plan --environment test
python3 scripts/database/migration.py apply --environment test
python3 scripts/database/migration.py verify --environment test
```

The CLI and environment-specific `TEST_SUPABASE_PROJECT_REF` / `TEST_SUPABASE_ACCESS_TOKEN` must already be configured on that machine. Do not paste the token into a terminal transcript or chat.

A rerun with an unchanged ledger has no pending files and does not replay SQL. A failed run writes `status: failed`, the exit code, the pending files, and the CLI log. Earlier statements may have committed; the failure artifact records the actual remote ledger for diagnosis. It never labels the failed migration successful.

## Safety rules enforced by the pipeline

- Invalid filenames, duplicate versions, manifest drift, remote-only versions, changed applied names, and out-of-order history stop the run.
- An existing public schema with no usable ledger stops with `legacy_baseline_required`; it is never blindly replayed.
- `--include-all` is allowed only for a probe-proven empty TEST database. PRODUCTION never uses it.
- Destructive DDL patterns (`DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, and disabling RLS) are rejected by the static policy. Any legitimate exception needs a separately reviewed approval process, not a silent bypass.
- All verification queries use `--read-only`. `db lint` is a read/rollback check.
- TEST runs are serialized with a workflow concurrency group. PRODUCTION has a separate concurrency group and a protected environment.

## PRODUCTION promotion

Use **Actions → Database PRODUCTION (manual approval)**. Supply a successful numeric TEST run ID and type `APPLY_PRODUCTION`. The protected `production` GitHub environment must also approve the run.

The workflow:

1. Validates that the artifact belongs to a successful TEST run and lists its exact applied files.
2. Checks out that exact source commit and verifies the manifest/hash inventory.
3. Reads PRODUCTION's ledger and requires its pending list to equal the TEST-proven list exactly.
4. Takes a schema-only recovery backup.
5. Applies only that plan and repeats all verification.

A merge to `main` never invokes the PRODUCTION workflow. A mismatch, missing proof, failed backup, failed apply, or failed verification stops the run.

## Current limitation

The legacy TEST baseline must be reviewed before the first automatic apply. See `docs/SUPABASE_SETUP.md` and `docs/DATABASE_RECOVERY.md`. No real TEST connection or migration has been claimed by this repository change alone.
