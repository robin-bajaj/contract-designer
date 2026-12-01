import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = path => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8')
const team = read('./TeamWorkspace.jsx')
const frame = read('./TeamWorkspaceFrame.jsx')
const tree = read('./ProjectFileTree.jsx')
const css = read('./TeamWorkspace.css')
const gateway = read('../auth/RoleGateway.jsx')
const roles = read('../auth/roles.js')

test('Team A, Team C, and registered teams share the same CDO-style sidebar frame', () => {
  assert.match(gateway, /<TeamWorkspace role=\{role\} roleOptions=\{roleOptions\}/)
  assert.match(team, /const frame = content => <TeamWorkspaceFrame/)
  assert.match(team, /roleLabel=\{workspace\.label\}/)
  assert.match(roles, /TEAM_A: 'team-a'/)
  assert.match(roles, /TEAM_C: 'team-c'/)
  assert.match(frame, /team-workspace-shell/)
  assert.match(frame, /sidebar team-workspace-sidebar/)
  assert.match(frame, /className="main-content team-main-content"/)
  assert.match(css, /\.team-workspace-shell\{/)
})

test('sidebar keeps the project explorer and connection action without duplicate semantic model list', () => {
  assert.match(frame, /Connected dbt Project/)
  assert.doesNotMatch(frame, /Semantic Models/)
  assert.match(frame, /<ProjectFileTree paths=\{files\} activePath=\{openedPath\}/)
  assert.match(frame, /onClick=\{onManageConnections\}/)
  assert.match(frame, /onClick=\{onShowProject\}/)
  assert.match(team, /onShowProject=\{\(\) =>/)
  assert.match(frame, /aria-label=\{collapsed \? 'Expand team sidebar'/)
  assert.doesNotMatch(frame, /semanticFiles\.map\(path =>/)
  assert.match(tree, /aria-current=\{activePath === file\.path \? "page"/)
  assert.match(css, /dbt-tree-file\.selected/)
})

test('editing, connection management and read-only file browsing retain their workflows', () => {
  assert.match(team, /if \(connecting\) return frame\(<ProjectConnectionsAdmin/)
  assert.match(team, /if \(creating\) return frame\(<TeamModelEditor/)
  assert.match(team, /return frame\(<div className="team-dashboard">/)
  assert.match(team, /teamConnectedModels\(role\)/)
  assert.match(team, /teamConnectedFile\(role,path\)/)
  assert.match(team, /listPortalModels\(role\)/)
  assert.match(team, /onClick=\{createModel\}/)
  assert.doesNotMatch(team, /<div className="dbt-studio-layout">/)
  assert.match(team, /Repository files are read-only/)
  assert.match(css, /\.team-main-content \.team-editor/)
})
