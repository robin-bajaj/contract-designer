# Frontend (React + Vite)

This directory contains the UI only. Its own \`package.json\`,
\`package-lock.json\`, \`index.html\` and \`vite.config.js\` belong here.

## Install and run

Use Node.js 22. From \`frontend/\`:

\`\`\`sh
npm ci
npm run dev
\`\`\`

Vite listens on \`127.0.0.1:5173\` and proxies \`/api\` to the separate Python
service at \`127.0.0.1:8765\`. Start the backend separately using
[backend instructions](../backend/README.md).

## Checks

\`\`\`sh
npm test
npm run build
npm run lint:structure
\`\`\`

Tests are colocated with the modules they cover under \`src/\`.
\`npm run lint:structure\` invokes the repository-wide naming/path checker.

## Conventions

- \`src/features/\`: UI organized by business feature; component filenames
  use PascalCase.jsx.
- \`src/domain/\`: pure contract/semantic rules; no network or React imports.
- \`src/services/\`: GitHub, portal, caching and validation API boundaries.
- \`*.test.js\`: colocated unit and source-based regression tests.

The demo role picker is not corporate authentication. Browser-originated
GitHub writes remain prototype behavior only.
