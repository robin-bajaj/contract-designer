import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const read=path=>readFileSync(fileURLToPath(new URL(path,import.meta.url)),'utf8')
const editor=read('./ContractEditor.jsx')
const css=read('../../styles.css')
const app=read('../../App.jsx')

test('CDO YAML stays live and is rendered beside rather than inside the contract form',()=>{
  assert.match(editor,/className=\{`editor-split-layout \$\{showYaml \? 'has-yaml' : ''\}\`\}/)
  assert.match(editor,/<div className="editor-panel">/)
  assert.match(editor,/<\/div>\s*\{showYaml && <aside className="yaml-preview yaml-side-panel"/)
  assert.match(editor,/className="cdo-yaml-editor"/)
  assert.match(editor,/onChange=\{e => editYaml\(e.target.value\)\}/)
  assert.match(editor,/ref=\{yamlRef\}/)
  assert.match(app,/const selectedYaml = active \? toYaml\(active\) : ''/)
})

test('sticky desktop panel scrolls YAML independently, and narrow workspace stacks',()=>{
  assert.match(css,/@container \(min-width: 1040px\)/)
  assert.match(css,/\.editor-split-layout\.has-yaml\{/)
  assert.match(css,/grid-template-columns:minmax\(0,1\.5fr\) minmax\(360px,0\.95fr\)/)
  assert.match(css,/position:sticky/)
  assert.match(css,/\.editor-split-layout\.has-yaml>\.yaml-side-panel pre\{/)
  assert.match(css,/overflow:auto/)
  assert.match(css,/\.main-content\{container-type:inline-size\}/)
})

test('CDO editor consolidates YAML actions in preview header',()=>{
  assert.match(editor,/className="editor-actions"><button className="outline" onClick=\{onBack\}/)
  assert.doesNotMatch(editor,/>View YAML<\/button>/)
  assert.doesNotMatch(editor,/> Export YAML<\/button>/)
  assert.match(editor,/aria-label="Hide YAML preview"/)
  assert.match(editor,/ClipboardCopy size=\{15\}/)
  assert.match(editor,/Export Contract YAML/)
  assert.match(editor,/Copy YAML/)
  assert.match(editor,/copyState === 'copied' \? 'Copied!' /)
  assert.match(editor,/navigator.clipboard.writeText\(yamlText\)/)
  assert.match(css,/@keyframes yaml-copy-pop/)
})

test('CDO authoring form uses compact controls without affecting the canvas',()=>{
  assert.match(css,/\.main-content:has\(\.editor-split-layout\)\{padding:18px 22px 42px\}/)
  assert.match(css,/\.editor-split-layout \.editor-intro \.eyebrow/)
  assert.match(css,/font-size:18px/)
  assert.match(css,/\.editor-split-layout \.table-scroll input/)
  assert.match(css,/height:33px/)
  assert.match(css,/height:min\(68dvh,690px\)/)
  assert.ok(editor.includes('placeholder="Optional business purpose (description in YAML)"'))
  assert.match(editor,/Inherited contracts use a strict name, version, uses and include schema/)
})

test('derived metric controls fit inside their table cells rather than overlapping description',()=>{
  assert.match(css,/\.editor-split-layout \.metric-table \.derived-metric-fields\{min-width:0;width:100%/)
  assert.match(css,/\.editor-split-layout \.metric-table \.derived-metric-fields input,/)
  assert.match(css,/\.editor-split-layout \.metric-table table\{min-width:1100px\}/)
  assert.match(editor,/Expression \/ attribute/)
  assert.match(editor,/Aggregation \/ inputs/)
})

test('metric editor offers derived formula metric insertion without redundant input heading',()=>{
  assert.match(editor,/Insert metric into formula/)
  assert.match(editor,/aria-label=\{`Metric \$\{i\+1\} insert input metric\`\}/)
  assert.doesNotMatch(editor,/<label>Input metrics/)
  assert.match(css,/\.editor-split-layout \.metric-table\{container-type:inline-size;overflow:visible\}/)
  assert.match(css,/@container \(max-width:750px\)/)
})

test('form labels and metric field order match the emitted YAML order', () => {
  assert.ok(editor.includes('<label>Name<input value={active.name}'))
  assert.ok(editor.includes('<label>Version<input type="number"'))
  assert.ok(editor.includes('<th>Name</th><th>Data type</th><th>Description</th>'))
  assert.ok(editor.includes('<th>Name</th><th>Type</th><th>Description</th><th>Expression / attribute</th><th>Aggregation / inputs</th>'))
  const metricRow = editor.slice(editor.indexOf('<div className="table-scroll metric-table">'))
  assert.ok(metricRow.indexOf('<td data-label="Description">') < metricRow.indexOf('<td data-label="Expression / attribute">'))
  assert.ok(metricRow.indexOf('<td data-label="Expression / attribute">') < metricRow.indexOf('<td data-label="Aggregation / inputs">'))
  assert.ok(editor.includes('!active.uses && <label className="full-field">Description'))
})
