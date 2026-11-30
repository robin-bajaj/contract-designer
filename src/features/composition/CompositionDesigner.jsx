import React, { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, RotateCcw, GitPullRequest } from 'lucide-react'
import {
  CORE_ATTRIBUTES, ENTERPRISE_METRICS, loadComposition,
  validateComposition, selectionYaml, publishCompositionPR,
} from '../../services/github/compositionRegistry.js'

const blank = () => ({ name: 'cdo_enterprise_positions', contract: { name: 'cdo.position', version: 1 }, sources: [], enterprise_metrics: [...ENTERPRISE_METRICS] })
const pane = { background: '#fff', padding: 20, border: '1px solid #d9e3dd', borderRadius: 10, marginBottom: 16 }
const inputStyle = { padding: '9px 11px', border: '1px solid #c8d7ce', borderRadius: 6, width: '100%' }
const checkboxLabel = { display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0', fontSize: 13 }
export default function CompositionDesigner({ githubToken, setGithubToken, onBack }) {
  const [loaded, setLoaded] = useState(null)
  const [selection, setSelection] = useState(blank)
  const [loading, setLoading] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [error, setError] = useState('')
  const [pr, setPR] = useState(null)
  const [repo, setRepo] = useState('robin-bajaj/federated-semantic-poc')
  const [ref, setRef] = useState('generated/production')
  const models = loaded?.models || []
  const update = next => { setSelection(next); setPR(null) }
  const load = async () => {
    setLoading(true); setError('')
    try {
      const result = await loadComposition({ token: githubToken, repo, ref })
      setLoaded(result)
      setSelection(result.selection || blank())
    } catch (err) { setError(err.message) }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, []) // Explicit refresh to avoid token/ref changes resetting draft.
  const errors = useMemo(() => loaded ? validateComposition(selection, models) : [], [selection, loaded])
  const usedNames = new Set(selection.sources.map(src => src.semantic_model))
  const chooseModel = (model, active) => {
    if (!active) return update({ ...selection, sources: selection.sources.filter(src => src.semantic_model !== model.semantic_model) })
    const existingTeams = new Set(selection.sources.map(src => src.source_team))
    let source_team = model.source_team, index = 2
    while (existingTeams.has(source_team)) source_team = model.source_team + '_' + index++
    const names = model.attributes.map(field => field.name)
    const selectedAttributes = names.filter(name => CORE_ATTRIBUTES.includes(name))
    update({ ...selection, sources: [...selection.sources, {
      semantic_model: model.semantic_model, source_team,
      include: { attributes: selectedAttributes, metrics: [] },
    }] })
  }
  const patchSource = (name, fn) => update({ ...selection,
    sources: selection.sources.map(src => src.semantic_model === name ? fn(src) : src) })
  const toggle = (values, name, active) => active ? [...values, name] : values.filter(item => item !== name)
  const publish = async () => {
    if (errors.length) { setError(errors.join(' ')); return }
    setPublishing(true); setError('')
    try {
      const result = await publishCompositionPR({ selection, models, token: githubToken })
      setPR(result)
    } catch (err) { setError(err.message) }
    finally { setPublishing(false) }
  }

  return <section className="composition-workspace" style={{ padding: '24px 30px', width: '100%', maxWidth: 1200, margin: '0 auto' }}>
    <button className="outline" onClick={onBack}>← Back to contracts</button>
    <div style={{ margin: '20px 0 24px' }}>
      <h1 style={{ marginBottom: 7 }}>Enterprise Composition</h1>
      <p>CDO selects the validated team semantic models, attributes and metrics that form Enterprise Position. Changes are proposed for governance review, never written directly to main.</p>
    </div>
    <div style={pane}>
      <h3 style={{ marginTop: 0 }}>Source project discovery</h3>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr auto', gap: 12, alignItems: 'end' }}>
        <label>Connected GitHub dbt repository<input aria-label="dbt repository" style={inputStyle} value={repo} onChange={e => setRepo(e.target.value)}/></label>
        <label>Compiled branch<input aria-label="Compiled branch" style={inputStyle} value={ref} onChange={e => setRef(e.target.value)}/></label>
        <button className="outline" onClick={load} disabled={loading}><RotateCcw size={15}/>{loading ? 'Discovering...' : 'Discover'}</button>
      </div>
      <p style={{ fontSize: 12, color: '#627469' }}>Reads compiled dbt YAML from the selected GitHub branch. Models still containing custom CDO inheritance metadata are excluded until compilation and promotion.</p>
    </div>
    {error && <p role="alert" style={{ background: '#fff2f0', color: '#9c2b25', padding: 12, borderRadius: 7, whiteSpace: 'pre-line' }}>{error}</p>}
    {loaded && <>
      <div style={pane}>
        <h3 style={{ marginTop: 0 }}>Available semantic models ({models.length})</h3>
        {models.length === 0 && <p>No compiled semantic models discovered. Verify the project and deployment branch.</p>}
        {models.map(model => <div key={model.semantic_model} style={{ padding: '11px 0', borderBottom: '1px solid #e5ece7' }}>
          <label style={checkboxLabel}>
            <input type="checkbox" checked={usedNames.has(model.semantic_model)} onChange={e => chooseModel(model, e.target.checked)}/>
            <strong>{model.semantic_model}</strong>
            <span style={{ color: '#66766e' }}>{model.owner || model.source_team}</span>
          </label>
          <small style={{ marginLeft: 22, color: '#68766f' }}>{model.path} · {model.attributes.length} attributes · {model.metrics.length} supported metrics</small>
          {selection.sources.filter(src => src.semantic_model === model.semantic_model).map(src => <div key={src.semantic_model} style={{ margin: '12px 0 12px 24px', padding: 15, background: '#f6f8f6', borderRadius: 8 }}>
            <label style={{ display: 'block', fontSize: 13, maxWidth: 330 }}>Unique enterprise source-team identifier
              <input style={inputStyle} value={src.source_team} onChange={e => patchSource(src.semantic_model, old => ({ ...old, source_team: e.target.value }))}/>
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginTop: 15 }}>
              <div><strong>Attributes</strong>{model.attributes.map(attribute => <label key={attribute.name} style={checkboxLabel}>
                <input type="checkbox" checked={src.include.attributes.includes(attribute.name)} disabled={CORE_ATTRIBUTES.includes(attribute.name)}
                  onChange={e => patchSource(src.semantic_model, old => ({ ...old, include: { ...old.include, attributes: toggle(old.include.attributes, attribute.name, e.target.checked) } }))}/>
                {attribute.name} <small style={{ color: '#77827c' }}>{attribute.data_type || ''}{CORE_ATTRIBUTES.includes(attribute.name) ? ' · required' : ''}</small>
              </label>)}</div>
              <div><strong>Metrics</strong>{model.metrics.length === 0 && <p style={{ fontSize: 12 }}>No supported sum/count metrics</p>}
                {model.metrics.map(metric => <label key={metric.name} style={checkboxLabel}>
                  <input type="checkbox" checked={src.include.metrics.includes(metric.name)}
                    onChange={e => patchSource(src.semantic_model, old => ({ ...old, include: { ...old.include, metrics: toggle(old.include.metrics, metric.name, e.target.checked) } }))}/>
                  {metric.name} <small style={{ color: '#77827c' }}>({metric.agg} {metric.expr})</small>
                </label>)}</div>
            </div>
          </div>)}
        </div>)}
      </div>
      <div style={pane}>
        <h3 style={{ marginTop: 0 }}>Enterprise metrics</h3>
        {ENTERPRISE_METRICS.map(metric => <label key={metric} style={checkboxLabel}>
          <input type="checkbox" checked={selection.enterprise_metrics.includes(metric)} onChange={e => update({ ...selection, enterprise_metrics: toggle(selection.enterprise_metrics, metric, e.target.checked) })}/>
          {metric}
        </label>)}
      </div>
      <div style={pane}>
        <h3 style={{ marginTop: 0 }}>Governance selection YAML</h3>
        <p style={{ fontSize: 12 }}>Exact format used by the approved CDO Position composer; source definitions and governed contracts are not overwritten.</p>
        <pre style={{ background: '#f4f7f5', padding: 16, borderRadius: 7, maxHeight: 370, overflow: 'auto', fontSize: 12, whiteSpace: 'pre-wrap' }}>{selectionYaml(selection)}</pre>
        {errors.length ? <div role="alert"><strong>Resolve before PR:</strong><ul>{errors.map((msg, i) => <li key={i}>{msg}</li>)}</ul></div> :
          <p style={{ color: '#16734c', display: 'flex', gap: 8, alignItems: 'center' }}><CheckCircle2 size={16}/> Selection structure valid. Full governance/dbt validation must pass in CI.</p>}
        <label style={{ display: 'block', maxWidth: 470, marginTop: 15 }}>GitHub token (not saved in browser storage)
          <input aria-label="GitHub token" type="password" autoComplete="off" style={inputStyle} value={githubToken} onChange={e => setGithubToken(e.target.value)} placeholder="Token with governance repository Contents + PR write access"/>
        </label>
        <button style={{ marginTop: 14 }} className="primary" disabled={publishing || errors.length > 0} onClick={publish}><GitPullRequest size={16}/>{publishing ? 'Creating PR...' : 'Save selection to GitHub (PR)'}</button>
        {pr && <p role="status"><a target="_blank" rel="noopener noreferrer" href={pr.url}>Governance PR #{pr.number} created</a>. Review and merge the PR, then update the release governance commit pin before promoting.</p>}
      </div>
    </>}
  </section>
}
