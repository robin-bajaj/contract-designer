# Semantic Governance Portal

A **development proof of concept** for federated semantic governance. CDO users
author contracts and enterprise compositions; team users inspect connected dbt
projects and draft/validate their own semantic models.

**Not production ready.** Demo roles are not authentication, and the local
Python API is not a hardened multi-user service. See [Security](SECURITY.md)
and [Production readiness](docs/production-readiness.md).

## Repository structure

This is a single repository containing **two independently managed language
projects**, with shared review and architecture documentation.

```text
contract-designer/
├── frontend/                   # JavaScript / React / Vite
│   ├── src/
│   │   ├── domain/             # Contracts and semantic business rules
│   │   ├── features/           # UI by feature (auth, team, editor, etc.)
│   │   ├── services/           # GitHub and backend API clients
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.js
├── backend/                    # Python
│   ├── portal_api/             # Importable backend package
│   │   ├── __init__.py
│   │   ├── fast_validate.py    # Existing local HTTP entry point
│   │   ├── team_portal.py
│   │   ├── project_connections.py
│   │   ├── database_connections.py
│   │   └── ...
│   ├── tests/                  # Python tests (test_*.py)
│   ├── requirements.txt
│   └── pyproject.toml
├── docs/                       # Architecture, readiness and archived notes
├── scripts/check-structure.mjs # Repository-wide file/import conventions
├── .github/workflows/          # Frontend and backend CI
├── SECURITY.md
└── CONTRIBUTING.md
```

React components use `PascalCase.jsx`; JavaScript modules use
`camelCase.js`; Python modules use `snake_case.py`; Python tests are kept
under `backend/tests/`. Existing YAML contract and dbt public names have
**not** been changed.

## Prerequisites

- Node.js 22 and npm
- Python 3.12 and pip
- Approved access to dependencies and external development repositories for
  the flows that require them

For a restricted enterprise environment, use authorized internal npm/PyPI
mirrors and source-control integrations; do not bypass transfer controls.

## Run locally

Run the **Python API** from its own folder:

```sh
cd backend
python3 -m pip install -r requirements.txt
python3 -m portal_api.fast_validate
```

In a second terminal, run the **React frontend**:

```sh
cd frontend
npm ci
npm run dev
```

Visit `http://127.0.0.1:5173`. Vite forwards `/api` requests to the Python
service listening on `127.0.0.1:8765`. Keep both bound to loopback for the POC.

For more detail, see [Frontend development](frontend/README.md) and
[Backend development](backend/README.md).

## Quality checks

From the **repository root**:

```sh
node scripts/check-structure.mjs
npm test --prefix frontend
npm run build --prefix frontend
npm audit --prefix frontend --omit=dev --audit-level=high
```

For backend tests:

```sh
cd backend
python3 -m unittest discover -s tests -p 'test_*.py'
```

The GitHub Actions pipeline runs both language suites, structure checks and
the frontend production build. A passing test/build does not certify browser
E2E behavior, production authentication, or warehouse execution.

## Source-of-truth boundaries

| Repository | Responsibility |
| --- | --- |
| `contract-designer` | This portal: React frontend and Python local API |
| `cdo-semantic-governance` | Versioned CDO contracts, compositions, compiler and governance CI |
| `federated-semantic-poc` | Team-owned dbt SQL/YAML, generated enterprise models and release pipeline |

The frontend is not the authority for approved contract versions. Merged
governance repository YAML is authoritative. Existing local draft and encrypted integration data remain under the repository-root
`.portal/` directory after this folder split. Some portal operations still
use prototype GitHub APIs and local validation; they should not be confused
with production deployment.

### Existing capabilities

- **CDO:** standalone/child contract editing, inheritance, Live YAML,
  enterprise compositions and PR proposal.
- **Teams:** connected dbt project explorer, authoring/staging validation,
  local drafts and scoped integration settings.
- **Backend:** local API, dbt parse-based validation, integration discovery,
  optional tested PostgreSQL connection and central validation POC.

The backend package was **relocated**, not made production-secure. Production
will require corporate SSO/RBAC, centralized secrets, sandboxed dbt execution
workers, controlled Git integration, audited release gates and environment
specific configuration.

## Further reading

- [Architecture and module ownership](docs/architecture.md)
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)
- [Production readiness](docs/production-readiness.md)
- [Earlier development notes (archive)](docs/archive/prototype-notes.md)
