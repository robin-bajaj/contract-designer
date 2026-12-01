# Backend (Python)

This directory contains an importable Python package, \`portal_api/\`, and a
separate \`tests/\` directory. Do not put Python modules under the React source
tree or reintroduce a root \`server/\` package.

## Install and run

Use Python 3.12. From \`backend/\`:

\`\`\`sh
python3 -m venv .venv
# Activate the virtual environment for your platform.
python3 -m pip install -r requirements.txt
python3 -m portal_api.fast_validate
\`\`\`

The local API listens on \`127.0.0.1:8765\`. The frontend is started
independently from \`frontend/\`. Avoid exposing this development backend
to a shared network: dbt/Jinja execution is not sandboxed.

The optional database/API connection state is stored under \`.portal/\`
relative to the backend working directory by default (ignored by Git).
Use \`PORTAL_DB_PATH\` to override its location. Never check in secrets.

## Tests

From \`backend/\`:

\`\`\`sh
python3 -m unittest discover -s tests -p 'test_*.py'
\`\`\`

Tests import \`portal_api\` modules and can mock external Git/dbt calls.
Some integration smoke tests require dbt Core from \`requirements.txt\`.

## Naming and ownership

- \`portal_api/*.py\`: snake_case source modules.
- \`tests/test_*.py\`: Python unittest modules, separate from production code.
- \`requirements.txt\`: current Python dependency constraints.
- \`pyproject.toml\`: Python package metadata.

\`portal_api.fast_validate\` is the **existing** HTTP entry point. It still
mixes routing and validation orchestration; moving it inside a well-named
package does not make it production-safe. Future work will split request
handling, validation services and isolated background workers.
