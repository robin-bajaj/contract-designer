# Contributing

This is a development POC with a React frontend and a Python backend in
separate directories. See [README](README.md) for start and test commands.

## Structure and naming

| Area | Location | Conventions |
| --- | --- | --- |
| React/Vite | \`frontend/src/\` | PascalCase components; camelCase helpers |
| Frontend dependencies | \`frontend/package.json\` and lockfile | npm, Node 22 |
| Frontend tests | Colocated \`*.test.js\` | npm test from \`frontend/\` |
| Python API | \`backend/portal_api/\` | snake_case modules; package-relative imports |
| Python tests | \`backend/tests/\` | \`test_*.py\`; import \`portal_api\` |
| Python dependencies | \`backend/requirements.txt\` | Python 3.12 |
| Repo-wide checks | \`scripts/\`, \`.github/workflows/\` | Independent of app working directories |

Don't add new application modules at the repo root. Avoid mixing
source-control providers, frontend rendering and dbt execution in the
same business-logic module.

## Before opening a pull request

From the repository root:

\`\`\`sh
node scripts/check-structure.mjs
npm test --prefix frontend
npm run build --prefix frontend
\`\`\`

Install the packages in \`backend/requirements.txt\`, then:

\`\`\`sh
cd backend
python3 -m unittest discover -s tests -p 'test_*.py'
\`\`\`

Visually verify CDO and Team A/C pages when UI code changes. Source-based
layout tests are not end-to-end browser tests. Keep renames in their own
reviewable change where possible and update docs/test paths together.

## Governance and safety

Approved contracts belong in \`cdo-semantic-governance\`. Do not rename
public YAML keys or silently change metric formulas when reorganizing
files. Local-only API, demo roles, browser GitHub tokens, and local secrets
require an enterprise migration and security review before deployment.
Never commit credentials or sensitive datasets. Review
[Security](SECURITY.md) and [Production readiness](docs/production-readiness.md).
