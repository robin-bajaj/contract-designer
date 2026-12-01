"""Database connection is read-only, tested before storing, and team scoped."""
import os
import stat
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from portal_api import database_connections as db, team_portal


class FakeCursor:
    def __init__(self, schema_exists=True):
        self.schema_exists = schema_exists
        self.sql = ""
        self.values = None

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def execute(self, sql, values):
        self.sql, self.values = sql, values

    def fetchone(self):
        return (1,) if self.schema_exists else None


class FakeConnection:
    def __init__(self, schema_exists=True):
        self.cursor_value = FakeCursor(schema_exists)

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def cursor(self):
        return self.cursor_value

    def close(self):
        self.closed = True


def details(role="team-a"):
    return {
        "role": role,
        "host": "ep-example.neon.tech",
        "port": 5432,
        "database": "neondb",
        "schema": "public",
        "username": "validation_reader",
        "password": "super-secret-warehouse-password",
        "sslmode": "require",
    }


class DatabaseConnectionTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / "portal.sqlite3"
        self.env = patch.dict(os.environ, {"PORTAL_DB_PATH": str(self.path)})
        self.env.start()
        self.addCleanup(self.env.stop)

    def test_connection_test_is_read_only_and_does_not_store_credentials(self):
        fake = FakeConnection()
        with patch.object(db, "_connect", return_value=fake):
            response = db.test("team-a", details())
        self.assertTrue(response["ok"])
        self.assertIn("information_schema.schemata", fake.cursor_value.sql)
        self.assertEqual(fake.cursor_value.values, ("public",))
        self.assertFalse(db.status("team-a")["connected"])

    def test_saves_encrypted_credentials_and_only_returns_masked_status(self):
        with patch.object(db, "_connect", return_value=FakeConnection()):
            response = db.save("team-a", details())
        self.assertTrue(response["connected"])
        self.assertNotIn("password", str(response))
        self.assertEqual(db.connection_secret("team-a")["password"],
                         "super-secret-warehouse-password")
        self.assertNotIn("super-secret-warehouse-password",
                         self.path.read_bytes().decode("utf-8", errors="ignore"))
        key_file = self.path.parent / "integrations.key"
        self.assertEqual(stat.S_IMODE(key_file.stat().st_mode), 0o600)

    def test_team_connections_are_isolated_and_disconnect_without_touching_other_team(self):
        with patch.object(db, "_connect", return_value=FakeConnection()):
            db.save("team-a", details())
            db.save("team-c", details("team-c"))
        self.assertTrue(db.status("team-c")["connected"])
        self.assertFalse(db.disconnect("team-a")["connected"])
        self.assertTrue(db.status("team-c")["connected"])

    def test_failed_schema_check_does_not_save(self):
        with patch.object(db, "_connect", return_value=FakeConnection(schema_exists=False)):
            with self.assertRaisesRegex(team_portal.PortalError, "schema does not exist"):
                db.save("team-a", details())
        self.assertFalse(db.status("team-a")["connected"])

    def test_driver_errors_do_not_leak_credentials(self):
        with patch.object(db, "_connect", side_effect=RuntimeError("super-secret-warehouse-password")):
            with self.assertRaises(team_portal.PortalError) as failure:
                db.test("team-a", details())
        self.assertNotIn("super-secret-warehouse-password", str(failure.exception))

    def test_rejects_missing_secrets_invalid_hosts_and_unsafe_tls(self):
        for change in (
            {"host": "http://evil.example"},
            {"host": "example.com:5432"},
            {"port": -1},
            {"schema": "public;drop"},
            {"password": ""},
            {"sslmode": "disable"},
        ):
            with self.subTest(change=change):
                with self.assertRaises(team_portal.PortalError):
                    db.test("team-a", {**details(), **change})


if __name__ == "__main__":
    unittest.main()
