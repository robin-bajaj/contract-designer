import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = path => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8')
const ui = read('./CompositionDesigner.jsx')
const app = read('../../App.jsx')
const css = read('../../styles.css')

test('all source attribute checkboxes are editable in Enterprise Composition', () => {
  assert.match(ui, /model\.attributes\.map\(attribute => <label className="check-field"/)
  assert.match(ui, /checked=\{selected\.include\.attributes\.includes\(attribute\.name\)\}/)
  assert.doesNotMatch(ui, /disabled=\{required\}/)
  assert.doesNotMatch(ui, / · required/)
  assert.match(ui, /NULL-padded for that source/)
})

test('Enterprise Compositions has independent navigation in the left panel', () => {
  assert.match(app, /<section className="sidebar-compositions" aria-label="Enterprise compositions">/)
  assert.match(app, /aria-label="Create enterprise composition"/)
  assert.match(app, /aria-label="Refresh compositions"/)
  assert.match(app, /<nav className="sidebar-composition-list" aria-label="Saved enterprise compositions">/)
  assert.match(app, /compositionFiles\.map\(file =>/)
  assert.match(app, /onClick=\{\(\) => openComposition\(file\)\}/)
  assert.match(app, /onCreateHandled=\{\(\) => setCompositionCreateRequest\(0\)\}/)
  assert.match(css, /\.sidebar-composition-list/)
})

test('composition YAML remains read-only and compatible with existing preview controls', () => {
  assert.match(ui, /aria-label="Read-only composition YAML"/)
  assert.match(ui, /Copy YAML/)
  assert.match(ui, /Export Composition YAML/)
  assert.doesNotMatch(ui, /<textarea className="cdo-yaml-editor"/)
})
