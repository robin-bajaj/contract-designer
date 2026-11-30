import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const read=path=>readFileSync(fileURLToPath(new URL(path,import.meta.url)),'utf8')
const editor=read('./TeamModelEditor.jsx')
const css=read('./TeamModelEditor.css')

test('Team authoring has separate form and two-way YAML editor',()=>{
  assert.match(editor,/className="team-editor-form team-editor-split-layout"/)
  assert.match(editor,/className="team-editor-fields"/)
  assert.match(editor,/<\/div>\s*<aside className="team-yaml-preview"/)
  assert.match(editor,/aria-label="Editable dbt YAML content"/)
  assert.match(editor,/onChange=\{e=>editYaml\(e.target.value\)\}/)
  assert.match(editor,/importTeamModelYaml\(text,role,contracts,sourceModels,draft\)/)
  assert.match(editor,/generated=useMemo\(/)
  assert.match(editor,/buildTeamModelDocument\(draft,role,contracts,sourceModels\)/)
})

test('YAML editor keeps copy/download and blocks invalid YAML publication',()=>{
  assert.match(editor,/navigator\.clipboard\?\.writeText\(currentYaml\)/)
  assert.match(editor,/downloadYaml\(\x60\$\{draft\.semanticName\}\.yml\x60,currentYaml\)/)
  assert.match(editor,/disabled=\{!yamlReady\|\|publishing/)
  assert.match(editor,/yamlError/)
})

test('YAML column stays sticky and scrollable on desktop',()=>{
  assert.match(css,/@media\(min-width:1320px\)/)
  assert.match(css,/grid-template-columns:minmax\(0,1\.45fr\) minmax\(370px,0\.95fr\)/)
  assert.match(css,/position:sticky/)
  assert.match(css,/\.team-yaml-editor-input/)
  assert.match(css,/height:min\(68dvh,690px\)/)
})

test('team editing UI retains compact controls',()=>{
  assert.match(css,/\.team-editor\{padding:20px 22px 48px\}/)
  assert.match(css,/\.team-editor-fields>section\{padding:16px 18px/)
  assert.match(css,/min-height:34px/)
})
