import test from 'node:test'
import assert from 'node:assert/strict'
import { createEmptyTeamModel, chooseContract, buildTeamModelDocument, toTeamModelYaml } from './teamModelAuthoring.js'
import { importTeamModelYaml } from './teamModelYamlImport.js'
import { initialContracts } from '../contracts/contractFixtures.test-data.js'

const sources=['stg_team_a_positions']
function sample() {
  let d=createEmptyTeamModel('team-a')
  d.sourceModel='stg_demo_positions'
  d.sourceSql="select 1 as position_id"
  d.semanticName='demo_semantics'
  d.description='Demo position model'
  d=chooseContract(d,'cdo.position@1',initialContracts)
  d.attributes=d.attributes.map(a=>({
    ...a, selected:true,
    semanticType:a.name==='position_id'?'primary':a.name==='report_date'?'time':a.name==='instrument_code'?'foreign':'none',
    entityName:a.name==='instrument_code'?'instrument':'',
    granularity:'day',
  }))
  d.inheritedMetrics=d.inheritedMetrics.map(m=>({...m,selected:true,alias:'demo_profit_loss'}))
  d.aggTimeDimension='report_date'
  d.columns=[{name:'mtm',data_type:'numeric',description:'Mark to market',semanticType:'none'}]
  d.metrics=[{name:'demo_mtm',agg:'sum',expr:'mtm',description:'Total MTM'}]
  return d
}
const generated=d=>toTeamModelYaml(buildTeamModelDocument(d,'team-a',initialContracts,sources))

test('generated YAML pasted back to editor populates every supported field',()=>{
  const d=sample()
  const parsed=importTeamModelYaml(generated(d),'team-a',initialContracts,sources,d)
  assert.equal(parsed.semanticName,d.semanticName)
  assert.equal(parsed.sourceModel,d.sourceModel)
  assert.equal(parsed.description,d.description)
  assert.equal(parsed.contract,'cdo.position@1')
  assert.equal(parsed.aggTimeDimension,'report_date')
  assert.equal(parsed.attributes.find(x=>x.name==='instrument_code').entityName,'instrument')
  assert.equal(parsed.columns[0].name,'mtm')
  assert.equal(parsed.metrics[0].expr,'mtm')
  assert.equal(parsed.sourceSql,d.sourceSql)
  assert.deepEqual(buildTeamModelDocument(parsed,'team-a',initialContracts,sources),buildTeamModelDocument(d,'team-a',initialContracts,sources))
})

test('editing YAML model identity, metrics and columns changes the form draft',()=>{
  const d=sample()
  const text=generated(d)
    .replace('name: demo_semantics','name: renamed_semantics')
    .replace('name: demo_mtm','name: new_total_mtm')
    .replace('description: Mark to market','description: Adjusted valuation')
  const parsed=importTeamModelYaml(text,'team-a',initialContracts,sources,d)
  assert.equal(parsed.semanticName,'renamed_semantics')
  assert.equal(parsed.metrics[0].name,'new_total_mtm')
  assert.equal(parsed.columns[0].description,'Adjusted valuation')
})

test('pasted semantic YAML can populate form before writing staging SQL',()=>{
  const d=sample()
  const pasted=importTeamModelYaml(generated(d),'team-a',initialContracts,sources,{...d,sourceSql:''})
  assert.equal(pasted.sourceSql,'')
  assert.equal(pasted.semanticName,'demo_semantics')
})

test('existing source model name selects existing-source mode',()=>{
  const d=sample()
  d.sourceModel='stg_team_a_positions'
  d.sourceMode='existing'
  const imported=importTeamModelYaml(generated(d),'team-a',initialContracts,sources,createEmptyTeamModel('team-a'))
  assert.equal(imported.sourceMode,'existing')
})

test('invalid YAML or unsupported settings never silently lose content',()=>{
  const d=sample()
  assert.throws(()=>importTeamModelYaml('version: [','team-a',initialContracts,sources,d),/YAML syntax/)
  assert.throws(()=>importTeamModelYaml(generated(d)+'\nextra_setting: true','team-a',initialContracts,sources,d),/cannot represent/)
  assert.throws(()=>importTeamModelYaml(generated(d).replace('cdo.position','unknown.contract'),'team-a',initialContracts,sources,d),/not available/)
  assert.throws(()=>importTeamModelYaml(generated(d).replace('type: foreign','type: primary\n      dimension:\n        type: categorical'),'team-a',initialContracts,sources,d))
})
