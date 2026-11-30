// PostgreSQL-compatible SQL types for our Neon/dbt proof of concept.
// dbt model contract types are adapter-specific, not a universal dbt enum.
export const DATA_TYPES = [
  'text','varchar','char','integer','smallint','bigint','numeric','decimal',
  'real','double precision','boolean','date','timestamp','timestamp with time zone',
  'time','time with time zone','uuid','json','jsonb','bytea'
]
// Other dbt metric kinds (ratio, derived, cumulative, conversion) require
// different schemas and must not be exported as if they were simple metrics.
export const METRIC_TYPES = ['simple', 'derived']
export const SIMPLE_AGGREGATIONS = [
  'sum','count','count_distinct','average','min','max','median','sum_boolean'
]
const NUMERIC_SQL = /^(smallint|integer|int|bigint|numeric(?:\(\d+(?:,\s*\d+)?\))?|decimal(?:\(\d+(?:,\s*\d+)?\))?|real|double precision)$/
export function isNumericType(dataType) {return NUMERIC_SQL.test((dataType || '').trim().toLowerCase())}
export function metricAggregationError(metric, attributes) {
  if (!METRIC_TYPES.includes(metric.type || 'simple'))
    return 'Unsupported metric type: ' + metric.type
  if (metric.type === 'derived') {
    const refs = metric.input_metrics || []
    if (!Array.isArray(refs) || !refs.length ||
        refs.some(x => !x || typeof x.name !== 'string' || !/^[a-zA-Z_][\\w]*$/.test(x.name)))
      return 'Derived metric ' + metric.name + ' requires named input_metrics.'
    if (new Set(refs.map(x => x.name)).size !== refs.length)
      return 'Derived metric ' + metric.name + ' has duplicate input metrics.'
    if (refs.some(x => x.name === metric.name))
      return 'Derived metric ' + metric.name + ' cannot reference itself.'
    if (typeof metric.expr !== 'string' || !metric.expr.trim())
      return 'Derived metric ' + metric.name + ' requires an expression.'
    const expected = new Set(refs.map(x => x.name))
    const identifiers = metric.expr.match(/[a-zA-Z_][\\w]*/g) || []
    if (identifiers.some(x => !expected.has(x)))
      return 'Derived metric ' + metric.name + ' expression must use input metric names only.'
    return null
  }
  if (!SIMPLE_AGGREGATIONS.includes(metric.agg || 'sum'))
    return `Aggregation ${metric.agg} is not supported by this editor.`
  const attr = attributes.find(a => a.name === metric.expr)
  if (!attr) return `Metric ${metric.name} references missing attribute ${metric.expr}.`
  if (['sum','average','median'].includes(metric.agg) && !isNumericType(attr.data_type))
    return `${metric.agg} metric ${metric.name} requires a numeric attribute.`
  if (metric.agg === 'sum_boolean' && attr.data_type !== 'boolean')
    return `sum_boolean metric ${metric.name} requires a boolean attribute.`
  return null
}
