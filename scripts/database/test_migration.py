from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import migration  # noqa: E402


def item(version: str, name: str | None = None) -> dict[str, str]:
    name = name or f"migration_{version}"
    return {
        "version": version,
        "name": name,
        "file": f"{version}_{name}.sql",
        "sha256": "a" * 64,
    }


def state(versions: list[tuple[str, str]], tables: int = 1, functions: int = 1):
    return {
        "ledger_exists": bool(versions),
        "public_tables": tables,
        "public_functions": functions,
        "history": [{"version": v, "name": n} for v, n in versions],
    }


class PlanningTests(unittest.TestCase):
    def test_remote_prefix_produces_only_new_pending_files(self):
        local = [item("20260101000000"), item("20260102000000"), item("20260103000000")]
        plan = migration.build_plan(
            local,
            state([("20260101000000", local[0]["name"]), ("20260102000000", local[1]["name"])]),
            "test",
        )
        self.assertEqual(plan["status"], "ready")
        self.assertEqual([p["version"] for p in plan["pending"]], ["20260103000000"])
        self.assertFalse(plan["include_all"])

    def test_rerun_with_same_ledger_has_no_pending_files(self):
        local = [item("20260101000000")]
        plan = migration.build_plan(
            local, state([("20260101000000", local[0]["name"])]), "test"
        )
        self.assertEqual(plan["status"], "up_to_date")
        self.assertEqual(plan["pending"], [])

    def test_out_of_order_history_is_blocked_not_include_all(self):
        local = [item("20260101000000"), item("20260102000000"), item("20260103000000")]
        plan = migration.build_plan(
            local,
            state([("20260101000000", local[0]["name"]), ("20260103000000", local[2]["name"])]),
            "test",
        )
        self.assertEqual(plan["status"], "blocked")
        self.assertFalse(plan["include_all"])
        self.assertTrue(any("out-of-order" in issue for issue in plan["issues"]))

    def test_remote_only_version_is_blocked(self):
        local = [item("20260101000000")]
        plan = migration.build_plan(
            local, state([("20260101000000", local[0]["name"]), ("20260104000000", "unknown")]), "test"
        )
        self.assertEqual(plan["status"], "blocked")
        self.assertTrue(any("remote-only" in issue for issue in plan["issues"]))

    def test_existing_schema_without_ledger_requires_baseline(self):
        local = [item("20260101000000")]
        plan = migration.build_plan(local, state([], tables=4, functions=8), "test")
        self.assertEqual(plan["status"], "blocked")
        self.assertTrue(any("legacy_baseline_required" in issue for issue in plan["issues"]))
        self.assertFalse(plan["include_all"])

    def test_only_proven_empty_database_can_initialize_ledger(self):
        local = [item("20260101000000")]
        plan = migration.build_plan(local, state([], tables=0, functions=0), "test")
        self.assertEqual(plan["status"], "ready")
        self.assertTrue(plan["include_all"])
        self.assertTrue(plan["fresh_empty"])

    def test_production_cannot_initialize_a_fresh_database(self):
        local = [item("20260101000000")]
        plan = migration.build_plan(local, state([], tables=0, functions=0), "production")
        self.assertEqual(plan["status"], "blocked")
        self.assertTrue(any("fresh-database replay" in issue for issue in plan["issues"]))

    def test_changed_applied_name_is_blocked(self):
        local = [item("20260101000000", "new_name")]
        plan = migration.build_plan(
            local, state([("20260101000000", "old_name")]), "test"
        )
        self.assertEqual(plan["status"], "blocked")
        self.assertTrue(any("names changed" in issue for issue in plan["issues"]))


