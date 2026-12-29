#!/usr/bin/env python3
"""Safe Supabase migration planning, application, and verification.

This module deliberately uses the Supabase CLI's hosted project-ref API.  It never
reads or prints a database password, and it never calls remote db reset or migration
repair.  The workflow supplies environment-specific credentials; this file only knows
their names.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
MIGRATIONS = ROOT / "supabase" / "migrations"
MANIFEST = ROOT / "supabase" / "migration-manifest.json"
ARTIFACTS = ROOT / "artifacts"
ENVIRONMENTS = ("test", "production")
MIGRATION_NAME = re.compile(r"^(\d{14})_(.+)\.sql$")
SHA256 = re.compile(r"^[0-9a-f]{64}$")
SOURCE_SHA = re.compile(r"^[0-9a-f]{40}$")


class MigrationError(Exception):
    """An expected, actionable migration failure."""


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def read_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise MigrationError(f"Required file is missing: {path.relative_to(ROOT)}") from exc
    except json.JSONDecodeError as exc:
        raise MigrationError(f"Invalid JSON in {path.relative_to(ROOT)}: {exc}") from exc


def write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def artifact_path(environment: str, kind: str) -> Path:
    if environment not in ENVIRONMENTS:
        raise MigrationError(f"Unknown environment: {environment}")
    return ARTIFACTS / f"{environment}-{kind}.json"


def migration_files() -> list[dict[str, str]]:
    """Return the canonical, ordered migration inventory."""
    if not MIGRATIONS.is_dir():
        raise MigrationError(f"Canonical migration directory is missing: {MIGRATIONS}")
    result: list[dict[str, str]] = []
    seen: set[str] = set()
    for path in sorted(MIGRATIONS.iterdir(), key=lambda p: p.name):
        if not path.is_file():
            continue
        if path.suffix != ".sql":
            raise MigrationError(
                f"Unexpected file in supabase/migrations: {path.name}. "
                "Keep only <14-digit>_<name>.sql files there."
            )
        match = MIGRATION_NAME.fullmatch(path.name)
        if not match:
            raise MigrationError(
                f"Invalid migration filename: {path.name}. "
                "Use a 14-digit UTC version followed by an underscore and a name."
            )
        version, name = match.groups()
        if version in seen:
            raise MigrationError(f"Duplicate migration version: {version}")
        seen.add(version)
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        result.append(
            {
                "version": version,
                "name": name,
                "file": path.name,
                "sha256": digest,
            }
        )
    result.sort(key=lambda item: item["version"])
    if not result:
        raise MigrationError("No SQL migrations were found in supabase/migrations")
    return result


def manifest_value(files: list[dict[str, str]]) -> dict[str, Any]:
    return {"version": 1, "migrations": files}


def check_manifest(files: list[dict[str, str]]) -> None:
    if not MANIFEST.exists():
        raise MigrationError(
            "supabase/migration-manifest.json is missing. Run "
            "`python3 scripts/database/migration.py manifest --write` after reviewing the migrations."
        )
    actual = read_json(MANIFEST)
    expected = manifest_value(files)
    if actual != expected:
        actual_files = actual.get("migrations", []) if isinstance(actual, dict) else []
        actual_by_file = {
            item.get("file"): item for item in actual_files if isinstance(item, dict)
        }
        changed = [
            item["file"]
            for item in files
            if actual_by_file.get(item["file"]) != item
        ]
        removed = sorted(set(actual_by_file) - {item["file"] for item in files})
        detail = ""
        if changed:
            detail += " Changed/new: " + ", ".join(changed)
        if removed:
            detail += " Removed: " + ", ".join(removed)
        raise MigrationError(
            "The migration manifest does not match the SQL files."
            + detail
            + " Review the change, then run `python3 scripts/database/migration.py manifest --write`."
        )


def strip_sql_comments(sql: str) -> str:
    sql = re.sub(r"/\*.*?\*/", "", sql, flags=re.DOTALL)
    return re.sub(r"--[^\n]*", "", sql)


def dangerous_statements(sql: str) -> list[str]:
    """Find operations that must never be introduced without a separate approval."""
    cleaned = strip_sql_comments(sql)
    patterns = {
        "DROP TABLE": r"\bdrop\s+table\b",
        "DROP COLUMN": r"\bdrop\s+column\b",
        "TRUNCATE": r"\btruncate\b",
        "DISABLE ROW LEVEL SECURITY": r"\bdisable\s+row\s+level\s+security\b",
    }
    return [name for name, pattern in patterns.items() if re.search(pattern, cleaned, re.I)]


def validate_sql(files: list[dict[str, str]]) -> None:
    """Parse top-level SQL and every dollar-quoted PL/pgSQL body."""
    try:
        from pglast import parse_plpgsql, parse_sql
    except ImportError as exc:
        raise MigrationError(
            "pglast is required for SQL validation. Install scripts/database/requirements.txt."
        ) from exc
    for item in files:
        path = MIGRATIONS / item["file"]
        sql = path.read_text(encoding="utf-8")
        try:
            parse_sql(sql)
        except Exception as exc:
            raise MigrationError(f"SQL parse failed in {item['file']}: {exc}") from exc
        # pglast's PL/pgSQL parser expects a complete CREATE FUNCTION statement,
        # not just the text between dollar quotes. SQL-language functions are
        # already covered by parse_sql above and must not be sent to this parser.
        function_statements = re.findall(
            r"\bcreate\s+(?:or\s+replace\s+)?function\s+.*?\$\$;",
            sql,
            flags=re.I | re.DOTALL,
        )
        for index, statement in enumerate(function_statements, 1):
            if not re.search(r"\blanguage\s+plpgsql\b", statement, flags=re.I):
                continue
            try:
                parse_plpgsql(statement)
            except Exception as exc:
                raise MigrationError(
                    f"PL/pgSQL parse failed in {item['file']} function {index}: {exc}"
                ) from exc
        dangerous = dangerous_statements(sql)
        if dangerous:
            raise MigrationError(
                f"{item['file']} contains {', '.join(dangerous)}. "
                "Destructive operations require a separate explicit approval and recovery plan; "
                "they are not allowed in the automatic pipeline."
            )
    # The live verification scripts are part of the safety boundary too.
    for relative in (
        "supabase/tests/database_pipeline_verify.sql",
        "supabase/tests/database_pipeline_smoke.sql",
    ):
        path = ROOT / relative
        try:
            parse_sql(path.read_text(encoding="utf-8"))
        except Exception as exc:
            raise MigrationError(f"SQL parse failed in {relative}: {exc}") from exc


def credentials(environment: str) -> tuple[str, str]:
    if environment not in ENVIRONMENTS:
        raise MigrationError(f"Unknown environment: {environment}")
    prefix = environment.upper()
    ref_name = f"{prefix}_SUPABASE_PROJECT_REF"
    token_name = f"{prefix}_SUPABASE_ACCESS_TOKEN"
    ref = os.environ.get(ref_name, "").strip()
    token = os.environ.get(token_name, "").strip()
    missing = [name for name, value in ((ref_name, ref), (token_name, token)) if not value]
    if missing:
        raise MigrationError(
            "Missing Supabase connection setting(s): "
            + ", ".join(missing)
            + ". Configure them in the GitHub "
            + environment
            + " environment (see docs/SUPABASE_SETUP.md). No database command was run."
        )
    if not re.fullmatch(r"[a-z0-9]{20}", ref):
        raise MigrationError(
            f"{ref_name} must be the 20-character hosted Supabase project reference, not a URL or password."
        )
    return ref, token


def safe_output(text: str, token: str) -> str:
    # A CLI error should never become a credential leak in a log or artifact.
    return text.replace(token, "[redacted]") if token else text


def execute(command: list[str], environment: str, token: str) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    env["SUPABASE_ACCESS_TOKEN"] = token
    env["SUPABASE_NO_TELEMETRY"] = "1"
    try:
        return subprocess.run(
            command,
            cwd=ROOT,
            env=env,
            text=True,
            capture_output=True,
            check=False,
        )
    except FileNotFoundError as exc:
        raise MigrationError(
            "The Supabase CLI is not installed. The workflow installs supabase/setup-cli; "
            "for a local run install supabase@3.8.0 first."
        ) from exc


def parse_rows(text: str) -> list[dict[str, Any]]:
    """Accept the JSON shapes emitted by supported Supabase CLI releases."""
    stripped = text.strip()
    if not stripped:
        return []
    try:
        payload = json.loads(stripped)
    except json.JSONDecodeError as exc:
        raise MigrationError(f"Supabase returned non-JSON query output: {stripped[:500]}") from exc
    columns: list[str] = []
    if isinstance(payload, dict):
        columns = [str(c) for c in payload.get("columns", [])]
        for key in ("rows", "data", "result"):
            if key in payload:
                payload = payload[key]
                break
    if not isinstance(payload, list):
        raise MigrationError("Supabase query output did not contain a row array")
    rows: list[dict[str, Any]] = []
    for index, row in enumerate(payload):
        if isinstance(row, dict):
            rows.append({str(k).lower(): v for k, v in row.items()})
        elif isinstance(row, list) and columns and len(row) == len(columns):
            rows.append({str(k).lower(): v for k, v in zip(columns, row)})
        else:
            raise MigrationError(f"Unexpected query row at index {index}")
    return rows


def query(environment: str, sql: str) -> list[dict[str, Any]]:
    ref, token = credentials(environment)
    command = [
        "supabase",
        "db",
        "query",
        f"--remote={ref}",
        "--read-only",
        "--agent=no",
        "--output=json",
        sql,
    ]
    result = execute(command, environment, token)
    if result.returncode != 0:
        detail = safe_output((result.stderr or result.stdout).strip(), token)
        raise MigrationError(f"{environment} read-only query failed: {detail}")
    try:
        return parse_rows(result.stdout)
    except MigrationError as exc:
        raise MigrationError(f"{environment} query could not be decoded: {exc}") from exc


def as_bool(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    return str(value).lower() in ("t", "true", "1", "yes")


def as_int(value: Any) -> int:
    try:
        return int(value)
    except (TypeError, ValueError) as exc:
        raise MigrationError(f"Expected a numeric database value, got {value!r}") from exc


def remote_state(environment: str) -> dict[str, Any]:
    probe_sql = """
