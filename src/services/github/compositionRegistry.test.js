import test from 'node:test'
import assert from 'node:assert/strict'
import { discoverModels, eligibleMetric, validateComposition, selectionYaml, parseSelectionYaml, compositionPath, publishCompositionPR, CORE_ATTRIBUTES } from './compositionRegistry.js'
import yaml from 'js-yaml'

const definitions = [{
  path: 'models/semantic_models/team_a/team_a_semantics.yml',
  text: yaml.dump({ version: 2, models: [{
    name: 'stg_team_a_positions', config: { group: 'lob_team_a' },
    semantic_model: { enabled: true, name: 'team_a_equity_positions' },
    columns: [
      { name: 'position_id', data_type: 'text' }, { name: 'report_date', data_type: 'date', dimension: { type: 'time' } },
      { name: 'profit_loss', data_type: 'numeric' }, { name: 'mtm', data_type: 'numeric' },
    ],
    metrics: [
      { name: 'equity_profit_loss', type: 'simple', agg: 'sum', expr: 'profit_loss' },
      { name: 'equity_total_mtm', type: 'simple', agg: 'sum', expr: 'mtm' },
      { name: 'bad_metric', type: 'derived', expr: 'mtm' },
    ],
  }] }),
}]

function selection() {
  return { name: 'cdo_enterprise_positions', contract: { name: 'cdo.position', version: 1 },
    sources: [{ semantic_model: 'team_a_equity_positions', source_team: 'TEAM_A', include: {
      attributes: [...CORE_ATTRIBUTES, 'mtm'], metrics: ['equity_total_mtm'],
    }}], enterprise_metrics: ['cdo_total_profit_loss'] }
}

test('discovers only valid native semantic models and supported metrics', () => {
  const models = discoverModels(definitions)
  assert.equal(models.length, 1)
  assert.deepEqual(models[0].metrics.map(m => m.name), ['equity_profit_loss', 'equity_total_mtm'])
  const authored = yaml.load(definitions[0].text)
  authored.models[0].config.meta = { uses: { name: 'cdo.position', version: 1 } }
  assert.equal(discoverModels([{ ...definitions[0], text: yaml.dump(authored) }]).length, 0)
})

test('valid selection serializes to governance composer YAML', () => {
  const models = discoverModels(definitions)
  assert.deepEqual(validateComposition(selection(), models), [])
  assert.deepEqual(yaml.load(selectionYaml(selection())), selection())
})

test('missing mandatory attributes and unsupported metric references are rejected', () => {
  const models = discoverModels(definitions)
  const invalid = selection()
  invalid.sources[0].include.attributes = ['position_id']
  assert.ok(validateComposition(invalid, models).some(e => e.includes('report_date')))
  assert.ok(validateComposition(invalid, models).some(e => e.includes('required field excluded')))
})

test('source team labels must be unique across selected models', () => {
  const models = discoverModels(definitions)
  const invalid = selection()
  invalid.sources.push({ ...invalid.sources[0] })
  assert.ok(validateComposition(invalid, models).some(e => e.includes('labels must be unique')))
})


test('two-way composition YAML edits round trip without changing the schema or model selections', () => {
  const source = selection()
  const parsed = parseSelectionYaml(selectionYaml(source))
  assert.deepEqual(parsed, source)
  parsed.sources[0].source_team = 'EQUITY'
  parsed.enterprise_metrics = ['cdo_position_row_count']
  assert.deepEqual(yaml.load(selectionYaml(parsed)), parsed)
  assert.deepEqual(validateComposition(parsed, discoverModels(definitions)), [])
})

test('composition YAML parser preserves field order and rejects unknown or malformed properties', () => {
  const selected = selection()
  const parsed = parseSelectionYaml(selectionYaml(selected))
  assert.deepEqual(Object.keys(parsed), ['name', 'contract', 'sources', 'enterprise_metrics'])
  assert.deepEqual(Object.keys(parsed.sources[0]), ['semantic_model', 'source_team', 'include'])
  assert.throws(() => parseSelectionYaml('name: ['), /YAMLException|unexpected|missed|end of the stream/i)
  assert.throws(() => parseSelectionYaml(yaml.dump({...selected, made_up: true})), /requires name, contract/)
  assert.throws(() => parseSelectionYaml(yaml.dump({...selected, sources: [{
    ...selected.sources[0], include: {attributes: 'position_id', metrics: []},
  }]})), /Each source requires/)
  assert.throws(() => parseSelectionYaml(yaml.dump({...selected, enterprise_metrics: [123]})), /requires name, contract/)
})

