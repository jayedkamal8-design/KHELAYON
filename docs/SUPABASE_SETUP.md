# Supabase automation setup (start here)

## What is already inspected

- The canonical migration directory is `supabase/migrations/`.
- There was **no** `supabase/config.toml`, no GitHub Actions workflow, and no Supabase CLI connection in the repository.
- The repository does not contain every early schema change. `docs/PRODUCTION.md` explains that several milestone 2–5 tables were previously applied outside Git. The live TEST schema is therefore important baseline evidence.
- This Arena session could not read GitHub Actions secret metadata (GitHub returned `403 Resource not accessible by integration`) and had no Supabase credentials. No TEST or PRODUCTION database was contacted.

The new files provide the automation, but **real database verification is still pending your one-time connection setup and the baseline review below**. Creating YAML alone is not being called a successful migration.

## 1. Create two separate Supabase access tokens

Do this in Supabase, not in chat. Never paste a token, database password, service-role key, or connection string into Arena.

1. In Supabase, open **Access Tokens** (under your account/dashboard settings).
2. Create a **TEST** token. Allow only the permissions needed by the CLI:
   - `database_read` for status and verification queries;
   - `database_write` for applying TEST migrations;
   - `projects_read` if the CLI asks for project lookup.
   Do not grant production access to this token.
3. Create a separate **PRODUCTION** token with the equivalent minimum permissions. Keep it separate from TEST.
4. In each Supabase project, open **Settings → General** and note the 20-character **Project Reference**. A project reference is not a password, but keep it environment-specific too.

If your Supabase plan does not offer scoped access tokens, use the narrowest dedicated database credential supported by the CLI and document that choice here. Do not put a service-role key in `web/` or a `NEXT_PUBLIC_*` variable.

## 2. Create GitHub environments

In GitHub, open this repository → **Settings → Environments**.

1. Create an environment named exactly `test`. Do not require a reviewer for normal TEST runs.
2. Create an environment named exactly `production`. Under **Required reviewers**, add the person who must approve production changes. This is the explicit production approval gate.
3. In each environment, open **Variables** and add:

   | Environment | Variable name | Value |
   |---|---|---|
   | `test` | `TEST_SUPABASE_PROJECT_REF` | TEST 20-character project reference |
   | `production` | `PRODUCTION_SUPABASE_PROJECT_REF` | PRODUCTION 20-character project reference |

4. In each environment, open **Secrets** and add:

   | Environment | Secret name | Value |
   |---|---|---|
   | `test` | `TEST_SUPABASE_ACCESS_TOKEN` | TEST access token |
   | `production` | `PRODUCTION_SUPABASE_ACCESS_TOKEN` | PRODUCTION access token |

The workflow uses these exact names. It does not fall back to another environment's credentials. Repository-wide variables/secrets also work only if you deliberately keep the TEST and PRODUCTION names separate; environment-level entries are preferred.

5. Confirm **Actions** is enabled for the repository. No credential needs to be sent to Arena.

## 3. Review the one-time legacy baseline before the first apply

This is separate from entering credentials. The current migration folder is not a complete, replayable history, so automatically running every old file can fail or duplicate existing objects.

- The pipeline deliberately reports `legacy_baseline_required` when TEST has public objects but no trustworthy migration ledger.
- **Do not** use `db push --include-all` on that existing TEST database and do not use remote `db reset`.
- Capture a schema-only review copy on a trusted machine with Docker and the TEST credential, using the pinned CLI. For example, with the credential already in your local environment (never in chat):

  ```bash
  npx supabase@3.8.0 db dump \
    --remote="$TEST_SUPABASE_PROJECT_REF" \
    --schema public \
    --file /secure/review/khelayon-test-schema.sql
  ```

  This reads the schema and writes a local file; it does not apply a migration. Review the file for unexpected objects and sensitive definitions. A baseline also needs a deliberate decision about the old migration files; see `docs/DATABASE_RECOVERY.md` before changing the active migration set.
- Ask Arena to prepare the reviewed baseline patch after you provide the TEST connection through GitHub. Do not paste the schema dump or credentials into chat.

Until that baseline is committed and the first TEST run succeeds, the system is intentionally **not complete**.

## 4. Run TEST

1. Commit a migration to the feature branch and update its manifest with:

   ```bash
   python3 scripts/database/migration.py manifest --write
   ```

2. Open or update the pull request. The **Database TEST** workflow runs application checks first, then connects to TEST, plans, applies, and verifies.
3. Open the workflow run and inspect the **Connect and plan**, **Apply**, and **Verify** steps. A successful run uploads the `database-test-proof` artifact.
4. If it fails, read the failure artifact and the actual CLI error. Do not rerun with `--include-all` to make the error disappear.

For a one-off TEST run without a PR, use **Actions → Database TEST → Run workflow**. TEST changes are allowed after the checks; PRODUCTION is never selected by this workflow.

## 5. Promote to PRODUCTION only after TEST succeeds

1. Confirm Supabase production backups/recovery are enabled and take the required recovery backup. The production workflow also creates a schema-only backup artifact; it does not back up or copy user rows.
2. In GitHub, open **Actions → Database PRODUCTION (manual approval) → Run workflow**.
3. Enter the numeric run ID of the successful **Database TEST** run and type `APPLY_PRODUCTION` exactly.
4. Review the exact migration list in the run. GitHub will ask for the required production reviewer approval.
5. The workflow checks out the exact TEST-tested commit, compares PRODUCTION's pending files with that proof, takes a schema backup, applies only the matching plan, and verifies the result.

There is no production trigger on pull requests or merges. If the production pending list differs, the run stops instead of applying a different set of migrations.
