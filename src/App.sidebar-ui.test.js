import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = path => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8')
const app = read('./App.jsx')
const css = read('./styles.css')

test('CDO explorer has a single compact library heading and count', () => {
  assert.match(app, /className="sidebar-library-head"/)
  assert.match(app, /className="sidebar-count">\{contracts\.length\}/)
  assert.doesNotMatch(app, /<div className="folder-label">/)
  assert.match(css, /\.sidebar-library-head\{/)
})
test('search, GitHub sync, YAML import and composition remain actionable', () => {
  assert.match(app, /aria-label="Search contracts"/)
  assert.match(app, /aria-label="Clear search" onClick=\{\(\) => setSearch\(''\)\}/)
  assert.match(app, /aria-label="Refresh contracts from GitHub"/)
  assert.match(app, /onClick=\{\(\) => syncGitHub\(githubToken\)\}/)
  assert.match(app, /setView\('composition'\)/)
  assert.match(app, /importRef\.current\?\.click\(\)/)
})
test('long catalog scrolls and obsolete help is removed', () => {
  assert.match(css, /\.sidebar-tree-region\{min-height:0;overflow-y:auto/)
  assert.doesNotMatch(app, /<details className="sidebar-help">/)
  assert.doesNotMatch(app, /About this library/)
})
