"""Central CI tests: team neutral, exact SHA, fail closed, no live network."""
import hashlib
import hmac
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from portal_api import central_ci, central_ci_queue, github_app_ci, central_ci_worker
from portal_api.validation_runtime import StepFailure

SHA = "a" * 40
EVENT = {"repository": "example/models", "pr": 42, "sha": SHA,
         "role": "team-risk", "installation": 73}
CONNECTION = {"repository": "example/models", "branch": "main", "subdirectory": ""}


class CentralValidationTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        env = patch.dict(os.environ, {"PORTAL_DB_PATH": str(Path(temp.name) / "portal.sqlite3")})
        env.start()
        self.addCleanup(env.stop)

    def test_changed_model_selector_uses_sql_and_semantic_yaml(self):
        with tempfile.TemporaryDirectory() as root:
            project = Path(root)
            sql = project / "models/staging/team_risk/stg_risk_demo.sql"
            sql.parent.mkdir(parents=True)
            sql.write_text("select 1 as id")
            model_yml = project / "models/semantic_models/team_risk/risk.yml"
            model_yml.parent.mkdir(parents=True)
            model_yml.write_text("version: 2\nmodels:\n  - name: stg_risk_demo\n")
            found = central_ci.changed_model_selectors(project, [
                "models/staging/team_risk/stg_risk_demo.sql",
                "models/semantic_models/team_risk/risk.yml",
            ])
            self.assertEqual(found, ["+stg_risk_demo+"])

    def test_deleted_model_falls_back_to_entire_project(self):
        with tempfile.TemporaryDirectory() as root:
            self.assertEqual(central_ci.changed_model_selectors(
                Path(root), ["models/staging/team_a/removed.sql"]), [])

    def test_github_changed_files_are_paged(self):
        with patch("portal_api.github_app_ci.github_request",
                   return_value=[{"filename":"models/staging/team_a/new.sql"}]) as request:
            paths = github_app_ci.pull_request_changed_files("token", EVENT)
        self.assertEqual(paths, ["models/staging/team_a/new.sql"])
        self.assertIn("/pulls/42/files", request.call_args.args[0])

    def test_missing_warehouse_credentials_fail_closed(self):
        with self.assertRaisesRegex(StepFailure, "Missing platform-managed"):
            central_ci.ci_environment("team-risk", {})

    def test_validates_exact_pr_and_requires_build(self):
        calls = []
        def snapshot(role, project, *, commit_sha):
            self.assertEqual((role, commit_sha), ("team-risk", SHA))
            project.mkdir(parents=True)
            (project / "dbt_project.yml").write_text("name: warehouse_project\n")
            return {"revision": commit_sha}
        def runner(step, argv, cwd, env=None, timeout=90):
            calls.append(step)
            if step == "Load CDO governance":
                (Path(argv[-1]) / "src").mkdir(parents=True)
                (Path(argv[-1]) / "contracts").mkdir()
            if step == "dbt parse":
                (Path(cwd) / "target").mkdir()
                (Path(cwd) / "target/manifest.json").write_text("{}")
            return "passed"
        env = {"DBT_PG_HOST": "localhost", "DBT_PG_USER": "ci", "DBT_PG_PASSWORD": "ci",
               "DBT_PG_DBNAME": "ci", "DBT_PG_PORT": "5432"}
        with patch("portal_api.central_ci.project_connections.connection_for", return_value=CONNECTION), \
             patch("portal_api.central_ci.shutil.which", side_effect=lambda cmd: "/usr/bin/" + cmd):
            result = central_ci.validate_pr("team-risk", "example/models", SHA,
                      runner=runner, snapshot=snapshot, credentials=lambda role: env)
        self.assertTrue(result["ok"], result)
        self.assertEqual(calls[-2:], ["dbt parse", "dbt build"])
        self.assertIn("Validate contract registry", calls)
        # When change paths are supplied, CI selects the actual graph, not
        # only hardcoded Team A/C staging nodes.

    def test_changed_team_model_is_in_build_command(self):
        commands = []
        def snapshot(role, project, *, commit_sha):
            (project / "models/staging/team_risk").mkdir(parents=True)
            (project / "models/staging/team_risk/stg_risk_demo.sql").write_text("select 1 as id")
            (project / "dbt_project.yml").write_text("name: test\n")
            return {"revision": commit_sha}
        def runner(step, argv, cwd, env=None, timeout=90):
            commands.append((step,argv))
            if step == "dbt parse":
                (Path(cwd) / "target").mkdir()
                (Path(cwd) / "target/manifest.json").write_text("{}")
            return "ok"
        env = {key: "dummy" for key in ("DBT_PG_HOST", "DBT_PG_USER", "DBT_PG_PASSWORD", "DBT_PG_DBNAME")}
        with patch("portal_api.central_ci.project_connections.connection_for", return_value=CONNECTION), \
             patch("portal_api.central_ci.shutil.which", return_value="/usr/local/bin/dbt"):
            result = central_ci.validate_pr(
                "team-risk", "example/models", SHA,
                runner=runner, snapshot=snapshot, credentials=lambda role: env,
                changed_files=["models/staging/team_risk/stg_risk_demo.sql"],
            )
        self.assertTrue(result["ok"], result)
        build = next(args for name,args in commands if name=="dbt build")
        self.assertIn("+stg_risk_demo+", build)
        self.assertEqual(result["selectors"], ["+stg_risk_demo+"])

    def test_failed_dbt_build_is_not_passed(self):
        def snapshot(role, project, *, commit_sha):
            project.mkdir(parents=True)
            (project / "dbt_project.yml").write_text("name: test\n")
            return {"revision": commit_sha}
        def runner(step, argv, cwd, env=None, timeout=90):
            if step == "dbt parse":
                (Path(cwd) / "target").mkdir()
                (Path(cwd) / "target/manifest.json").write_text("{}")
            if step == "dbt build":
                raise StepFailure(step, "Database relation does not exist")
            return "ok"
        env = {x: "dummy" for x in ("DBT_PG_HOST", "DBT_PG_USER", "DBT_PG_PASSWORD",
                                    "DBT_PG_DBNAME")}
        with patch("portal_api.central_ci.project_connections.connection_for", return_value=CONNECTION), \
             patch("portal_api.central_ci.shutil.which", return_value="/usr/local/bin/dbt"), \
             patch.dict(os.environ, {"CDO_GOVERNANCE_PATH": ""}):
            result = central_ci.validate_pr("team-risk", "example/models", SHA,
                    runner=runner, snapshot=snapshot, credentials=lambda role: env)
        self.assertFalse(result["ok"])
        self.assertIn("dbt build", result["error"])

    def test_signed_webhook_verification(self):
        body = b'{"action":"opened"}'
        signature = "sha256=" + hmac.new(b"secret", body, hashlib.sha256).hexdigest()
        self.assertTrue(github_app_ci.verify_webhook(body, signature, "secret"))
        self.assertFalse(github_app_ci.verify_webhook(body + b" ", signature, "secret"))
        self.assertFalse(github_app_ci.verify_webhook(body, None, "secret"))
        self.assertFalse(github_app_ci.verify_webhook(body, signature, ""))

    def test_event_resolves_team_from_connected_repo(self):
        payload = {
            "action": "opened", "repository": {"full_name": "example/models"},
            "installation": {"id": 73},
            "pull_request": {"number": 42,
                "head": {"sha": SHA, "ref": "portal/team_risk/new-semantic", "repo": {"full_name": "example/models"}},
                "base": {"ref": "main"}}
        }
        with patch("portal_api.github_app_ci.central_ci.candidate_role", return_value="team-risk"), \
             patch("portal_api.github_app_ci.central_ci.project_connections.connection_for", return_value=CONNECTION):
            result = github_app_ci.parse_event("pull_request", payload)
        self.assertEqual(result, EVENT)
        payload["pull_request"]["head"]["repo"]["full_name"] = "fork/models"
        with patch("portal_api.github_app_ci.central_ci.candidate_role", return_value="team-risk"):
            self.assertIsNone(github_app_ci.parse_event("pull_request", payload))

    def test_check_run_updates_one_existing_check_instead_of_creating_two(self):
        calls = []
        def request(endpoint, token, *, method="GET", body=None):
            calls.append((endpoint, method, body))
            return {"id": 999}
        with patch("portal_api.github_app_ci.github_request", side_effect=request):
            check_id = github_app_ci.check_run("token", EVENT, "in_progress")
            github_app_ci.check_run("token", EVENT, "completed",
                                    result={"ok": True, "summary": "All passed"},
                                    check_id=check_id)
        self.assertEqual(check_id, 999)
        self.assertEqual([call[1] for call in calls], ["POST", "PATCH"])
        self.assertTrue(calls[1][0].endswith("/check-runs/999"))
        self.assertEqual(calls[1][2]["conclusion"], "success")

    def test_durable_queue_deduplicates_webhook_delivery(self):
        a = central_ci_queue.enqueue(EVENT)
        self.assertEqual(a, central_ci_queue.enqueue(EVENT))
        claimed = central_ci_queue.claim_one()
        self.assertEqual(claimed["id"], a)
        self.assertIsNone(central_ci_queue.claim_one())
        central_ci_queue.finish(a, {"ok": True, "summary": "passed"})
        self.assertEqual(central_ci_queue.status("team-risk", 42)[0]["status"], "passed")

    def test_separate_worker_reports_failure_state(self):
        central_ci_queue.enqueue(EVENT)
        self.assertTrue(central_ci_worker.process_one(
            execute=lambda event: {"ok": False, "error": "dbt contract mismatch"}))
        self.assertEqual(central_ci_queue.status("team-risk", 42)[0]["status"], "failed")


if __name__ == "__main__":
    unittest.main()
