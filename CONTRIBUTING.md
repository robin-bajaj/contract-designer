# Contributing to Semantic Governance Portal

This is a development POC. All changes should be reviewable and should avoid
presenting UI-only authorization as production access control.

## Setup and checks

Install dependencies as described in [README.md](README.md). Before
submitting a pull request:

```sh
npm ci
npm run check
npm run test:api
```

The local Python API tests require the dependencies in
`server/requirements.txt`. CI runs the same checks with Node 22 and
Python 3.12.

For visual changes, manually verify the CDO and Team A/C views, sidebar
collapse/expand, form-to-YAML synchronization, and the read-only composition
YAML preview. Source-only layout tests do **not** replace browser testing.

## Naming and file organization

| Content | Convention | Example |
| --- | --- | --- |
| React components | `PascalCase.jsx` | `TeamWorkspace.jsx` |
| Component styles | `PascalCase.css` | `TeamWorkspace.css` |
| JS domain/service modules | `camelCase.js` | `githubRegistry.js` |
| JS unit/layout tests | Colocated `*.test.js` | `TeamWorkspace.layout.test.js` |
| Python packages/modules | `snake_case.py` | `project_connections.py` |
| Python tests | `test_*.py` | `test_project_connections.py` |
| Documentation | `kebab-case.md` | `production-readiness.md` |

Use descriptive module names based on **responsibility**, not the most
recent feature request. Keep related tests next to the code. New UI features
belong in `src/features/`, reusable business logic in `src/domain/`, and
network/credential boundary code in `src/services/` or the backend.

**Authentication**, **team model editing**, and **connection management**
must remain in separate feature modules. Do not add Team Workspace or
connection management components to `src/features/auth/`.

Run `npm run lint:structure` whenever files move or imports change.
It checks convention violations and missing relative imports but is not a
substitute for a JS linter or type checker.

## Data governance

- Source of truth: approved CDO contracts/compositions in the separate
  governance repository, merged through review.
- Do not silently change the contract YAML schema or metric semantics.
- New versions use versioned contract filenames; never overwrite approved
  artifacts in place.
- Do not rewrite team-owned staging models through a CDO form.
- A passing dbt parse does not mean SQL/metrics were executed in the database.

## Security requirements

- Do not commit credentials, access tokens, `.env`, SQLite drafts, or real data.
- Development GitHub tokens in browser memory are **prototype-only**.
- Keep the Python API and Vite preview bound to loopback for development.
- Any production deployment requires SSO, server-side authorization, a
  secret vault, constrained dbt execution workers, auditing and internal
  package/repository configuration.
- Repository migration into a corporate environment must follow approved
  source-transfer and license review procedures.

See [SECURITY.md](SECURITY.md) and
[Production readiness](docs/production-readiness.md).

## Pull requests

Keep behavior changes separate from broad renames/formatting whenever possible.
Document purpose, preserved behavior, testing, rollback implications and
security considerations. Do not merge automatically; use the required reviews
and CI checks.
