import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft, Check, CheckCircle2, CircleAlert, ClipboardCopy, Code2,
  Download, GitPullRequest, LockKeyhole, Plus, RotateCcw, X,
} from 'lucide-react'
import {
  COMPOSITION_PATH, COMPOSITION_REPO, CORE_ATTRIBUTES, ENTERPRISE_METRICS,
  loadComposition, validateComposition, selectionYaml, parseSelectionYaml, publishCompositionPR, compositionPath,
} from '../../services/github/compositionRegistry.js'

const blank = () => ({
  name: 'cdo_enterprise_positions',
  contract: { name: 'cdo.position', version: 1 },
  sources: [],
  enterprise_metrics: [...ENTERPRISE_METRICS],
})

const exportYaml = (name, contents) => {
  const url = URL.createObjectURL(new Blob([contents], { type: 'text/yaml' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

/** Composition uses the same left-side form and right-side Live YAML layout as contract editing. */
export default function CompositionDesigner({ githubToken, onConnectGitHub, onBack, initialFile = COMPOSITION_PATH, createRequest = 0, onCatalogChange }) {
  const [loaded, setLoaded] = useState(null)
  const [selection, setSelection] = useState(blank)
  const [yamlText, setYamlText] = useState(() => selectionYaml(blank()))
  const [showYaml, setShowYaml] = useState(true)
  const [copyState, setCopyState] = useState('idle')
  const [loading, setLoading] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [error, setError] = useState('')
  const [pr, setPR] = useState(null)
  const [compositionFile, setCompositionFile] = useState(initialFile)
  const [selectedFile, setSelectedFile] = useState(initialFile)
  const [compositionFiles, setCompositionFiles] = useState([COMPOSITION_PATH])
  const [isNew, setIsNew] = useState(false)
  const [repo, setRepo] = useState('robin-bajaj/federated-semantic-poc')
  const [ref, setRef] = useState('generated/production')
  const copyTimeout = useRef(null)
  const models = loaded?.models || []
  const errors = useMemo(
    () => loaded ? validateComposition(selection, models) : [],
    [selection, loaded],
  )
  const usedNames = new Set(selection.sources.map(src => src.semantic_model))
  const connected = Boolean(githubToken?.trim())
  const proposedPath = /^[A-Za-z_][A-Za-z0-9_]*$/.test(selection.name)
    ? compositionPath(selection) : 'compositions/valid_name.yml'

  useEffect(() => () => { if (copyTimeout.current) clearTimeout(copyTimeout.current) }, [])

  const update = next => {
    setSelection(next)
    setYamlText(selectionYaml(next))
    setCopyState('idle')
    setPR(null)
  }
  const load = async ({ file = compositionFile, preserveDraft = false } = {}) => {
    setLoading(true)
    setError('')
    setPR(null)
    try {
      const result = await loadComposition({ token: githubToken, repo, ref, compositionFile: file })
      const normalized = parseSelectionYaml(selectionYaml(result.selection || blank()))
      setLoaded(result)
      setCompositionFiles(result.compositionFiles.length ? result.compositionFiles : [COMPOSITION_PATH])
      onCatalogChange?.(result.compositionFiles)
      if (!preserveDraft) {
        setSelection(normalized)
        setYamlText(selectionYaml(normalized))
        setCompositionFile(file)
        setSelectedFile(file)
        setIsNew(false)
      }
    } catch (err) { setError(err.message) }
    finally { setLoading(false) }
  }
  useEffect(() => { load({ file: initialFile }) }, [initialFile])
  useEffect(() => { if (createRequest > 0) createNew() }, [createRequest])

  const createNew = () => {
    const taken = new Set(compositionFiles)
    const stem = 'cdo_enterprise_positions_new'
    let name = stem, suffix = 2
    while (taken.has('compositions/' + name + '.yml')) name = stem + '_' + suffix++
    update({ ...blank(), name })
    setIsNew(true)
    setError('')
    setShowYaml(true)
  }

  const chooseModel = (model, active) => {
    if (!active) {
      return update({ ...selection, sources: selection.sources.filter(src => src.semantic_model !== model.semantic_model) })
    }
    const existingTeams = new Set(selection.sources.map(src => src.source_team))
    let source_team = model.source_team, index = 2
    while (existingTeams.has(source_team)) source_team = model.source_team + '_' + index++
    const names = model.attributes.map(field => field.name)
    const selectedAttributes = names.filter(name => CORE_ATTRIBUTES.includes(name))
    update({ ...selection, sources: [...selection.sources, {
      semantic_model: model.semantic_model,
      source_team,
      include: { attributes: selectedAttributes, metrics: [] },
    }] })
  }
  const patchSource = (name, fn) => update({
    ...selection,
    sources: selection.sources.map(src => src.semantic_model === name ? fn(src) : src),
  })
  const toggle = (values, name, active) => active ? [...values, name] : values.filter(item => item !== name)

  const copyYaml = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw Error('Clipboard unavailable')
      await navigator.clipboard.writeText(yamlText)
      setCopyState('copied')
    } catch { setCopyState('error') }
    if (copyTimeout.current) clearTimeout(copyTimeout.current)
    copyTimeout.current = setTimeout(() => setCopyState('idle'), 1600)
  }
  const publish = async () => {
    if (!loaded || errors.length || !connected || publishing) return
    setPublishing(true)
    setError('')
    setPR(null)
    try {
      const result = await publishCompositionPR({ selection, models, token: githubToken })
      setPR(result)
    } catch (err) { setError(err.message) }
    finally { setPublishing(false) }
  }
  const exportSelection = () => {
    if (!loaded || errors.length) return
    exportYaml(proposedPath.split('/').pop(), yamlText)
  }

  return <section className="composition-workspace">
    <div className="editor-actions">
      <button type="button" className="outline" onClick={onBack}><ArrowLeft size={16}/> Back to Contracts</button>
      <div className="composition-workspace-actions">
        <label>Saved Compositions
          <select aria-label="Saved compositions" value={selectedFile} onChange={event => setSelectedFile(event.target.value)}>
            {compositionFiles.map(file => <option value={file} key={file}>{file.split('/').pop()}</option>)}
          </select>
        </label>
        <button type="button" className="outline" disabled={loading} onClick={() => load({ file: selectedFile })}>Open</button>
        <button type="button" className="primary" onClick={createNew}><Plus size={15}/> Create Composition</button>
        {!showYaml && <button type="button" className="outline" onClick={() => setShowYaml(true)}><Code2 size={16}/> Show YAML preview</button>}
      </div>
    </div>
    <section className="github-publish-panel github-publish-compact" aria-label="Composition publishing">
      <div className="github-publish-summary">
        <div><strong>Publish for review</strong><p className="muted">{COMPOSITION_REPO} · {proposedPath}{isNew ? " · new draft" : ""}</p></div>
        <div className="github-publish-controls">
          {!connected && <button type="button" className="outline" onClick={onConnectGitHub}><LockKeyhole size={15}/> Connect GitHub</button>}
          <button type="button" className="primary" disabled={!loaded || !connected || publishing || errors.length > 0} onClick={publish}>
            <GitPullRequest size={16}/>{publishing ? 'Creating PR...' : 'Create pull request'}
          </button>
        </div>
      </div>
      <p className="muted">Compositions are submitted to GitHub for review; source models and approved contracts are not changed. Connect GitHub from the repository settings in the left panel.</p>
      {pr && <p className="composition-pr-result" role="status">
        <CheckCircle2 size={15}/> <a href={pr.url} target="_blank" rel="noopener noreferrer">Governance PR #{pr.number}</a> created. Review and merge, then update the release governance commit pin.
      </p>}
    </section>
    {error && <div className="validation invalid" role="alert"><CircleAlert size={16}/><span>{error}</span></div>}
    <div className={'editor-split-layout' + (showYaml ? ' has-yaml' : '')}>
      <div className="editor-panel">
        <div className="editor-intro">
          <span className="eyebrow">ENTERPRISE COMPOSITION</span>
          <p>Select validated team semantic models, attributes and metrics for Enterprise Position.</p>
        </div>

        <h3 className="section-title">Composition Details</h3>
        <div className="form-grid">
          <label>Name<input value={selection.name} aria-label="Composition name" onChange={event => update({ ...selection, name: event.target.value })}/></label>
          <label>Contract<input value={selection.contract.name} aria-label="Governing contract" onChange={event => update({ ...selection, contract: { ...selection.contract, name: event.target.value } })}/></label>
        </div>
        <label className="full-field composition-version-field">Contract Version<input type="number" min="1" value={selection.contract.version} aria-label="Governing contract version" onChange={event => update({ ...selection, contract: { ...selection.contract, version: Number(event.target.value) } })}/></label>
        <p className="muted">The current composer supports cdo.position version 1. Other contracts or versions require a corresponding governance composer.</p>

        <h3 className="section-title">Source Project</h3>
        <div className="form-grid">
          <label>Repository<input aria-label="dbt repository" value={repo} onChange={event => setRepo(event.target.value)}/></label>
          <label>Branch<input aria-label="Compiled branch" value={ref} onChange={event => setRef(event.target.value)}/></label>
        </div>
        <div className="composition-discovery-actions">
          <button type="button" className="outline" onClick={() => load({ file: compositionFile, preserveDraft: true })} disabled={loading}><RotateCcw size={15}/>{loading ? 'Discovering...' : 'Discover Models'}</button>
          <p className="muted">Reads compiled dbt YAML from the selected branch. Models with uncompiled inheritance metadata are excluded.</p>
        </div>

        <h3 className="section-title">Semantic Models</h3>
        <p className="muted">Select each source's attributes independently. All checkboxes are editable; any unselected standard Position columns are NULL-padded for that source. Selected metrics still need their input attributes.</p>
        {!loaded && <p className="muted">Discover compiled source models to make selections.</p>}
        {loaded && models.length === 0 && <p className="muted">No compiled semantic models discovered. Verify the project and branch.</p>}
        {models.map(model => {
          const selected = selection.sources.find(src => src.semantic_model === model.semantic_model)
          return <div className="composition-model" key={model.semantic_model}>
            <label className="check-field composition-model-select">
              <input type="checkbox" checked={usedNames.has(model.semantic_model)} onChange={event => chooseModel(model, event.target.checked)}/>
              <span className="composition-model-summary"><strong>{model.semantic_model}</strong>
                <small>{model.owner || model.source_team} · {model.attributes.length} attributes · {model.metrics.length} metrics</small>
              </span>
            </label>
            <p className="composition-model-path">{model.path}</p>
            {selected && <div className="composition-model-settings">
              <label className="full-field composition-team-field">Source Team
                <input value={selected.source_team} aria-label={'Source team for ' + model.semantic_model} onChange={event => patchSource(model.semantic_model, src => ({ ...src, source_team: event.target.value }))}/>
              </label>
              <p className="muted composition-team-help">Unique label for the originating team. It becomes the source_team column in the generated enterprise view, identifying record origins and distinguishing team-specific metrics.</p>
              <h4 className="composition-subheading">Attributes</h4>
              <div className="check-grid">
                {model.attributes.map(attribute => <label className="check-field" key={attribute.name}>
                    <input type="checkbox" checked={selected.include.attributes.includes(attribute.name)}
                      onChange={event => patchSource(model.semantic_model, src => ({ ...src, include: { ...src.include, attributes: toggle(src.include.attributes, attribute.name, event.target.checked) } }))}/>
                    <span>{attribute.name}<small>{attribute.data_type || ''}</small></span>
                  </label>)}
              </div>
              <h4 className="composition-subheading">Metrics</h4>
              {model.metrics.length === 0 && <p className="muted">No supported sum/count metrics.</p>}
              <div className="check-grid">
                {model.metrics.map(metric => <label className="check-field" key={metric.name}>
                  <input type="checkbox" checked={selected.include.metrics.includes(metric.name)}
                    onChange={event => patchSource(model.semantic_model, src => ({ ...src, include: { ...src.include, metrics: toggle(src.include.metrics, metric.name, event.target.checked) } }))}/>
                  <span>{metric.name}<small>{metric.agg} · {metric.expr}</small></span>
                </label>)}
              </div>
            </div>}
          </div>
        })}

        <h3 className="section-title">Enterprise Metrics</h3>
        <p className="muted">Choose centrally governed Enterprise Position metrics.</p>
        <div className="check-grid">
          {ENTERPRISE_METRICS.map(metric => <label className="check-field" key={metric}>
            <input type="checkbox" checked={selection.enterprise_metrics.includes(metric)}
              onChange={event => update({ ...selection, enterprise_metrics: toggle(selection.enterprise_metrics, metric, event.target.checked) })}/>
            <span>{metric}</span>
          </label>)}
        </div>

        {loaded && <div className={'validation ' + (errors.length ? 'invalid' : 'valid')} role="status">
          {errors.length
            ? <div><strong>Resolve before publishing:</strong>{errors.map((item, i) => <div key={i}>{item}</div>)}</div>
            : <><CheckCircle2 size={17}/> Local selection checks passed. Full governance and dbt validation runs in CI.</>}
        </div>}
      </div>

      {showYaml && <aside className="yaml-preview yaml-side-panel" aria-label="Live YAML preview">
        <div className="yaml-head">
          <div className="yaml-file-label"><Code2 size={18}/><div>
            <strong>Live YAML preview</strong>
            <small>{proposedPath.split('/').pop()} · enterprise composition · read-only</small>
          </div></div>
          <div className="yaml-buttons">
            <button type="button" className={'outline yaml-copy-button' + (copyState === 'copied' ? ' copied' : '')}
              onClick={copyYaml} aria-label={copyState === 'copied' ? 'YAML copied to clipboard' : 'Copy YAML'}>
              {copyState === 'copied' ? <Check size={15}/> : <ClipboardCopy size={15}/>}
              <span aria-live="polite">{copyState === 'copied' ? 'Copied!' : copyState === 'error' ? 'Copy failed' : 'Copy YAML'}</span>
            </button>
            <button type="button" className="outline" disabled={!loaded || errors.length > 0} onClick={exportSelection}>
              <Download size={15}/> Export Composition YAML
            </button>
            <button type="button" className="icon-quiet" aria-label="Hide YAML preview" title="Hide YAML preview" onClick={() => setShowYaml(false)}><X size={16}/></button>
          </div>
        </div>
        <pre className="composition-yaml-readonly" aria-label="Read-only composition YAML">{yamlText}</pre>
      </aside>}
    </div>
  </section>
}
