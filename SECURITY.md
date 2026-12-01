# Security policy

## Current status

**Development POC, not production authorized.** The role selector is a UI demo,
not authentication or authorization. The backend is intended for localhost only.
Do not expose the Vite preview server or Python validation API to a network,
and do not connect untrusted users or production customer data.

## Reporting

Do not disclose vulnerabilities, passwords, access tokens or connection details
in public issues. Contact the repository owner through an approved private
security-reporting channel (GitHub private vulnerability reporting, if enabled).

## Before enterprise deployment

The security and deployment gates are tracked in
[docs/production-readiness.md](docs/production-readiness.md).
In particular:

- Require SSO/OIDC identity, server-enforced RBAC and audit logging.
- Replace browser-provided GitHub fine-grained tokens with approved,
  server-side GitHub App credentials or the enterprise Git provider.
- Run dbt/Jinja/SQL validation inside sandboxed workers with constrained
  filesystem/network access, timeouts and concurrency limits.
- Store all integration credentials in an approved secret vault, not a
  locally encrypted SQLite database on a shared host.
- Use least-privilege, isolated database roles and validation schemas.
- Review dependencies, license obligations, software supply-chain
  provenance, network egress and release approvals before internal migration.

A successful frontend build or CI suite is not a security certification.
