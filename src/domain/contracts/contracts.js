import { metricAggregationError } from './dbtOptions.js'

export function toContractDocument(contract) {
  const out = { name: contract.name, version: Number(contract.version) || 1 }
  // The current CDO registry accepts top-level description on standalone contracts.
  // Child contracts use a strict name/version/uses/include schema for now.
  if (!contract.uses) {
    // Show the same top-level field in both the form and the live YAML,
    // including an intentionally empty description.
    out.description = typeof contract.description === 'string' ? contract.description : ''
  }
  if (contract.uses) {
    out.uses = { name: contract.uses.name, version: Number(contract.uses.version) || 1 }
    out.include = { attributes: contract.include?.attributes || [], metrics: contract.include?.metrics || [] }
  } else {
    out.attributes = contract.attributes.map(x => { const o = { name: x.name, data_type: x.data_type }; if (x.description) o.description = x.description; return o })
    out.metrics = contract.metrics.map(x => {
      const o = { name: x.name, type: x.type || 'simple' }
      if (x.description) o.description = x.description
      if (o.type === 'derived') {
        o.expr = x.expr || ''
        o.input_metrics = x.input_metrics || []
      } else {
        o.expr = x.expr || ''
        o.agg = x.agg || 'sum'
        if (x.fill_nulls_with !== '' && x.fill_nulls_with !== undefined && x.fill_nulls_with !== null) o.fill_nulls_with = Number(x.fill_nulls_with)
      }
      return o
    })
  }
  return out
}
export function validateContract(contract, contracts) {
  const errors = []
  if (!/^[a-z][a-z0-9_.]*$/.test(contract.name)) errors.push('Contract name must use lowercase letters, digits, underscores or periods.')
  if (!Number.isInteger(Number(contract.version)) || Number(contract.version) < 1) errors.push('Version must be a positive integer.')
  if (contracts.filter(c => c.id !== contract.id && c.name === contract.name && Number(c.version) === Number(contract.version)).length) errors.push('A contract with this name/version already exists.')
  if (contract.uses) {
    const contractIdentity = c => `${c.name}@${Number(c.version)}`
    const parent = contracts.find(c => c.name === contract.uses.name && Number(c.version) === Number(contract.uses.version))
    if (!parent) errors.push(`Parent contract ${contract.uses.name} v${contract.uses.version} was not found.`)
    else {
      // Resolve effective inherited names, including parent-of-parent contracts.
      const resolve = (c, seen = new Set()) => {
        if (seen.has(contractIdentity(c))) return { attributes: [], metrics: [], cycle: true }
        if (!c.uses) return { attributes: c.attributes.map(a => a.name), metrics: c.metrics.map(m => m.name) }
        const p = contracts.find(x => x.name === c.uses.name && Number(x.version) === Number(c.uses.version))
        if (!p) return { attributes: [], metrics: [] }
        const inherited = resolve(p, new Set([...seen, contractIdentity(c)]))
        return { attributes: (c.include?.attributes || []).filter(n => inherited.attributes.includes(n)), metrics: (c.include?.metrics || []).filter(n => inherited.metrics.includes(n)), cycle: inherited.cycle }
      }
      const available = resolve(parent, new Set([contractIdentity(contract)]))
      if (available.cycle || contractIdentity(parent) === contractIdentity(contract)) errors.push('Circular contract inheritance is not allowed.')
      for (const name of contract.include?.attributes || []) if (!available.attributes.includes(name)) errors.push(`Unknown inherited attribute: ${name}`)
      for (const name of contract.include?.metrics || []) if (!available.metrics.includes(name)) errors.push(`Unknown inherited metric: ${name}`)
    }
  } else {
    const names = contract.attributes.map(a => a.name)
    if (new Set(names).size !== names.length) errors.push('Duplicate attribute names are not allowed.')
    for (const a of contract.attributes) if (!/^[a-zA-Z_][\w]*$/.test(a.name)) errors.push(`Invalid attribute name: ${a.name}`)
    if (new Set(contract.metrics.map(m => m.name)).size !== contract.metrics.length) errors.push('Duplicate metric names are not allowed.')
    for (const m of contract.metrics) {
      if (!/^[a-zA-Z_][\w]*$/.test(m.name)) errors.push(`Invalid metric name: ${m.name}`)
      const metricError = metricAggregationError(m, contract.attributes)
      if (metricError) errors.push(metricError)
      if (m.type === 'derived') for (const reference of m.input_metrics || []) {
        if (!contract.metrics.some(candidate => candidate.name === reference.name && candidate.type === 'simple'))
          errors.push('Derived metric ' + m.name + ' references missing/non-simple input metric ' + reference.name)
      }
    }
  }
  return errors
}