test('composition YAML selection validation enforces pinned contract and required fields', () => {
  const models = discoverModels(definitions)
  const changedContract = parseSelectionYaml(selectionYaml({
    ...selection(), contract: {name: 'cdo.another', version: 1},
  }))
  assert.ok(validateComposition(changedContract, models).some(e => e.includes('Unsupported enterprise Position contract')))
  const missingCore = parseSelectionYaml(selectionYaml({
    ...selection(), sources: selection().sources.map(src => ({
      ...src, include: {...src.include, attributes: ['mtm']},
    })),
  }))
  assert.ok(validateComposition(missingCore, models).some(e => e.includes('must include')))
})


test('new named Position compositions retain the supported contract and a separate file path', () => {
  const models = discoverModels(definitions)
  const draft = {...selection(), name:'cdo_position_risk'}
  assert.deepEqual(validateComposition(draft, models), [])
  assert.equal(compositionPath(draft), 'compositions/cdo_position_risk.yml')
  assert.equal(compositionPath(selection()), 'compositions/cdo_position_v1.yml')
  assert.ok(validateComposition({...draft, name:'bad-name'}, models).some(e => e.includes('Name must')))
  assert.ok(validateComposition({...draft, contract:{name:'cdo.other',version:1}}, models).some(e => e.includes('Only cdo.position')))
})

test('new composition PR writes a distinct YAML file without overwriting the default composition', async () => {
  const draft = {...selection(), name:'cdo_position_risk'}
  const seen = []
  const fetchImpl = async (url, opts = {}) => {
    const body = opts.body ? JSON.parse(opts.body) : null
    seen.push({url, method:opts.method || 'GET', body})
    if (url.endsWith('/git/ref/heads/main')) return {ok:true, status:200, json: async()=>({object:{sha:'commit-sha'}})}
    if (url.includes('/contents/compositions/cdo_position_risk.yml?ref=main'))
      return {ok:false,status:404,json:async()=>({message:'Not Found'})}
    if (url.endsWith('/git/refs')) return {ok:true,status:201,json:async()=>({})}
    if (url.endsWith('/contents/compositions/cdo_position_risk.yml'))
      return {ok:true,status:201,json:async()=>({})}
    if (url.endsWith('/pulls')) return {ok:true,status:201,json:async()=>({html_url:'https://github.com/example/pull/1',number:1})}
    throw Error('Unexpected GitHub call: '+url)
  }
  const result = await publishCompositionPR({
    selection:draft, models:discoverModels(definitions), token:'example-token', fetchImpl,
  })
  assert.equal(result.path,'compositions/cdo_position_risk.yml')
  const write = seen.find(x=>x.method==='PUT')
  assert.equal(write.url.endsWith('/contents/compositions/cdo_position_risk.yml'),true)
  assert.equal(Object.hasOwn(write.body,'sha'),false)
  assert.equal(seen.some(x=>x.url.endsWith('/contents/compositions/cdo_position_v1.yml')),false)
})

test('creating a name already present on main refuses to overwrite it', async () => {
  const draft = {...selection(), name:'cdo_position_risk'}
  const fetchImpl = async url => {
    if (url.endsWith('/git/ref/heads/main')) return {ok:true,status:200,json:async()=>({object:{sha:'sha'}})}
    if (url.endsWith('/contents/compositions/cdo_position_risk.yml?ref=main'))
      return {ok:true,status:200,json:async()=>({sha:'existing-sha'})}
    throw Error('Must not attempt to write an existing named composition')
  }
  await assert.rejects(
    publishCompositionPR({selection:draft,models:discoverModels(definitions),token:'test',fetchImpl}),
    /already exists/,
  )
})
