# Repository contribution conventions

## Boundaries

This repo is a local semantic-governance **POC**. The role picker is not SSO
or backend authorization. Avoid claiming production safety or changing
governed contracts as a side effect of UI edits. Approved contract YAML lives
in the separate \`cdo-semantic-governance\` repository; review and version it.

## Language-specific projects

- \`frontend/\` is the React/Vite project with its own \`package.json\`,
  \`package-lock.json\`, \`index.html\`, and \`src/\`.
  - \`frontend/src/features/auth/\`: demonstration login and role gateway.
  - \`frontend/src/features/team/\`: team project and model workspace.
  - \`frontend/src/features/connections/\`: dbt, Git, database configuration UI.
  - \`frontend/src/features/{canvas,composition,editor,explorer,layout}/\`:
    CDO UI and common shell.
  - \`frontend/src/domain/\`: pure contract/semantic rules.
  - \`frontend/src/services/\`: external adapters and local HTTP clients.
- \`backend/\` is the Python project.
  - \`backend/portal_api/\`: importable backend package with relative imports.
  - \`backend/tests/\`: test modules importing \`portal_api\`.
  - \`backend/requirements.txt\`, \`backend/pyproject.toml\`: Python configuration.
- \`scripts/\`, \`docs/\`, \`.github/workflows/\`: repository-wide resources.

Do not create a second root \`src/\` or \`server/\` directory. Keep frontend
and backend dependencies separately declared. React components use
PascalCase; JS helpers camelCase; Python modules snake_case and test_*.py
under tests. Preserve public YAML keys and contract version semantics.

## Commands

From repo root, run:
\`\`\`sh
node scripts/check-structure.mjs
npm test --prefix frontend
npm run build --prefix frontend
\`\`\`

For the Python suite, from \`backend/\`:
\`\`\`sh
python3 -m unittest discover -s tests -p 'test_*.py'
\`\`\`

Start backend from \`backend/\` with \`python3 -m portal_api.fast_validate\`;
start frontend from \`frontend/\` with \`npm run dev\`. The API remains
loopback-only. Run CI and manually inspect UI changes before merging.

## Security and review

Never commit secrets, \`.portal/\` data, warehouse passwords or real client
data. Source transfer into an enterprise system must be authorized.
The backend \`fast_validate.py\` still combines HTTP and validation logic:
a future architecture change should separate routes, validation services
and isolated workers without losing tests.

See \`docs/architecture.md\`, \`docs/production-readiness.md\`, and
\`SECURITY.md\`.
