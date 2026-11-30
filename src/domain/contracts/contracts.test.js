import test from 'node:test'
import assert from 'node:assert/strict'
import { toContractDocument, validateContract, fromContractDocument } from './contracts.js'
import yaml from 'js-yaml'

test('version-aware validation allows an explicit previous-version parent', () => {
  const parent = { id:'v1', name:'cdo.all', version:1, attributes:[{name:'position_id',data_type:'text'}], metrics:[] }
  const child = { id:'v2', name:'cdo.all', version:2, uses:{name:'cdo.all',version:1}, include:{attributes:['position_id'],metrics:[]}, attributes:[],metrics:[] }
  assert.deepEqual(validateContract(child,[parent,child]),[])
})

test('version-aware validation rejects a genuine cycle', () => {
  const a = { id:'a', name:'cdo.a',version:1,uses:{name:'cdo.b',version:1},include:{attributes:[],metrics:[]},attributes:[],metrics:[] }
  const b = { id:'b', name:'cdo.b',version:1,uses:{name:'cdo.a',version:1},include:{attributes:[],metrics:[]},attributes:[],metrics:[] }
  assert.match(validateContract(a,[a,b]).join(' '),/Circular/)
})

test('version-aware validation does not accept missing pinned parent version', () => {
  const parent = { id:'v2', name:'cdo.all',version:2, attributes:[],metrics:[] }
  const child = { id:'child',name:'cdo.child',version:1,uses:{name:'cdo.all',version:1},include:{attributes:[],metrics:[]},attributes:[],metrics:[] }
  assert.match(validateContract(child,[parent,child]).join(' '),/not found/)
})

test('standalone contract description is included in live YAML and changes with edits', () => {
  const contract = {
    id:'all-v1', name:'cdo.all', version:1,
    description:'Shared business definitions for position and counterparty',
    attributes:[{name:'position_id',data_type:'text',description:'Position identifier'}],
    metrics:[],
  }
  const first = yaml.load(yaml.dump(toContractDocument(contract)))
  assert.equal(first.name,'cdo.all')
  assert.equal(first.description, contract.description)
  assert.equal(first.attributes[0].description,'Position identifier')
  const updated = yaml.load(yaml.dump(toContractDocument({...contract,description:'Updated business meaning'})))
  assert.equal(updated.description,'Updated business meaning')
})

test('child and standalone descriptions appear in live YAML, round-trip and preserve field order', () => {
  const standalone = {name:'cdo.all',version:2,description:'   ',attributes:[],metrics:[]}
  assert.equal(toContractDocument(standalone).description, '   ')
  const child = {
    name:'cdo.position',version:1,description:'Business-owned position concept',
    uses:{name:'cdo.all',version:1},include:{attributes:['position_id'],metrics:[]},
    attributes:[],metrics:[],
  }
  const generated = toContractDocument(child)
  assert.deepEqual(Object.keys(generated), ['name','version','description','uses','include'])
  assert.equal(generated.description, 'Business-owned position concept')
  const roundTrip = fromContractDocument(yaml.load(yaml.dump(generated)), 'child-id')
  assert.equal(roundTrip.description, child.description)
  assert.deepEqual(toContractDocument(roundTrip), generated)
  const edited = fromContractDocument({...generated, description:'Revised business meaning'}, 'child-id')
  assert.equal(toContractDocument(edited).description, 'Revised business meaning')
  assert.throws(() => fromContractDocument({...generated,description:9}, 'child-id'), /description must be text/)
})

test('legacy child without description can be loaded and edited with empty description', () => {
  const legacy = { name:'cdo.counterparty',version:1,uses:{name:'cdo.all',version:1},
    include:{attributes:['counterparty_id'],metrics:[]} }
  const loaded = fromContractDocument(legacy, 'child-id')
  assert.equal(loaded.description, '')
  assert.equal(toContractDocument(loaded).description, '')
})

test('editable CDO YAML round trips definitions and rejects unsupported keys', () => {
  const source = {
    name:'cdo.metric_demo',version:1,description:'Demo',
    attributes:[{name:'amount',data_type:'numeric',description:'Amount'}],
    metrics:[
      {name:'total_amount',type:'simple',description:'',agg:'sum',expr:'amount'},
      {name:'double_amount',type:'derived',description:'',expr:'total_amount * 2',input_metrics:[{name:'total_amount'}]},
    ],
  }
  const parsed = fromContractDocument(yaml.load(yaml.dump(source)), 'draft-id')
  assert.equal(parsed.id, 'draft-id')
  assert.deepEqual(toContractDocument(parsed), source)
  assert.deepEqual(validateContract(parsed, []), [])
  assert.throws(() => fromContractDocument({...source, unknown_key:'surprise'}, 'draft-id'), /Unsupported/)
  assert.throws(() => fromContractDocument({...source, metrics:[{name:'x',type:'derived',expr:'total_amount',input_metrics:[{name:'total_amount'}],agg:'sum'}]}, 'id'), /Unsupported metric YAML/)
})

test('derived metrics must reference defined simple metrics', () => {
  const c = {id:'x',name:'cdo.test',version:1,attributes:[{name:'amount',data_type:'numeric'}],
    metrics:[{name:'total',type:'simple',agg:'sum',expr:'amount'},
      {name:'double_total',type:'derived',expr:'total * 2',input_metrics:[{name:'total'}]}]}
  assert.deepEqual(validateContract(c, []), [])
  c.metrics[1].input_metrics = [{name:'missing'}]
  assert.match(validateContract(c, []).join(' '),/missing\/non-simple/)
})

test('contract and metric YAML use the same field order as the form', () => {
  const contract = {name:'cdo.example',version:1,description:'',
    attributes:[{name:'pnl',data_type:'numeric',description:'Profit'}],
    metrics:[{name:'profit',type:'simple',description:'Profit sum',expr:'pnl',agg:'sum'},
      {name:'doubled_profit',type:'derived',description:'Twice profit',expr:'profit * 2',input_metrics:[{name:'profit'}]}]}
  const document = toContractDocument(contract)
  assert.deepEqual(Object.keys(document), ['name','version','description','attributes','metrics'])
  assert.deepEqual(Object.keys(document.attributes[0]), ['name','data_type','description'])
  assert.deepEqual(Object.keys(document.metrics[0]), ['name','type','description','expr','agg'])
  assert.deepEqual(Object.keys(document.metrics[1]), ['name','type','description','expr','input_metrics'])
  assert.equal(document.description, '')
  assert.deepEqual(toContractDocument(fromContractDocument(document,'draft')),document)
})
