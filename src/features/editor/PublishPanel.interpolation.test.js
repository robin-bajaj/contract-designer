import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const source = readFileSync(fileURLToPath(new URL('./PublishPanel.jsx', import.meta.url)), 'utf8')
test('GitHub publishing labels interpolate JSX values without stray dollar symbols', () => {
  assert.match(source, /\{GOVERNANCE_REPO\} · \{path\}/)
  assert.match(source, /\{isPublishing \? 'Creating PR\.\.\.' : 'Create pull request'\}/)
  assert.match(source, /#\{pullRequest\.number\}/)
  assert.doesNotMatch(source, /\$\{(?:GOVERNANCE_REPO|path|isPublishing|pullRequest)/)
})
