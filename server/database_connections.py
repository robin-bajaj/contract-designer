"""Local-only, team-scoped PostgreSQL connection for future central validation.

dbt Cloud already owns its deployment credentials. This OPTIONAL separate connection
provides a verified, read-only database account for future direct validation.
Never return passwords or connection strings via the portal API. No dbt build or
deployment is triggered when a database is connected.
"""
from __future__ import annotations

import json
import re
from contextlib import closing

from . import project_connections, team_portal

_HOST = re.compile(r"^[A-Za-z0-9][A-Za-z0-9.-]{0,252}$")
_IDENTIFIER = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,62}$")
_SSL_MODES = {"require", "verify-full"}


def _db():
    db = team_portal.connect()
    db.execute("""CREATE TABLE IF NOT EXISTS database_connections (
        role TEXT PRIMARY KEY,
        host TEXT NOT NULL,
        port INTEGER NOT NULL,
        dbname TEXT NOT NULL,
        username TEXT NOT NULL,
        schema_name TEXT NOT NULL,
        sslmode TEXT NOT NULL,
        secret_ciphertext TEXT NOT NULL,
        tested_at TEXT NOT NULL
    )""")
    return db


def _validated(role: str, payload: dict) -> dict:
    project_connections.require_team(role)
    if not isinstance(payload, dict):
        raise team_portal.PortalError("Invalid database connection details", 400)
    host = payload.get("host", "")
    username = payload.get("username", "")
    dbname = payload.get("database", "")
    schema = payload.get("schema", "public")
    password = payload.get("password")
    port = payload.get("port", 5432)
    sslmode = payload.get("sslmode", "require")
    if not isinstance(host, str) or not _HOST.fullmatch(host) or ".." in host:
        raise team_portal.PortalError("Enter a valid database hostname without URL or port", 400)
    if type(port) is not int or not 1 <= port <= 65535:
        raise team_portal.PortalError("Database port must be between 1 and 65535", 400)
    if any(not isinstance(value, str) or not _IDENTIFIER.fullmatch(value)
           for value in (dbname, username, schema)):
        raise team_portal.PortalError("Enter valid database, username and schema identifiers", 400)
    if not isinstance(password, str) or not password or len(password) > 4096:
        raise team_portal.PortalError("Database password is required", 400)
    if sslmode not in _SSL_MODES:
        raise team_portal.PortalError("TLS must be enabled for database connections", 400)
    return {"host": host, "port": port, "dbname": dbname, "user": username,
            "schema": schema, "password": password, "sslmode": sslmode}


def _connect(config: dict):
    """Database driver lives on the backend; no credentials in CLI or logs."""
    try:
        import psycopg2
    except ImportError as exc:
        raise team_portal.PortalError("PostgreSQL adapter not installed on the backend", 503) from exc
    return psycopg2.connect(
        host=config["host"], port=config["port"], dbname=config["dbname"],
        user=config["user"], password=config["password"], sslmode=config["sslmode"],
        connect_timeout=5,
        options="-c default_transaction_read_only=on -c statement_timeout=5000",
        application_name="cdo-portal-connection-test",
    )


def test(role: str, payload: dict) -> dict:
    config = _validated(role, payload)
    try:
        with closing(_connect(config)) as conn, conn:
            with conn.cursor() as cursor:
                cursor.execute("SELECT 1 FROM information_schema.schemata WHERE schema_name = %s",
                               (config["schema"],))
                if cursor.fetchone() is None:
                    raise team_portal.PortalError("Database connected, but the selected schema does not exist", 422)
    except team_portal.PortalError:
        raise
    except Exception as exc:
        # Deliberately avoid returning driver exceptions (which can contain host/user).
        raise team_portal.PortalError(
            "Could not connect to PostgreSQL. Check the credentials, network and TLS settings.", 422
        ) from exc
    return {"ok": True, "engine": "postgresql", "message": "Read-only database connection verified"}


def status(role: str) -> dict:
    project_connections.require_team(role)
    with _db() as db:
        row = db.execute("""SELECT host, port, dbname, username, schema_name,
                                   sslmode, tested_at FROM database_connections WHERE role=?""",
                         (role,)).fetchone()
    if not row:
        return {"connected": False, "engine": "postgresql"}
    return {"connected": True, "engine": "postgresql", "host": row["host"],
            "port": row["port"], "database": row["dbname"],
            "username": row["username"], "schema": row["schema_name"],
            "sslmode": row["sslmode"], "testedAt": row["tested_at"]}


def save(role: str, payload: dict) -> dict:
    config = _validated(role, payload)
    test(role, payload)  # Never save an unverified or unencrypted connection.
    secret = project_connections._encrypt(json.dumps(config, separators=(",", ":")))
    with _db() as db:
        db.execute("""INSERT INTO database_connections
            (role,host,port,dbname,username,schema_name,sslmode,secret_ciphertext,tested_at)
            VALUES (?,?,?,?,?,?,?,?,?)
            ON CONFLICT(role) DO UPDATE SET
              host=excluded.host, port=excluded.port, dbname=excluded.dbname,
              username=excluded.username, schema_name=excluded.schema_name,
              sslmode=excluded.sslmode, secret_ciphertext=excluded.secret_ciphertext,
              tested_at=excluded.tested_at""",
           (role, config["host"], config["port"], config["dbname"], config["user"],
            config["schema"], config["sslmode"], secret, team_portal.now()))
    return status(role)


def disconnect(role: str) -> dict:
    project_connections.require_team(role)
    with _db() as db:
        db.execute("DELETE FROM database_connections WHERE role=?", (role,))
    return status(role)


def connection_secret(role: str) -> dict:
    """Internal-only for the future central validator; never expose as HTTP."""
    project_connections.require_team(role)
    with _db() as db:
        row = db.execute("SELECT secret_ciphertext FROM database_connections WHERE role=?",
                         (role,)).fetchone()
    if not row:
        raise team_portal.PortalError("No verified database connection configured", 404)
    return json.loads(project_connections._decrypt(row["secret_ciphertext"]))
