import yaml from 'js-yaml'

export const COMPOSITION_REPO = 'robin-bajaj/cdo-semantic-governance'
export const COMPOSITION_PATH = 'compositions/cdo_position_v1.yml'
export const MODELS_REPO = 'robin-bajaj/federated-semantic-poc'
export const CORE_ATTRIBUTES = ['position_id', 'report_date', 'profit_loss']
export const ENTERPRISE_METRICS = ['cdo_total_profit_loss', 'cdo_position_row_count']
const ID = /^[A-Za-z_][A-Za-z0-9_]*$/
const FALLBACK = 'generated/production'
export const DEFAULT_COMPOSITION_NAME = 'cdo_enterprise_positions'
export function compositionPath(selection) {
  if (!ID.test(selection?.name || '')) throw Error('Composition Name must be a valid identifier.')
  return selection.name === DEFAULT_COMPOSITION_NAME ? COMPOSITION_PATH : `compositions/${selection.name}.yml`
}

function githubHeaders(token) {
  return { Accept: 'application/vnd.github+json', ...(token?.trim() ? { Authorization: 'Bearer ' + token.trim() } : {}) }
}
async function github(path, token, fetchImpl, options = {}) {
  const res = await fetchImpl('https://api.github.com' + path, {
    ...options, headers: { ...githubHeaders(token), ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Error('GitHub ' + res.status + ': ' + (data.message || 'Request failed'))
  return data
}
function decodeBase64(value) {
  const binary = atob(value.replace(/\s/g, ''))
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}
function encodeBase64(value) {
  const bytes = new TextEncoder().encode(value)
  let result = ''
  for (const b of bytes) result += String.fromCharCode(b)
  return btoa(result)
}

export function eligibleMetric(metric, columns, selectedAttributes = Object.keys(columns)) {
  if (metric?.type !== 'simple' || !['sum', 'count'].includes(metric.agg) ||
      typeof metric.expr !== 'string' || !ID.test(metric.expr) || !selectedAttributes.includes(metric.expr) ||
      ['filter', 'offset_window', 'offset_to_grain', 'non_additive_dimension'].some(key => metric[key] != null)) return false
  return metric.agg !== 'sum' || ['numeric', 'integer', 'bigint'].includes(String(columns[metric.expr]?.data_type || '').toLowerCase())
}

export function discoverModels(files) {
  const seen = new Set()
  return files.flatMap(({ path, text }) => {
    const doc = yaml.load(text)
    return (doc?.models || []).flatMap(node => {
      if (!node?.semantic_model?.enabled || !node.semantic_model.name) return []
      const meta = node?.config?.meta || {}
      if (meta.uses || meta.include || meta.semantic_inheritance) return [] // Not native compiled output.
      const name = node.semantic_model.name
      if (seen.has(name)) throw Error('Duplicate semantic model: ' + name)
      seen.add(name)
      const columns = Object.fromEntries((node.columns || []).map(col => [col.name, col]))
      const metrics = (node.metrics || []).filter(metric => eligibleMetric(metric, columns))
      return [{
        semantic_model: name, source_model: node.name, owner: node?.config?.group || '',
        path, attributes: Object.values(columns), metrics,
        source_team: name.startsWith('team_a_') ? 'TEAM_A' : name.startsWith('team_c_') ? 'TEAM_C' : name.toUpperCase(),
      }]
    })
  })
}

/** Lightweight catalog for the left-hand Enterprise Compositions section. */
export async function listCompositionFiles({ token = '', fetchImpl = fetch } = {}) {
  const directory = await github('/repos/' + COMPOSITION_REPO + '/contents/compositions?ref=main', token, fetchImpl)
  if (!Array.isArray(directory)) throw Error('Expected a directory of composition files.')
  return directory.filter(file => file.type === 'file' &&
      /^compositions\\/[A-Za-z0-9_]+\\.ya?ml$/.test(file.path))
    .map(file => file.path).sort()
}

export async function loadComposition({ token = '', fetchImpl = fetch, repo = MODELS_REPO, ref = FALLBACK, compositionFile = COMPOSITION_PATH } = {}) {
  const tree = await github('/repos/' + repo + '/git/trees/' + encodeURIComponent(ref) + '?recursive=1', token, fetchImpl)
  if (tree.truncated) throw Error('Repository tree is truncated; cannot safely discover all semantic models.')
  const paths = (tree.tree || []).filter(entry => entry.type === 'blob' &&
    /^models\/semantic_models\/.+\.ya?ml$/.test(entry.path)).map(entry => entry.path)
  if (paths.length > 250) throw Error('Too many semantic YAML files to load safely.')
  const documents = await Promise.all(paths.map(async path => {
    const file = await github('/repos/' + repo + '/contents/' + path + '?ref=' + encodeURIComponent(ref), token, fetchImpl)
    return { path, text: decodeBase64(file.content) }
  }))
  if (!/^compositions\/[A-Za-z0-9_]+\.ya?ml$/.test(compositionFile)) throw Error('Invalid composition file path.')
  const selectionFile = await github('/repos/' + COMPOSITION_REPO + '/contents/' + compositionFile + '?ref=main', token, fetchImpl)
  const compositionFiles = await listCompositionFiles({ token, fetchImpl })
  return { models: discoverModels(documents), selection: yaml.load(decodeBase64(selectionFile.content)),
    compositionFiles, compositionFile, governanceSha: selectionFile.sha, sourceRef: ref, sourceRepo: repo }
}

export function validateComposition(selection, models) {
  const errors = []
  if (!ID.test(selection?.name || '')) errors.push('Composition Name must start with a letter or underscore and contain only letters, digits or underscores.')
  if (selection?.contract?.name !== 'cdo.position' || selection?.contract?.version !== 1)
    errors.push('Only cdo.position version 1 is supported by the current Enterprise Position composer.')
  if (!selection?.sources?.length) errors.push('Select at least one source semantic model.')
  const byName = new Map(models.map(model => [model.semantic_model, model]))
  const selectedNames = new Set(), teamNames = new Set(), metricNames = new Set()
  for (const src of selection?.sources || []) {
    const model = byName.get(src.semantic_model)
    if (!model) { errors.push('Unknown or uncompiled semantic model: ' + src.semantic_model); continue }
    if (!ID.test(src.source_team || '')) errors.push('Invalid source-team label for ' + src.semantic_model)
    if (selectedNames.has(src.semantic_model)) errors.push('Duplicate model: ' + src.semantic_model)
    if (teamNames.has(src.source_team)) errors.push('Source-team labels must be unique: ' + src.source_team)
    selectedNames.add(src.semantic_model); teamNames.add(src.source_team)
    const attrs = src.include?.attributes || [], metrics = src.include?.metrics || []
    if (new Set(attrs).size !== attrs.length || new Set(metrics).size !== metrics.length) errors.push('Duplicate attributes or metrics in ' + src.semantic_model)
    const columns = Object.fromEntries(model.attributes.map(col => [col.name, col]))
    for (const attr of attrs) if (!columns[attr]) errors.push(src.semantic_model + ': unknown attribute ' + attr)
    for (const metric of metrics) {
      const definition = model.metrics.find(m => m.name === metric)
      if (!definition || !eligibleMetric(definition, columns, attrs)) errors.push(src.semantic_model + ': unavailable metric or required field excluded: ' + metric)
      if (metricNames.has(metric)) errors.push('Metric identifier selected from multiple models: ' + metric)
      metricNames.add(metric)
    }
  }
  const present = new Set((selection?.sources || []).flatMap(src => src.include?.attributes || []))
  const enterprise = selection?.enterprise_metrics || []
  if (enterprise.includes('cdo_total_profit_loss') && !present.has('profit_loss'))
    errors.push('cdo_total_profit_loss requires profit_loss in at least one selected source.')
  if (enterprise.includes('cdo_position_row_count') && !present.has('position_id'))
    errors.push('cdo_position_row_count requires position_id in at least one selected source.')
  for (const metric of enterprise) if (!ENTERPRISE_METRICS.includes(metric)) errors.push('Unsupported enterprise metric: ' + metric)
  if (!enterprise.length && !metricNames.size) errors.push('Select at least one source or enterprise metric.')
  return errors
}

// Strict two-way YAML editing: unsupported keys must not silently disappear.
export function parseSelectionYaml(source) {
  const doc = yaml.load(source)
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
  const onlyKeys = (value, keys) => record(value) && Object.keys(value).every(key => keys.includes(key))
  if (!onlyKeys(doc, ['name', 'contract', 'sources', 'enterprise_metrics']) ||
      typeof doc.name !== 'string' || !onlyKeys(doc.contract, ['name', 'version']) ||
      typeof doc.contract.name !== 'string' || !Number.isSafeInteger(doc.contract.version) ||
      !Array.isArray(doc.sources) || !Array.isArray(doc.enterprise_metrics) ||
      !doc.enterprise_metrics.every(metric => typeof metric === 'string')) {
    throw Error('Composition YAML requires name, contract, sources and enterprise_metrics with supported fields.')
  }
  for (const src of doc.sources) {
    if (!onlyKeys(src, ['semantic_model', 'source_team', 'include']) ||
        typeof src.semantic_model !== 'string' || typeof src.source_team !== 'string' ||
        !onlyKeys(src.include, ['attributes', 'metrics']) ||
        !Array.isArray(src.include.attributes) || !Array.isArray(src.include.metrics) ||
        !src.include.attributes.every(name => typeof name === 'string') ||
        !src.include.metrics.every(name => typeof name === 'string')) {
      throw Error('Each source requires semantic_model, source_team and include lists of attribute/metric names.')
    }
  }
  return {
    name: doc.name,
    contract: { name: doc.contract.name, version: doc.contract.version },
    sources: doc.sources.map(src => ({
      semantic_model: src.semantic_model,
      source_team: src.source_team,
      include: { attributes: [...src.include.attributes], metrics: [...src.include.metrics] },
    })),
    enterprise_metrics: [...doc.enterprise_metrics],
  }
}

export function selectionYaml(selection) {
  return yaml.dump(selection, { noRefs: true, lineWidth: 100, sortKeys: false })
}

export async function publishCompositionPR({ selection, models, token, fetchImpl = fetch }) {
  const errors = validateComposition(selection, models)
  if (errors.length) throw Error(errors.join('\n'))
  if (!token?.trim()) throw Error('Enter your GitHub token to create a governance PR.')
  const request = (path, options) => github(path, token, fetchImpl, options)
  const path = compositionPath(selection)
  const base = await request('/repos/' + COMPOSITION_REPO + '/git/ref/heads/main')
  const existingResponse = await fetchImpl('https://api.github.com/repos/' + COMPOSITION_REPO +
    '/contents/' + path + '?ref=main', { headers: githubHeaders(token) })
  let existingSha = null
  if (existingResponse.ok) {
    if (path !== COMPOSITION_PATH) {
      throw Error('Composition ' + path + ' already exists. Choose a new Name; published compositions are not overwritten by new drafts.')
    }
    existingSha = (await existingResponse.json()).sha
  } else if (existingResponse.status !== 404 || path === COMPOSITION_PATH) {
    const body = await existingResponse.json().catch(() => ({}))
    throw Error('Unable to check composition path (GitHub ' + existingResponse.status + '): ' + (body.message || 'Request failed'))
  }
  const branch = 'composition/' + selection.name.toLowerCase().replaceAll('_', '-') + '-' + Date.now().toString(36)
  await request('/repos/' + COMPOSITION_REPO + '/git/refs', {
    method: 'POST', body: JSON.stringify({ ref: 'refs/heads/' + branch, sha: base.object.sha }),
  })
  await request('/repos/' + COMPOSITION_REPO + '/contents/' + path, {
    method: 'PUT', body: JSON.stringify({
      message: 'feat(composition): propose ' + selection.name + ' selection',
      content: encodeBase64(selectionYaml(selection)),
      ...(existingSha ? { sha: existingSha } : {}),
      branch,
    }),
  })
  const pr = await request('/repos/' + COMPOSITION_REPO + '/pulls', {
    method: 'POST', body: JSON.stringify({
      title: 'CDO composition: ' + selection.name,
      head: branch, base: 'main',
      body: 'CDO Position selection: ' + selection.name + '\nPath: ' + path +
        '\n\nReview governance composition tests before merge. New compositions do not deploy automatically; configure their selection path in the release workflow when approved.',
    }),
  })
  return { url: pr.html_url, number: pr.number, path }
}
