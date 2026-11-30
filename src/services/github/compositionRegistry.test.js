import test from 'node:test'
import assert from 'node:assert/strict'
import { discoverModels, eligibleMetric, validateComposition, selectionYaml, CORE_ATTRIBUTES } from './compositionRegistry.js'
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