/** Strict lossless mapping for the two-way logical-contract YAML editor.
 * Unsupported keys fail rather than silently disappearing on the next edit.
 */
export function fromContractDocument(doc, existingId) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw Error('YAML must contain one contract mapping.')
  const allowed = doc.uses ? ['name','version','uses','include'] : ['name','version','description','attributes','metrics']
  const unknown = Object.keys(doc).filter(k => !allowed.includes(k))
  if (unknown.length) throw Error('Unsupported contract YAML properties: ' + unknown.join(', '))
  if (typeof doc.name !== 'string' || !Number.isSafeInteger(doc.version) || doc.version < 1)
    throw Error('Contract name and positive integer version are required.')
  if (doc.uses) {
    if (Object.keys(doc.uses).some(k => !['name','version'].includes(k)) ||
        typeof doc.uses.name !== 'string' || !Number.isSafeInteger(doc.uses.version))
      throw Error('uses must contain a contract name and integer version.')
    if (!doc.include || Object.keys(doc.include).some(k => !['attributes','metrics'].includes(k)) ||
        !Array.isArray(doc.include.attributes) || !Array.isArray(doc.include.metrics))
      throw Error('Inherited contracts require include.attributes and include.metrics lists.')
    if (!doc.include.attributes.every(x => typeof x === 'string') || !doc.include.metrics.every(x => typeof x === 'string'))
      throw Error('Inherited attributes and metrics must be names.')
  } else {
    if (!Array.isArray(doc.attributes) || !Array.isArray(doc.metrics)) throw Error('Standalone contract requires attributes and metrics lists.')
    for (const attr of doc.attributes) {
      if (!attr || typeof attr !== 'object' || Array.isArray(attr) ||
          Object.keys(attr).some(k => !['name','data_type','description'].includes(k)) ||
          typeof attr.name !== 'string' || typeof attr.data_type !== 'string')
        throw Error('Invalid or unsupported attribute definition.')
    }
    for (const metric of doc.metrics) {
      const allowedKeys = metric?.type === 'derived'
        ? ['name','type','description','expr','input_metrics']
        : ['name','type','description','expr','agg','fill_nulls_with']
      if (!metric || typeof metric !== 'object' || Array.isArray(metric) ||
          Object.keys(metric).some(k => !allowedKeys.includes(k)))
        throw Error('Unsupported metric YAML properties on ' + (metric?.name || '<unnamed>'))
      if (metric.type === 'derived' && (!Array.isArray(metric.input_metrics) ||
          metric.input_metrics.some(x => !x || typeof x !== 'object' || Array.isArray(x) ||
            Object.keys(x).some(k => k !== 'name') || typeof x.name !== 'string')))
        throw Error('Derived metrics require input_metrics: [{name: ...}].')
    }
  }
  return {
    id: existingId, name: doc.name, version: doc.version, description: doc.description || '',
    uses: doc.uses ? {...doc.uses} : null,
    include: doc.uses ? {attributes: [...doc.include.attributes],metrics: [...doc.include.metrics]} : null,
    attributes: doc.uses ? [] : doc.attributes.map(x => ({...x})),
    metrics: doc.uses ? [] : doc.metrics.map(x => ({...x})),
  }
}
