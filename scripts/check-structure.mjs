#!/usr/bin/env node
/**
 * Dependency-free repository structure check.
 *
 * Enforces naming, case-safe paths, and resolvable relative JS/CSS imports.
 * This is deliberately NOT a JS/Python security scanner, formatter or typecheck.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const errors = []
const ignoredDirs = new Set([
  '.git', '.venv', '.portal', '.pytest_cache', '.mypy_cache', '.ruff_cache',
  'node_modules', 'dist', 'coverage', '__pycache__',
])
const files = []
function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      if (!ignoredDirs.has(entry.name)) walk(absolute)
    } else if (entry.isFile()) {
      files.push(path.relative(root, absolute).split(path.sep).join('/'))
    }
  }
}
walk(root)

const paths = new Set(files)
const required = ['frontend/index.html', 'frontend/package.json', 'frontend/package-lock.json', 'frontend/src/main.jsx', 'backend/portal_api/__init__.py', 'backend/portal_api/fast_validate.py', 'backend/requirements.txt']
for (const filename of required) if (!paths.has(filename)) errors.push('Required project file missing: ' + filename)
for (const filename of ['package.json','src/main.jsx','server/fast_validate.py']) if (paths.has(filename)) errors.push('Legacy root location must not exist: ' + filename)
const byCase = new Map()
for (const filename of files) {
  const key = filename.toLowerCase()
  if (byCase.has(key) && byCase.get(key) !== filename) {
    errors.push('Case-colliding paths: ' + byCase.get(key) + ' and ' + filename)
  }
  byCase.set(key, filename)
}

for (const filename of files) {
  const basename = path.posix.basename(filename)
  const segments = filename.split('/')
  if (filename.startsWith('frontend/src/')) {
    const directories = segments.slice(2, -1)
    for (const directory of directories) {
      if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(directory)) {
        errors.push(filename + ': directory must use lower-case kebab-case (' + directory + ')')
      }
    }
    if (basename.endsWith('.jsx') && filename !== 'frontend/src/main.jsx' &&
        !/^[A-Z][A-Za-z0-9]*\.jsx$/.test(basename)) {
      errors.push(filename + ': React component filenames must use PascalCase.jsx')
    }
    if (basename.endsWith('.js') &&
        !/^[A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z][A-Za-z0-9-]*)*\.js$/.test(basename)) {
      errors.push(filename + ': JS module/test filenames must use camelCase or PascalCase')
    }
    if (basename.endsWith('.css') &&
        !/^[A-Za-z][A-Za-z0-9]*\.css$/.test(basename)) {
      errors.push(filename + ': CSS filenames must use camelCase or PascalCase')
    }
    const misplacedTeamFeature = /^src\/features\/auth\/(?:Team|ProjectConnections|DatabaseConnection|LiveStaging|ProjectFileTree)/.test(filename)
    if (misplacedTeamFeature) errors.push(filename + ': team/connections code does not belong in auth/')
  }
  if ((filename.startsWith('backend/portal_api/') || filename.startsWith('backend/tests/')) && basename.endsWith('.py') &&
      basename !== '__init__.py' && !/^[a-z][a-z0-9]*(?:_[a-z0-9]+)*\.py$/.test(basename)) {
    errors.push(filename + ': Python modules must use snake_case.py')
  }
  if (filename.startsWith('docs/') && basename.endsWith('.md') &&
      !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*\.md$/.test(basename)) {
    errors.push(filename + ': documentation filenames must use kebab-case.md')
  }

  if (!filename.startsWith('frontend/src/') || !/\.(?:jsx?|css)$/.test(filename)) continue
  const source = fs.readFileSync(path.join(root, filename), 'utf8')
  const imports = [
    ...source.matchAll(/\b(?:from|import)\s*['"](\.{1,2}\/[^'"]+)['"]/g),
    ...source.matchAll(/\bnew URL\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*,\s*import\.meta\.url/g),
    ...source.matchAll(/\bread\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g),
  ]
  for (const match of imports) {
    const relative = match[1].split('?')[0]
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(filename), relative))
    const candidates = [resolved, resolved + '.js', resolved + '.jsx', resolved + '.css',
      resolved + '/index.js', resolved + '/index.jsx']
    if (!candidates.some(target => paths.has(target))) {
      errors.push(filename + ': relative import not found: ' + relative)
    }
  }
}

if (errors.length) {
  console.error('Repository structure check failed (' + errors.length + '):')
  for (const error of errors) console.error(' - ' + error)
  process.exitCode = 1
} else {
  console.log('Repository structure check passed (' + files.length +
    ' files; naming, path casing, and relative imports).')
}
