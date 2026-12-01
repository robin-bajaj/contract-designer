# Architecture and module ownership

## Scope

This repository is the **Semantic Governance Portal** development POC.
It contains a React/Vite application and a Python localhost API. Enterprise
contract definitions and approved compositions are held in a separate
CDO governance repository; executable team dbt models are owned by team
projects. A browser draft does not become an approved contract until its
change is reviewed and merged in the governance repository.

## Source layout

| Directory | Responsibility | Dependency policy |
| --- | --- | --- |
| `frontend/src/features/auth/` | Demo login/role gateway only | UI routing, never security enforcement |
| `frontend/src/features/team/` | Team workspaces, project explorer, model authoring, staging UI | Domain and services |
| `frontend/src/features/connections/` | Team Lead integration settings and database configuration UI | Portal service client |
| `frontend/src/features/canvas/` | CDO graph positioning and lineage interactions | Contract domain |
| `frontend/src/features/editor/` | CDO contract editor and publishing controls | Contract domain and GitHub service |
| `frontend/src/features/explorer/` | CDO contract navigation tree | Contract domain |
| `frontend/src/features/composition/` | Enterprise composition editor | Composition registry service |
| `frontend/src/features/layout/` | Shared signed-in header | Role-neutral |
| `frontend/src/domain/contracts/` | Pure contract serialization, validation and inheritance | No network or UI |
| `frontend/src/domain/semantics/` | Team semantic model parsing and authoring | No network or UI |
| `frontend/src/services/github/` | Prototype GitHub reads/publishing | External GitHub integration boundary |
| `frontend/src/services/portal/` | Local backend HTTP client | API request/response handling |
| `frontend/src/services/validation/` | Client-side validation API calls | No dbt execution in browser |
| `frontend/src/services/storage/` | Approved registry cache only | Not a secrets store |
| `backend/portal_api/` | Local HTTP API, dbt validation, repository integration and credential storage | Not a production runtime |
| `scripts/` | Dependency-free repository conventions check | Run in CI |
| `docs/` | Current architecture, operations and production requirements | Archived notes under `docs/archive/` |

**Two independent language projects:** The browser app is in `frontend/` with its own npm package and lockfile. The Python API is in `backend/portal_api/` with its own dependencies and separate `backend/tests/`. Both are validated by root CI.

**Naming:** React components use `PascalCase.jsx` and colocated
`PascalCase.css`. JavaScript domain/service modules use `camelCase.js`.
JavaScript tests are colocated as `*.test.js`. Python modules use
`snake_case.py` and tests `test_*.py`. Documentation filenames are
`kebab-case.md`. Public YAML keys remain stable and are not renamed to
match UI labels.

## Current execution flow

1. User opens the demo role gateway. Only the CDO demo role mounts contract
   design; team roles mount the shared Team Workspace.
2. CDO reads approved contracts/compositions from the governance repository.
3. Team workspace discovers an existing dbt Cloud/Git repository and reads
   committed SQL/YAML files. The project explorer does not write to GitHub.
4. Contract and semantic model proposals are validated locally and reviewed
   through PR workflows; the Python localhost API can run dbt Core parse
   against disposable project copies.
5. A separate governance compiler and federated dbt release process determine
   executable, governed models. Publishing a draft in this UI alone is not
   proof of successful warehouse execution.

## Backend composition

The existing `backend/portal_api/fast_validate.py` is the HTTP entry point **and** still
contains validation orchestration. Its filename is historical. Moving HTTP
handlers into a dedicated API/router package and isolating jobs behind an
authenticated worker queue is a **separate architectural refactor**; changing
the filename without untangling responsibilities would not improve security.
Other backend modules are split by responsibility (e.g.
`database_connections.py`, `project_connections.py`, `team_portal.py`).

## Configuration boundaries

- Local backend binds to `127.0.0.1`; Vite proxies `/api` to that loopback port.
- Browser GitHub token workflows remain prototype only. They must not be used
  for a multi-user or externally reachable installation.
- The optional PostgreSQL team connection tests a read-only session; it is not
  yet wired into an audited centralized dbt build service.
- Current defaults reference public proof-of-concept governance/dbt repositories.
  Internal migration requires approved Git provider, repository configuration,
  dependency registries, environment-specific secrets and authorization.

For outstanding gates, see [production readiness](production-readiness.md).
