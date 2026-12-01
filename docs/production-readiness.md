# Production readiness gates

The codebase is a **prototype**. A disciplined folder structure, passing CI,
and naming checks do not make it deployable in a regulated environment.

| Gate | Current state | Required before production |
| --- | --- | --- |
| Authentication | Demo client-selected role | Corporate SSO/OIDC with validated server-side sessions |
| Authorization | UI role separation, role-scoped local prototype operations | Server-enforced RBAC on every read/write and action |
| Source control | Public GitHub API and browser token paths | Approved internal Git hosting, GitHub App or equivalent service identity |
| Secrets | Local encrypted integration storage in SQLite | Centralized vault, rotation, scoped access, audit trail |
| Code execution | dbt/Jinja validation on localhost | Isolated workers with filesystem/network limits and resource quotas |
| Database | Optional read-only PostgreSQL connection | Centrally managed least-privilege accounts and disposable validation schema for builds |
| CI and releases | Node, frontend build and Python tests | Required protected branch checks, artifact provenance, integration tests and manual approval gates |
| Observability | Local logs/status | Structured audit events, request IDs, metrics, alerting and retention |
| Dependencies | frontend npm lockfile; partially ranged backend Python requirements | Internal npm/PyPI mirrors, vulnerability/license scanning, Python lock or hashed constraints |
| Data governance | CDO contracts and reviewed compositions exist in a separate repo | Contract/version pinning, schema compatibility, approvals and lineage verification |
| Configuration | Development hostnames and POC repository defaults | Environment-specific configuration without hardcoded external ownership |
| UX quality | Unit tests and source-based layout assertions | E2E browser testing, accessibility review and production error handling |
| Operational controls | Local-only server and manual startup | TLS termination, disaster recovery, backups, rate limiting and secret rotation |

## Migration checklist for an internal bank environment

1. Confirm source ownership, licensing, and **authorized** code-transfer process.
2. Import reviewed source into approved internal repositories; do not bypass
   institutional controls on cloning, downloading or data movement.
3. Build against internal package mirrors and approved Python/Node runtimes.
4. Replace hardcoded GitHub repository endpoints, external service dependencies
   and development credentials with approved environment configuration.
5. Implement authentication, authorization and centralized secret management.
6. Split validation HTTP routing from isolated dbt execution workers.
7. Provision database access separately for read-only introspection and
   transactional build testing; apply least-privilege controls.
8. Establish PR checks for dependencies, type/lint rules, security tests,
   integration tests, dbt builds, and release review.
9. Run a dedicated security and architecture assessment before deployment.

## Structural housekeeping already enforced

`node scripts/check-structure.mjs` (or `npm run lint:structure` from `frontend/`) checks directory/file naming, case-sensitive path
conflicts, missing relative JS imports, and feature ownership boundaries.
It is a **structural check only**; no claims of formal JS/Python security or
type analysis should be inferred from its passing result.