class SafetyAndParsingTests(unittest.TestCase):
    def test_dangerous_statements_are_detected_but_comments_are_ignored(self):
        self.assertEqual(
            migration.dangerous_statements("-- drop table public.old;\nselect 1;"), []
        )
        self.assertEqual(
            migration.dangerous_statements("drop table public.old;"), ["DROP TABLE"]
        )
        self.assertIn(
            "DISABLE ROW LEVEL SECURITY",
            migration.dangerous_statements("alter table public.t disable row level security;"),
        )

    def test_query_json_shapes_are_decoded(self):
        self.assertEqual(
            migration.parse_rows('[{"version":"1","name":"one"}]'),
            [{"version": "1", "name": "one"}],
        )
        self.assertEqual(
            migration.parse_rows('{"columns":["version"],"rows":[["1"]]}'),
            [{"version": "1"}],
        )
        self.assertEqual(migration.parse_rows(""), [])

    def test_missing_credentials_name_the_exact_connection_settings(self):
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(migration.MigrationError) as caught:
                migration.credentials("test")
        message = str(caught.exception)
        self.assertIn("TEST_SUPABASE_PROJECT_REF", message)
        self.assertIn("TEST_SUPABASE_ACCESS_TOKEN", message)
        self.assertIn("No database command was run", message)

    def test_failed_apply_never_emits_applied_success(self):
        plan = {
            "environment": "test",
            "status": "ready",
            "source_sha": "a" * 40,
            "include_all": False,
            "pending": [item("20260101000000")],
            "local": [item("20260101000000")],
            "remote": {"history": []},
        }
        with tempfile.TemporaryDirectory(dir=migration.ROOT) as temporary:
            with (
                patch.object(migration, "ARTIFACTS", Path(temporary)),
                patch.object(migration, "load_plan", return_value=plan),
                patch.object(migration, "credentials", return_value=("a" * 20, "secret")),
                patch.object(
                    migration,
                    "execute",
                    return_value=subprocess.CompletedProcess([], 1, "", "deliberate failure"),
                ),
                patch.object(migration, "remote_state", return_value=state([])),
                patch.dict(os.environ, {"SOURCE_SHA": "a" * 40}),
            ):
                code = migration.command_apply("test", None)
                result = json.loads((Path(temporary) / "test-apply-result.json").read_text())
        self.assertEqual(code, 1)
        self.assertEqual(result["status"], "failed")
        self.assertEqual(result["applied"], [])
        self.assertEqual(result["exit_code"], 1)

    def test_proof_rejects_an_unsuccessful_test_run(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            proof = {
                "status": "success",
                "environment": "test",
                "run_id": "42",
                "run_head_sha": "b" * 40,
                "source_sha": "a" * 40,
                "applied": ["20260101000000_one.sql"],
            }
            run = {"id": 42, "conclusion": "failure", "head_sha": "b" * 40}
            (root / "proof.json").write_text(json.dumps(proof))
            (root / "run.json").write_text(json.dumps(run))
            with self.assertRaises(migration.MigrationError):
                migration.command_proof("42", str(root / "run.json"), str(root / "proof.json"), str(root / "out.json"))

    def test_successful_apply_requires_a_matching_remote_ledger(self):
        local = [item("20260101000000")]
        plan = {
            "environment": "test",
            "status": "ready",
            "source_sha": "a" * 40,
            "include_all": False,
            "pending": local,
            "local": local,
            "remote": {"history": []},
        }
        with tempfile.TemporaryDirectory(dir=migration.ROOT) as temporary:
            with (
                patch.object(migration, "ARTIFACTS", Path(temporary)),
                patch.object(migration, "load_plan", return_value=plan),
                patch.object(migration, "credentials", return_value=("a" * 20, "secret")),
                patch.object(
                    migration,
                    "execute",
                    return_value=subprocess.CompletedProcess([], 0, "applied", ""),
                ),
                patch.object(
                    migration,
                    "remote_state",
                    return_value=state([("20260101000000", local[0]["name"])]),
                ),
                patch.dict(os.environ, {"SOURCE_SHA": "a" * 40}),
            ):
                code = migration.command_apply("test", None)
                result = json.loads((Path(temporary) / "test-apply-result.json").read_text())
        self.assertEqual(code, 0)
        self.assertEqual(result["status"], "applied")
        self.assertEqual(result["applied"], [local[0]["file"]])

    def test_verification_requires_all_checks_probe_and_lint(self):
        with tempfile.TemporaryDirectory(dir=migration.ROOT) as temporary:
            root = Path(temporary)
            (root / "test-apply-result.json").write_text(
                json.dumps({"status": "applied"})
            )

            def fake_query(environment, sql):
                if "with checks" in sql:
                    return [{"check_name": "catalog", "passed": True, "details": "ok"}]
                return [{"probe": "ok"}]

            with (
                patch.object(migration, "ARTIFACTS", root),
                patch.object(migration, "query", side_effect=fake_query),
                patch.object(migration, "run_lint", return_value=(0, "")),
            ):
                code = migration.command_verify("test")
                result = json.loads((root / "test-verification.json").read_text())
        self.assertEqual(code, 0)
        self.assertEqual(result["status"], "success")
        self.assertEqual(result["probe"], "ok")

    def test_query_is_read_only_and_does_not_put_token_in_command(self):
        completed = subprocess.CompletedProcess([], 0, "[]", "")
        with (
            patch.object(migration, "credentials", return_value=("a" * 20, "secret")),
            patch.object(migration, "execute", return_value=completed) as execute_mock,
        ):
            self.assertEqual(migration.query("test", "select 1"), [])
        command = execute_mock.call_args.args[0]
        self.assertIn("--read-only", command)
        self.assertIn("--remote=" + "a" * 20, command)
        self.assertNotIn("secret", command)

    def test_production_pending_mismatch_is_blocked(self):
        local = [item("20260101000000")]
        proof = {
            "status": "success",
            "environment": "test",
            "source_sha": "a" * 40,
            "local": local,
            "applied": [local[0]["file"]],
            "run_id": "42",
        }
        production_plan = {
            "environment": "production",
            "status": "ready",
            "issues": [],
            "pending": [item("20260102000000")],
            "include_all": False,
            "remote": {"history": []},
        }
        with tempfile.TemporaryDirectory() as temporary:
            proof_path = Path(temporary) / "proof.json"
            proof_path.write_text(json.dumps(proof))
            with (
                patch.object(migration, "migration_files", return_value=local),
                patch.object(migration, "check_manifest"),
                patch.object(migration, "make_plan", return_value=production_plan),
                patch.object(migration, "save_plan") as save_mock,
                patch.dict(os.environ, {"SOURCE_SHA": "a" * 40}),
            ):
                code = migration.command_production_plan(str(proof_path))
        self.assertEqual(code, 2)
        self.assertEqual(production_plan["status"], "blocked")
        self.assertTrue(any("do not exactly match" in issue for issue in production_plan["issues"]))
        save_mock.assert_called_once()

    def test_committed_manifest_matches_current_migrations(self):
        migration.check_manifest(migration.migration_files())


if __name__ == "__main__":
    unittest.main()
