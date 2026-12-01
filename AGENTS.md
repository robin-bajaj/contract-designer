# Repository contribution conventions

## Product and security boundaries

This repository is a **localhost development POC** with a demo role gateway.
Do not describe it as SSO/RBAC authenticated or production ready. Team and CDO
business actions must eventually be authorized on the backend using approved
identity and service credentials. Browser tokens, local SQLite encryption
and dummy dbt profiles are not production controls.

Approved CDO YAML is owned by the separate
`cdo-semantic-governance/contracts/` repository on `main`.
Unmerged drafts and UI canvas state are not authoritative contracts.
Changes to a released contract must use a new version and pass governance
review. Preserve existing YAML property names and versioned references.

## Source organization

- `src/main.jsx`: React entry point only.
- `src/App.jsx`: CDO workspace orchestration.
- `src/features/auth/`: demo login/role gateway only.
- `src/features/team/`: team workspaces, dbt model editor and staging UI.
- `src/features/connections/`: integration and team-lead setup UI.
- `src/features/canvas/`: CDO graph and lineage.
- `src/features/editor/`: contract form and live YAML.
- `src/features/composition/`: enterprise composition editor.
- `src/features/explorer/`: approved contract navigation.
- `src/features/layout/`: signed-in shared header.
- `src/domain/contracts/`: pure contract model and validation.
- `src/domain/semantics/`: pure team semantic model logic.
- `src/services/`: external providers, backend calls and cache adapters.
- `server/`: Python loopback API, dbt Core validation and connections.
- `docs/`: current architecture; older notes under `docs/archive/`.

React components use PascalCase JSX and matching CSS; business helpers
use camelCase JS; Python modules use snake_case. Colocate `*.test.js`
and `test_*.py`. Use LF, UTF-8 and the checked-in `.editorconfig`.

Avoid building a second implementation of logic already in a domain module.
Keep external network access inside services/backend and configuration
outside application business logic. Do not import UI into domain logic.

## Change/verification discipline

1. Create a review branch. Avoid mass format changes mixed with behavior edits.
2. Run `npm ci && npm run check`.
3. Run `npm run test:api` in a Python 3.12 environment with
   `server/requirements.txt` installed.
4. Review the generated GitHub CI results and inspect UI changes in a browser.
5. Document security limits and dependencies in the PR. Do not merge
   automatically; preserve a clear review boundary.
6. Never commit credentials, production data, or local `.portal/` artifacts.

Structural/name checks are in `scripts/check-structure.mjs`. If a filename
or directory must change, update every import, tests, documentation and
backend/CI reference in the same PR.

See `docs/architecture.md`, `docs/production-readiness.md`, and
`SECURITY.md` for current capabilities and release blockers.
