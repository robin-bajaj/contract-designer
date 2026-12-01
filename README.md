# Semantic Governance Portal

A **development proof of concept** for federated semantic governance. The portal lets
CDO users define governed contracts and enterprise compositions, while team users
inspect existing dbt projects and author or validate team semantic models.

**This is not a production-ready application.** Authentication is demo-only,
the local Python API is not a hardened multi-user service, and some publishing
paths still use browser-provided GitHub credentials. See
[Security](SECURITY.md) and [Production readiness](docs/production-readiness.md).

## Repositories and responsibilities

| Repository | Owns |
| --- | --- |
| `contract-designer` (this repository) | React authoring portal and localhost validation API |
| `cdo-semantic-governance` | Approved CDO contract/composition YAML, compiler and governance validation |
| `federated-semantic-poc` | Team staging and semantic models, generated enterprise dbt artifacts and release workflow |

The portal's UI draft is **not** the source of truth; reviewed governance
contract YAML is authoritative. A successful parse is **not** warehouse
execution or dbt contract enforcement.

## Requirements

- Node.js **22** and npm
- Python **3.12** and pip
- Approved local access to the necessary project/dependency endpoints
- For advanced validation, access to the referenced CDO governance and dbt repositories

The application requires external repositories and package registries for
parts of its development workflow. In a restricted enterprise environment,
configure **approved internal mirrors/connections** first; do not bypass
network, transfer, or software controls.

## Local development

From the repository root:

```sh
npm ci
python3 -m pip install -r server/requirements.txt
```

Run the localhost Python API in one terminal:

```sh
npm run dev:api
```

Run the React/Vite application in another:

```sh
npm run dev
```

Open `http://127.0.0.1:5173`. The Vite server forwards `/api` requests
to `127.0.0.1:8765`. Both local preview and development servers should
remain bound to the loopback interface.

The demo role picker offers CDO and team workspaces. It is **not**
authentication. Do not use real production customer data or grant untrusted
users access.

### Validation and build

```sh
npm run lint:structure
npm test
npm run build
npm run test:api
npm run check
```

`npm run check` runs structure validation, frontend tests and the frontend
production build. `npm run test:api` runs the Python test suite separately.
GitHub CI runs both and must pass before merging PRs.

Structure checks cover filenames, directory names, case collisions and
missing relative imports. They do **not** replace a type checker, security
scanner, code review, integration tests or real dbt builds.

### Local configuration

See [`.env.example`](.env.example) for documented optional environment
variables. The Python backend does **not automatically load** that file:
set environment variables using your terminal or an approved secret manager.

The local portal stores drafts and encrypted integration credentials under
`.portal/`, which is Git-ignored. **Do not commit real credentials, `.env`
files, database passwords, or database dumps.**

## Repository layout

```text
contract-designer/
├── .github/workflows/       # CI
├── docs/
│   ├── architecture.md      # Module boundaries and data flow
│   ├── production-readiness.md
│   └── archive/             # Historical, non-authoritative POC notes
├── scripts/
│   └── check-structure.mjs  # Naming and import checks
├── server/                  # Python localhost API and validation services
│   ├── fast_validate.py     # Current API entry point (historical name)
│   ├── project_connections.py
│   ├── database_connections.py
│   └── test_*.py
├── src/
│   ├── domain/              # Pure contract and semantic model logic
│   ├── features/
│   │   ├── auth/            # Demo login and role gateway
│   │   ├── team/            # Team workspaces, model authoring and file tree
│   │   ├── connections/     # dbt Cloud/GitHub/PostgreSQL settings
│   │   ├── canvas/          # Contract graph
│   │   ├── composition/     # Enterprise composition design
│   │   ├── editor/          # CDO contract editing
│   │   ├── explorer/        # Contract tree
│   │   └── layout/          # Shared workspace header
│   ├── services/            # GitHub, portal, validation and cache adapters
│   ├── App.jsx
│   └── main.jsx
├── package.json
├── package-lock.json
└── vite.config.js
```

UI component names use `PascalCase.jsx`, domain/service helpers use
`camelCase.js`, Python modules use `snake_case.py`, and tests stay
alongside the code they cover. See [Architecture](docs/architecture.md)
and [Engineering guidelines](CONTRIBUTING.md).

## Current capabilities and limits

- **CDO contracts:** standalone and child contracts, inheritance selection,
  Live YAML preview, export, and PR-based proposal.
- **Enterprise compositions:** source model/attribute/metric selection, read-only
  YAML preview, and a separate governance PR.
- **Team workspaces:** committed dbt project file explorer, semantic model
  authoring, validation and local draft management.
- **Integrations:** dbt Cloud/GitHub connections and optional tested PostgreSQL
  connection. The latter **does not** yet replace dbt CI validation.
- **Validation:** local structural checks and dbt parse using disposable
  project copies; not comprehensive live schema/warehouse execution.

### Important security boundaries

- The local UI role picker cannot authorize backend actions.
- The Python validation API and local credential database are development
  components, not a production identity or secret-management system.
- dbt/Jinja code execution requires sandboxed workers and a proper
  authorization layer before operation with untrusted input.
- External repository names and provider-specific endpoints must be adapted
  for any approved enterprise deployment.

See [Production readiness](docs/production-readiness.md) for release blockers.
Please confirm code ownership, license obligations and authorized import
procedures before transferring this POC to a corporate environment.

## Additional documentation

- [Architecture and module ownership](docs/architecture.md)
- [Engineering and review guidelines](CONTRIBUTING.md)
- [Security policy](SECURITY.md)
- [Production readiness gates](docs/production-readiness.md)
- [Centralized PR validation design](docs/centralized-pr-validation.md)
- [Team-agnostic validation](docs/team-agnostic-validation.md)
- [GitHub model publishing](docs/github-model-publishing.md)
- [Historical POC notes](docs/archive/prototype-notes.md)
