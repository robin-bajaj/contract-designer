import yaml from 'js-yaml'
import {
  createEmptyTeamModel, chooseContract, availableContracts,
  validateTeamDraft, buildTeamModelDocument,
} from './teamModelAuthoring.js'

const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const asArray = value => value == null ? [] : value
const clean = value => {
  if (Array.isArray(value)) return value.map(clean)
  if (plain(value)) return Object.fromEntries(
    Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b))
      .map(([k,v])=>[k,clean(v)]))
  return value
}
const fail = message => { throw Error(message) }

function annotation(item, context) {
  if (!plain(item)) fail(`${context} must be a YAML object.`)
  if (item.entity && item.dimension) fail(`${context} cannot be both an entity and a dimension.`)
  if (item.entity) {
    const type=item.entity.type
    if (!['primary','foreign'].includes(type)) fail(`${context}: entity must be primary or foreign.`)
    return {semanticType:type,entityName:item.entity.name||''}
  }
  if (item.dimension) {
    if (item.dimension.type==='time') return {semanticType:'time',granularity:item.granularity||'day'}
    if (item.dimension.type==='categorical') return {semanticType:'categorical'}
    fail(`${context}: unsupported dimension type.`)
  }
  if (item.granularity) fail(`${context}: granularity requires a time dimension.`)
  return {semanticType:'none'}
}

/**
 * Import the subset of authored dbt semantic YAML represented by the form.
 * Never silently discard unknown YAML keys: a lossless semantic round-trip
 * protects a developer's changes from disappearing when editing form fields.
 */
export function importTeamModelYaml(text, role, registry, sourceModels, currentDraft) {
  let doc
  try { doc=yaml.load(text,{json:false}) }
  catch (error) { throw Error(`YAML syntax: ${error.reason || error.message}`) }
  if (!plain(doc) || doc.version!==2 || !Array.isArray(doc.models) || doc.models.length!==1 || !plain(doc.models[0]))
    fail('YAML must contain version: 2 and exactly one model in models.')
  const model=doc.models[0]
  if (!plain(model.semantic_model) || model.semantic_model.enabled!==true || typeof model.semantic_model.name!=='string')
    fail('The model must have semantic_model.enabled: true and semantic_model.name.')
  if (!plain(model.config) || model.config.contract?.enforced!==true)
    fail('The model must include config.contract.enforced: true.')
  const draft={...createEmptyTeamModel(role),...currentDraft,
    sourceModel:model.name||'',
    semanticName:model.semantic_model.name,
    description:model.description||'',
    group:model.config.group || createEmptyTeamModel(role).group,
    columns:[],metrics:[],attributes:[],inheritedMetrics:[],contract:'',
    aggTimeDimension:model.agg_time_dimension||'',
  }
  // Staging SQL is a separate .sql file, never embedded in properties YAML.
  // Preserve its current text and whether it came from GitHub.
  draft.sourceMode=sourceModels.includes(draft.sourceModel) ? 'existing' : 'new'
  const meta=model.config.meta
  if (meta != null) {
    if (!plain(meta) || !plain(meta.uses) || !plain(meta.include))
      fail('CDO metadata requires config.meta.uses and config.meta.include.')
    const match=availableContracts(registry).find(c=>c.name===meta.uses.name&&c.version===Number(meta.uses.version))
    if (!match) fail(`CDO contract ${meta.uses.name || '(missing)'} v${meta.uses.version || '?'} is not available in the portal.`)
    const initial=chooseContract(draft,match.key,registry)
    draft.contract=initial.contract
    const selectedAttrs=asArray(meta.include.attributes)
    const selectedMetrics=asArray(meta.include.metrics)
    if (!Array.isArray(selectedAttrs)||!Array.isArray(selectedMetrics))
      fail('CDO include.attributes and include.metrics must be lists.')
    const names=new Set()
    draft.attributes=initial.attributes.map(attr=>{
      const selected=selectedAttrs.find(item=>item?.name===attr.name)
      if (!selected) return attr
      if (names.has(attr.name)) fail(`Duplicate inherited attribute ${attr.name}.`)
      names.add(attr.name)
      return {...attr,selected:true,alias:selected.alias||'',...annotation(selected,`Inherited attribute ${attr.name}`)}
    })
    if (selectedAttrs.some(item=>!initial.attributes.some(a=>a.name===item?.name)))
      fail('YAML includes a CDO attribute that is not part of the selected contract.')
    const seenMetrics=new Set()
    draft.inheritedMetrics=initial.inheritedMetrics.map(metric=>{
      const selected=selectedMetrics.find(item=>item?.name===metric.name)
      if (!selected) return metric
      if (seenMetrics.has(metric.name)) fail(`Duplicate inherited metric ${metric.name}.`)
      seenMetrics.add(metric.name)
      return {...metric,selected:true,alias:selected.alias||metric.name}
    })
    if (selectedMetrics.some(item=>!initial.inheritedMetrics.some(m=>m.name===item?.name)))
      fail('YAML includes a CDO metric not found in the selected contract.')
  }
  if (!Array.isArray(asArray(model.columns)) || !Array.isArray(asArray(model.metrics)))
    fail('columns and metrics must be YAML lists.')
  draft.columns=asArray(model.columns).map(column=>({
    name:column?.name||'',data_type:column?.data_type||'numeric',
    description:column?.description||'',...annotation(column,'Column '+(column?.name||'(unnamed)')),
  }))
  draft.metrics=asArray(model.metrics).map(metric=>({
    name:metric?.name||'',agg:metric?.agg||'sum',
    expr:metric?.expr||'',description:metric?.description||'',
  }))
  // SQL lives outside properties YAML. Its absence must not block form import.
  const comparisonDraft={...draft,sourceSql:draft.sourceSql || 'select 1 as placeholder'}
  const issues=validateTeamDraft(comparisonDraft,role,registry,sourceModels)
  if (issues.length) fail(`YAML cannot populate the form: ${issues.join(' ')}`)
  const regenerated=buildTeamModelDocument(comparisonDraft,role,registry,sourceModels)
  if (JSON.stringify(clean(doc))!==JSON.stringify(clean(regenerated)))
    fail('YAML contains fields or settings the form cannot represent. No fields were changed. Remove unsupported keys or use the form-supported YAML format.')
  return draft
}