select to_regclass('supabase_migrations.schema_migrations') is not null as ledger_exists,
       (select count(*) from pg_catalog.pg_tables where schemaname = 'public') as public_tables,
       (select count(*)
          from pg_catalog.pg_proc p
          join pg_catalog.pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public') as public_functions
"""
    probe = query(environment, probe_sql)
    if len(probe) != 1:
        raise MigrationError(f"{environment} connection probe returned an unexpected row count")
    row = probe[0]
    ledger_exists = as_bool(row.get("ledger_exists"))
    history: list[dict[str, str]] = []
    if ledger_exists:
        history_rows = query(
            environment,
            "select version, coalesce(name, '') as name "
            "from supabase_migrations.schema_migrations order by version",
        )
        for item in history_rows:
            version = str(item.get("version", ""))
            if not version:
                raise MigrationError(f"{environment} has a migration history row without a version")
            history.append({"version": version, "name": str(item.get("name", ""))})
        history.sort(key=lambda item: item["version"])
    return {
        "ledger_exists": ledger_exists,
        "public_tables": as_int(row.get("public_tables")),
        "public_functions": as_int(row.get("public_functions")),
        "history": history,
    }


def build_plan(
    local: list[dict[str, str]], state: dict[str, Any], environment: str
) -> dict[str, Any]:
    """Reconcile Git files with the remote ledger without changing anything."""
    history = state["history"]
    remote_versions = [item["version"] for item in history]
    local_by_version = {item["version"]: item for item in local}
    issues: list[str] = []
    if len(set(remote_versions)) != len(remote_versions):
        issues.append("remote history contains duplicate versions")
    remote_only = [v for v in remote_versions if v not in local_by_version]
    if remote_only:
        issues.append("remote-only migration versions: " + ", ".join(remote_only))
    name_mismatches: list[str] = []
    for item in history:
        local_item = local_by_version.get(item["version"])
        if local_item and item["name"] and item["name"] != local_item["name"]:
            name_mismatches.append(item["version"])
    if name_mismatches:
        issues.append("migration names changed after apply: " + ", ".join(name_mismatches))

    pending: list[dict[str, str]] = []
    include_all = False
    fresh_empty = False
    if not issues:
        if not history:
            # A genuinely empty public schema is the only case where including all
            # local files is safe.  An existing manually-created schema is stopped below.
            if state["public_tables"] or state["public_functions"]:
                issues.append(
                    "legacy_baseline_required: the remote has public objects but no usable "
                    "migration ledger. Do not replay old SQL; capture and review a baseline first."
                )
            else:
                pending = list(local)
                include_all = True
                fresh_empty = True
        else:
            # The remote ledger must be an exact prefix of the Git inventory.  This
            # rejects both unknown remote versions and out-of-order local files.
            for index, remote in enumerate(history):
                if index >= len(local) or local[index]["version"] != remote["version"]:
                    issues.append(
                        "out-of-order migration history at "
                        f"{remote['version']}; refusing to use --include-all"
                    )
                    break
            else:
                pending = local[len(history) :]

    if environment == "production" and fresh_empty:
        issues.append("production requires an reviewed baseline; fresh-database replay is forbidden")
    status = "blocked" if issues else ("ready" if pending else "up_to_date")
    return {
        "schema": 1,
        "environment": environment,
        "source_sha": os.environ.get("SOURCE_SHA", ""),
        "status": status,
        "issues": issues,
        "local": local,
        "remote": state,
        "pending": pending,
        "include_all": include_all,
        "fresh_empty": fresh_empty,
        "created_at": utc_now(),
    }


def make_plan(environment: str) -> dict[str, Any]:
    files = migration_files()
    check_manifest(files)
    return build_plan(files, remote_state(environment), environment)


def save_plan(plan: dict[str, Any]) -> Path:
    path = artifact_path(plan["environment"], "plan")
    write_json(path, plan)
    return path


def print_plan(plan: dict[str, Any]) -> None:
    print(f"Environment: {plan['environment']}")
    print(f"Status: {plan['status']}")
    for issue in plan["issues"]:
        print(f"BLOCKED: {issue}")
    pending = plan["pending"]
    if pending:
        print("Pending migrations (in order):")
        for item in pending:
            print(f"  {item['version']}  {item['file']}")
    else:
        print("No pending migrations.")
    if plan["include_all"]:
        print("Fresh empty TEST database: the CLI may initialize its ledger with --include-all.")


def command_plan(environment: str) -> int:
    plan = make_plan(environment)
    save_plan(plan)
    print_plan(plan)
    return 2 if plan["status"] == "blocked" else 0


def load_plan(environment: str, supplied: str | None) -> dict[str, Any]:
    path = Path(supplied) if supplied else artifact_path(environment, "plan")
    if not path.is_absolute():
        path = ROOT / path
    plan = read_json(path)
    if plan.get("environment") != environment:
        raise MigrationError(f"Plan environment does not match {environment}")
    if plan.get("status") not in ("ready", "up_to_date"):
        raise MigrationError(f"Refusing to apply a blocked or stale plan: {plan.get('status')}")
    source_sha = os.environ.get("SOURCE_SHA", "")
    if source_sha and plan.get("source_sha") != source_sha:
        raise MigrationError("The plan was created for a different source commit")
    if plan.get("include_all") and environment != "test":
        raise MigrationError("Production never uses --include-all")
    return plan


def write_apply_result(environment: str, result: dict[str, Any]) -> None:
    write_json(artifact_path(environment, "apply-result"), result)


def command_apply(environment: str, supplied_plan: str | None) -> int:
    plan = load_plan(environment, supplied_plan)
    pending = plan["pending"]
    if not pending:
        result = {
            "schema": 1,
            "environment": environment,
            "status": "up_to_date",
            "applied": [],
            "pending": [],
            "remote_versions": [item["version"] for item in plan["remote"]["history"]],
            "created_at": utc_now(),
        }
        write_apply_result(environment, result)
        print("TEST/PRODUCTION ledger is already up to date; no SQL was replayed.")
        return 0

    ref, token = credentials(environment)
    command = [
        "supabase",
        "db",
        "push",
        f"--remote={ref}",
        "--yes",
        "--skip-vault",
    ]
    if plan["include_all"]:
        command.append("--include-all")
    result = execute(command, environment, token)
    log_path = ARTIFACTS / f"{environment}-db-push.log"
    log_path.parent.mkdir(parents=True, exist_ok=True)
    log_path.write_text(
        "$ supabase db push (credentials redacted)\n"
        + (result.stdout or "")
        + (result.stderr or ""),
        encoding="utf-8",
    )
    if result.stdout:
        print(result.stdout, end="")
    if result.stderr:
        print(result.stderr, end="", file=sys.stderr)
    if result.returncode != 0:
        # Capture the actual ledger for diagnosis, but never turn it into a success result.
        remote_after: Any = "unavailable"
        try:
            remote_after = remote_state(environment)["history"]
        except MigrationError as exc:
            remote_after = f"status query also failed: {exc}"
        failure = {
            "schema": 1,
            "environment": environment,
            "status": "failed",
            "exit_code": result.returncode,
            "applied": [],
            "pending": [item["file"] for item in pending],
            "remote_versions_after": remote_after,
            "log": str(log_path.relative_to(ROOT)),
            "created_at": utc_now(),
        }
        write_apply_result(environment, failure)
        print(f"Migration failed with exit code {result.returncode}; see {log_path}.", file=sys.stderr)
        return 1

    try:
        state = remote_state(environment)
    except MigrationError as exc:
        write_apply_result(
            environment,
            {
                "schema": 1,
                "environment": environment,
                "status": "unverified",
                "applied": [],
                "pending": [item["file"] for item in pending],
                "error": str(exc),
                "created_at": utc_now(),
            },
        )
        print(f"The push returned success but its ledger could not be verified: {exc}", file=sys.stderr)
        return 1
    remote_versions = [item["version"] for item in state["history"]]
    expected_versions = [item["version"] for item in plan["local"]]
    if remote_versions != expected_versions:
        write_apply_result(
            environment,
            {
                "schema": 1,
                "environment": environment,
                "status": "unverified",
                "applied": [],
                "pending": [item["file"] for item in pending],
                "expected_versions": expected_versions,
                "remote_versions": remote_versions,
                "created_at": utc_now(),
            },
        )
        print("The remote ledger does not match the Git inventory after db push.", file=sys.stderr)
        return 1
    applied = {
        "schema": 1,
        "environment": environment,
        "status": "applied",
        "applied": [item["file"] for item in pending],
        "pending": [],
        "remote_versions": remote_versions,
        "created_at": utc_now(),
    }
    write_apply_result(environment, applied)
    print("Database confirmed applied migrations: " + ", ".join(applied["applied"]))
    return 0


def run_lint(environment: str) -> tuple[int, str]:
    ref, token = credentials(environment)
    result = execute(
        [
            "supabase",
            "db",
            "lint",
            f"--remote={ref}",
            "--schema",
            "public",
            "--fail-on",
            "error",
        ],
        environment,
        token,
    )
    output = (result.stdout or "") + (result.stderr or "")
    return result.returncode, safe_output(output, token)


def command_verify(environment: str) -> int:
    result_path = artifact_path(environment, "verification")
    apply_path = artifact_path(environment, "apply-result")
    if apply_path.exists():
        apply_result = read_json(apply_path)
        if apply_result.get("status") not in ("applied", "up_to_date"):
            write_json(
                result_path,
                {
                    "schema": 1,
                    "environment": environment,
                    "status": "failed",
                    "error": "Verification is not allowed after an unsuccessful apply",
                    "created_at": utc_now(),
                },
            )
            return 1
    checks: list[dict[str, Any]] = []
    probe = "not-run"
    lint_code = -1
    lint_log = ""
    error = ""
    try:
        verify_sql = (ROOT / "supabase" / "tests" / "database_pipeline_verify.sql").read_text(
            encoding="utf-8"
        )
        rows = query(environment, verify_sql)
        if not rows:
            raise MigrationError("Database verification returned no checks")
        for row in rows:
            passed = as_bool(row.get("passed"))
            checks.append(
                {
                    "check": str(row.get("check_name", row.get("check", "unknown"))),
                    "passed": passed,
                    "details": str(row.get("details", "")),
                }
            )
        probe_rows = query(
            environment, "select public.khelayon_database_pipeline_probe() as probe"
        )
        probe = str(probe_rows[0].get("probe", "")) if probe_rows else ""
        lint_code, lint_log = run_lint(environment)
    except MigrationError as exc:
        error = str(exc)
    ok = (
        not error
        and bool(checks)
        and all(item["passed"] for item in checks)
        and probe == "ok"
        and lint_code == 0
    )
    if lint_log:
        (ARTIFACTS / f"{environment}-db-lint.log").write_text(lint_log, encoding="utf-8")
    result = {
        "schema": 1,
        "environment": environment,
        "status": "success" if ok else "failed",
        "checks": checks,
        "probe": probe,
        "lint_exit_code": lint_code,
        "lint_log": f"{environment}-db-lint.log" if lint_log else "",
        "error": error,
        "created_at": utc_now(),
    }
    write_json(result_path, result)
    for item in checks:
        print(f"{'PASS' if item['passed'] else 'FAIL'} {item['check']} {item['details']}")
    print(f"{'PASS' if probe == 'ok' else 'FAIL'} pipeline probe: {probe}")
    print(f"{'PASS' if lint_code == 0 else 'FAIL'} Supabase db lint (exit {lint_code})")
    if error:
        print(f"ERROR: {error}", file=sys.stderr)
    return 0 if ok else 1


def copy_artifact_file(source: Path, destination_dir: Path) -> None:
    if source.exists():
        shutil.copy2(source, destination_dir / source.name)


def command_finalize(
    environment: str, source_sha: str, run_id: str, checks_run_id: str
) -> int:
    plan = read_json(artifact_path(environment, "plan"))
    apply_result = read_json(artifact_path(environment, "apply-result"))
    verification = read_json(artifact_path(environment, "verification"))
    if apply_result.get("status") not in ("applied", "up_to_date"):
        raise MigrationError("Cannot finalize a proof without a confirmed apply result")
    if verification.get("status") != "success":
        raise MigrationError("Cannot finalize a proof without successful verification")
    source_sha = source_sha or str(plan.get("source_sha", ""))
    if not SOURCE_SHA.fullmatch(source_sha):
        raise MigrationError("A full 40-character source commit SHA is required")
    if environment == "test":
        if not run_id or not checks_run_id:
            raise MigrationError("TEST proof requires GitHub run IDs")
        run_head_sha = os.environ.get("RUN_HEAD_SHA", "")
        if not SOURCE_SHA.fullmatch(run_head_sha):
            raise MigrationError("TEST proof requires the full GitHub run head SHA")
        output_dir = ARTIFACTS / "database-test-proof"
        output_dir.mkdir(parents=True, exist_ok=True)
        for kind in ("plan", "apply-result", "verification"):
            copy_artifact_file(artifact_path(environment, kind), output_dir)
        for suffix in ("db-push.log", "db-lint.log"):
            copy_artifact_file(ARTIFACTS / f"test-{suffix}", output_dir)
        proof = {
            "schema": 1,
            "status": "success",
            "environment": "test",
            "source_sha": source_sha,
            "run_id": str(run_id),
            "run_head_sha": run_head_sha,
            "checks_run_id": str(checks_run_id),
            "local": plan["local"],
            "applied": apply_result["applied"],
            "remote_versions": apply_result["remote_versions"],
            "verification": verification,
            "created_at": utc_now(),
        }
        write_json(output_dir / "proof.json", proof)
        print(f"Created TEST proof with {len(proof['applied'])} applied migration(s).")
        return 0
    output_dir = ARTIFACTS / "database-production-result"
    output_dir.mkdir(parents=True, exist_ok=True)
    for kind in ("plan", "apply-result", "verification"):
        copy_artifact_file(artifact_path(environment, kind), output_dir)
    result = {
        "schema": 1,
        "status": "success",
        "environment": "production",
        "source_sha": source_sha,
        "scheduled": plan.get("scheduled", []),
        "applied": apply_result["applied"],
        "verification": verification,
        "created_at": utc_now(),
    }
    write_json(output_dir / "result.json", result)
    print(f"Production verification passed for {len(result['applied'])} migration(s).")
    return 0


def command_proof(run_id: str, run_json: str, proof_path: str, output_path: str) -> int:
    proof = read_json(Path(proof_path))
    run = read_json(Path(run_json))
    if proof.get("status") != "success" or proof.get("environment") != "test":
        raise MigrationError("The supplied artifact is not a successful TEST proof")
    if str(proof.get("run_id")) != str(run_id) or str(run.get("id")) != str(run_id):
        raise MigrationError("TEST run ID does not match the proof")
    if run.get("conclusion") != "success":
        raise MigrationError(f"TEST run conclusion is {run.get('conclusion')!r}, not success")
    if proof.get("run_head_sha") != run.get("head_sha"):
        raise MigrationError("TEST proof was not produced by the reported GitHub run")
    if not SOURCE_SHA.fullmatch(str(proof.get("source_sha", ""))):
        raise MigrationError("TEST proof has an invalid source commit SHA")
    if not proof.get("applied"):
        raise MigrationError("TEST proof contains no applied migrations to promote")
    output = {
        "source_sha": proof["source_sha"],
        "applied": proof["applied"],
        "run_id": str(run_id),
    }
    write_json(Path(output_path), output)
    print("TEST proof approved for production review:")
    for filename in proof["applied"]:
        print(f"  {filename}")
    return 0


def command_production_plan(proof_path: str) -> int:
    proof = read_json(Path(proof_path))
    if proof.get("status") != "success" or proof.get("environment") != "test":
        raise MigrationError("Production requires a successful TEST proof")
    source_sha = os.environ.get("SOURCE_SHA", "")
    if source_sha != proof.get("source_sha"):
        raise MigrationError("The production checkout is not the exact TEST-tested commit")
    local = migration_files()
    check_manifest(local)
    if proof.get("local") != local:
        raise MigrationError("The migration files or hashes differ from the TEST proof")
    plan = make_plan("production")
    expected = list(proof["applied"])
    actual = [item["file"] for item in plan["pending"]]
    if plan["status"] == "blocked":
        plan["issues"].append("Production history is not safe to promote")
    if actual != expected:
        plan["issues"].append(
            "Production pending files do not exactly match the TEST-proven files. "
            f"TEST: {expected}; PRODUCTION: {actual}. Run the changes through TEST again."
        )
    if plan["include_all"]:
        plan["issues"].append("Production cannot initialize or replay a fresh database")
    plan["scheduled"] = expected
    plan["proof_run_id"] = str(proof.get("run_id", ""))
    if plan["issues"]:
        plan["status"] = "blocked"
    else:
        plan["status"] = "ready" if actual else "up_to_date"
    save_plan(plan)
    print_plan(plan)
    print("Exact production schedule: " + (", ".join(expected) if expected else "none"))
    return 2 if plan["status"] == "blocked" else 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    manifest_parser = sub.add_parser("manifest")
    manifest_parser.add_argument("--write", action="store_true")
    sub.add_parser("check")
    for name in ("plan", "status"):
        p = sub.add_parser(name)
        p.add_argument("--environment", choices=ENVIRONMENTS, required=True)
    for name in ("apply", "verify"):
        p = sub.add_parser(name)
        p.add_argument("--environment", choices=ENVIRONMENTS, required=True)
        if name == "apply":
            p.add_argument("--plan")
    p = sub.add_parser("finalize")
    p.add_argument("--environment", choices=ENVIRONMENTS, required=True)
    p.add_argument("--source-sha", default="")
    p.add_argument("--run-id", default="")
    p.add_argument("--checks-run-id", default="")
    p = sub.add_parser("proof")
    p.add_argument("--run-id", required=True)
    p.add_argument("--run-json", required=True)
    p.add_argument("--proof", required=True)
    p.add_argument("--output", required=True)
    p = sub.add_parser("production-plan")
    p.add_argument("--proof", required=True)
    args = parser.parse_args(argv)
    try:
        if args.command == "manifest":
            if not args.write:
                parser.error("manifest requires --write")
            files = migration_files()
            write_json(MANIFEST, manifest_value(files))
            print(f"Wrote {MANIFEST.relative_to(ROOT)} with {len(files)} migrations")
            return 0
        if args.command == "check":
            files = migration_files()
            check_manifest(files)
            validate_sql(files)
            print(f"PASS: {len(files)} migrations, manifest, SQL and PL/pgSQL syntax")
            return 0
        if args.command in ("plan", "status"):
            return command_plan(args.environment)
        if args.command == "apply":
            return command_apply(args.environment, args.plan)
        if args.command == "verify":
            return command_verify(args.environment)
        if args.command == "finalize":
            return command_finalize(
                args.environment, args.source_sha, args.run_id, args.checks_run_id
            )
        if args.command == "proof":
            return command_proof(args.run_id, args.run_json, args.proof, args.output)
        if args.command == "production-plan":
            return command_production_plan(args.proof)
        parser.error(f"Unknown command: {args.command}")
    except MigrationError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
