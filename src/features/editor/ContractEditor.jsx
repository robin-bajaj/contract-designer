import React, { useEffect, useRef, useState } from 'react'
import yaml from 'js-yaml'
import { ArrowLeft, Check, CheckCircle2, ClipboardCopy, Code2, Download, Plus, Trash2, X } from 'lucide-react'
import { validateContract, fromContractDocument, toContractDocument } from '../../domain/contracts/contracts.js'
import { contractFilename } from '../../domain/contracts/contractTree.js'
import { DATA_TYPES, METRIC_TYPES, SIMPLE_AGGREGATIONS } from '../../domain/contracts/dbtOptions.js'
import PublishPanel from './PublishPanel.jsx'

const download = (name, text, mime = 'text/yaml') => {
  const file = new Blob([text], { type: mime })
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

/** Editor-only drafts; this component never modifies the approved registry. */
export default function ContractEditor({
  active, contracts, selectedYaml, validation, setValidation, setNotice,
  showYaml, setShowYaml, yamlRef, onBack, update, updateField, updateItem, onReplaceContract, onYamlIssueChange,
  githubToken, setGithubToken, publishing, publish, publishedPR, onConnectGitHub,
}) {
  const currentIssues = validateContract(active, contracts)
  const parent = active.uses
    ? contracts.find(c => c.name === active.uses.name && Number(c.version) === Number(active.uses.version))
    : null
  const inheritedAttrs = parent?.uses ? (parent.include?.attributes || []) : parent?.attributes.map(a => a.name) || []
  const inheritedMetrics = parent?.uses ? (parent.include?.metrics || []) : parent?.metrics.map(m => m.name) || []
  // A child displays its parent's definitions without allowing edits to them.
  const resolveDefinition = (kind, name, contract = parent, seen = new Set()) => {
    if (!contract || seen.has(contract.id)) return null
    if (!contract.uses) return (contract[kind] || []).find(item => item.name === name) || null
    const ancestor = contracts.find(c => c.name === contract.uses.name && Number(c.version) === Number(contract.uses.version))
    return resolveDefinition(kind, name, ancestor, new Set([...seen, contract.id]))
  }
  const metrics = active.metrics || []
  const [yamlText, setYamlText] = useState(selectedYaml)
  const [yamlIssue, setYamlIssue] = useState('')
  const [copyState, setCopyState] = useState('idle')
  const copyTimeout = useRef(null)
  useEffect(() => () => { if (copyTimeout.current) clearTimeout(copyTimeout.current) }, [])
  const copyYaml = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw Error('Clipboard unavailable')
      await navigator.clipboard.writeText(yamlText)
      setCopyState('copied')
    } catch { setCopyState('error') }
    if (copyTimeout.current) clearTimeout(copyTimeout.current)
    copyTimeout.current = setTimeout(() => setCopyState('idle'), 1600)
  }
  const lastYamlCommit = useRef('')
  useEffect(() => {
    if (selectedYaml !== lastYamlCommit.current) {
      setYamlText(selectedYaml)
      setYamlIssue('')
      onYamlIssueChange('')
    }
    lastYamlCommit.current = ''
  }, [selectedYaml, active.id])
  const editYaml = text => {
    setYamlText(text)
    setCopyState('idle')
    try {
      const candidate = fromContractDocument(yaml.load(text), active.id)
      const errors = validateContract(candidate, contracts)
      if (errors.length) throw Error(errors.join('\n'))
      lastYamlCommit.current = yaml.dump(toContractDocument(candidate), { noRefs: true, lineWidth: 100, sortKeys: false })
      onReplaceContract(candidate)
      setYamlIssue('')
      onYamlIssueChange('')
    } catch (error) { setYamlIssue(error.message); onYamlIssueChange(error.message) }
  }

  return <>
          <div className="editor-actions"><button className="outline" onClick={onBack}><ArrowLeft size={16}/> Back to Contracts</button></div>
          <PublishPanel contract={active} token={githubToken} onTokenChange={setGithubToken} onPublish={publish}
            isPublishing={publishing} pullRequest={publishedPR} onConnectGitHub={onConnectGitHub}/>
          <div className={`editor-split-layout ${showYaml ? 'has-yaml' : ''}`}>
          <div className="editor-panel">
            <div className="editor-intro"><span className="eyebrow">{active.uses ? 'CHILD CONTRACT' : 'STANDALONE CONTRACT'}</span><p>{active.uses ? 'Select definitions to inherit from a versioned parent contract' : 'Define reusable enterprise business attributes and governed metrics'}</p></div>
            <h3 className="section-title">Contract Details</h3>
            <div className="form-grid"><label>Contract Name <small title="YAML property">name</small><input value={active.name} onChange={e => updateField('name', e.target.value)}/></label><label>Contract Version <small title="YAML property">version</small><input type="number" min="1" value={active.version} onChange={e => updateField('version', Number(e.target.value))}/></label></div>
            {!active.uses && <label className="full-field">Description <small title="YAML property">description</small><input value={active.description || ''} onChange={e => updateField('description', e.target.value)} placeholder="Optional business purpose (description in YAML)"/></label>}
            {active.uses && <label className="full-field">Description <small title="Inherited from the parent; not stored in child YAML">Parent-owned (read-only)</small><input value={parent?.description || ''} placeholder="No parent description defined" readOnly aria-label="Inherited parent description"/></label>}
            {active.uses ? <>
              <h3 className="section-title">Parent Contract</h3>
              <div className="form-grid"><label>Parent Contract <small title="YAML property">uses.name</small><select value={active.uses.name} onChange={e => update(c => ({...c, uses: {name: e.target.value, version: contracts.find(p => p.name === e.target.value)?.version || 1}, include: {attributes: [], metrics: []}}))}>{contracts.filter(c => c.id !== active.id).map(c => <option key={c.id} value={c.name}>{c.name}</option>)}</select></label><label>Parent Version <small title="YAML property">uses.version</small><input value={active.uses.version} type="number" min="1" onChange={e => update(c => ({ ...c, uses: {...c.uses, version: Number(e.target.value)} }))}/></label></div>
              <h3 className="section-title">Attributes <small className="contract-yaml-key" title="YAML property">include.attributes</small></h3>
              <p className="muted">Select inherited attributes from the parent. Definitions are read-only.</p>
              {inheritedAttrs.length ? <div className="table-scroll inherited-definition-table"><table><thead><tr><th>Include</th><th>Attribute Name <small>(name)</small></th><th>Data Type <small>(data_type)</small></th><th>Description</th></tr></thead><tbody>{inheritedAttrs.map(name => {
                const def = resolveDefinition('attributes', name)
                return <tr key={name}><td><input type="checkbox" aria-label={`Include attribute ${name}`} checked={active.include?.attributes.includes(name) || false} onChange={e => update(c => ({...c,include:{...c.include,attributes:e.target.checked ? [...c.include.attributes,name] : c.include.attributes.filter(x=>x!==name)}}))}/></td><td><input value={name} readOnly aria-label={`Inherited attribute ${name}`}/></td><td><input value={def?.data_type || '—'} readOnly aria-label={`Data type for ${name}`}/></td><td><input value={def?.description || ''} readOnly aria-label={`Description for ${name}`}/></td></tr>
              })}</tbody></table></div> : <p className="muted">Select a parent that defines attributes.</p>}
              <h3 className="section-title">Metrics <small className="contract-yaml-key" title="YAML property">include.metrics</small></h3>
              <p className="muted">Select governed metrics to inherit unchanged from the parent.</p>
              {inheritedMetrics.length ? <div className="table-scroll inherited-definition-table inherited-metric-table"><table><thead><tr><th>Include</th><th>Metric Name <small>(name)</small></th><th>Type</th><th>Description</th><th>Expression / Attribute</th><th>Aggregation / Inputs</th></tr></thead><tbody>{inheritedMetrics.map(name => {
                const def = resolveDefinition('metrics', name)
                const inputs = (def?.input_metrics || []).map(x=>x.name).join(', ')
                return <tr key={name}><td><input type="checkbox" aria-label={`Include metric ${name}`} checked={active.include?.metrics.includes(name) || false} onChange={e => update(c => ({...c,include:{...c.include,metrics:e.target.checked ? [...c.include.metrics,name] : c.include.metrics.filter(x=>x!==name)}}))}/></td><td><input value={name} readOnly aria-label={`Inherited metric ${name}`}/></td><td><input value={def?.type || '—'} readOnly/></td><td><input value={def?.description || ''} readOnly/></td><td><input value={def?.expr || ''} readOnly/></td><td><input value={def?.type === 'derived' ? inputs : def?.agg || ''} readOnly/></td></tr>
              })}</tbody></table></div> : <p className="muted">No metrics found on the selected parent.</p>}
            </> : <>
              <h3 className="section-title">Attributes</h3><p className="muted">Define canonical business attributes for this contract</p>
              <div className="table-scroll"><table><thead><tr><th>Attribute Name <small>(name)</small></th><th>Data Type <small>(data_type)</small></th><th>Description</th><th>Action</th></tr></thead><tbody>{active.attributes.map((a,i) => <tr key={i}><td><input value={a.name} onChange={e=>updateItem('attributes',i,'name',e.target.value)}/></td><td><select value={a.data_type} onChange={e=>updateItem('attributes',i,'data_type',e.target.value)}>{!DATA_TYPES.includes(a.data_type) && <option value={a.data_type}>{a.data_type} (imported)</option>}{DATA_TYPES.map(t=><option key={t} value={t}>{t}</option>)}</select></td><td><input value={a.description || ''} onChange={e=>updateItem('attributes',i,'description',e.target.value)}/></td><td><button className="remove" title={`Delete attribute ${a.name}`} aria-label={`Delete attribute ${a.name}`} onClick={() => update(c => ({...c,attributes:c.attributes.filter((_,j)=>j!==i)}))}><Trash2 size={15}/></button></td></tr>)}</tbody></table></div><button className="primary add-button" onClick={() => update(c => ({...c,attributes:[...c.attributes,{name:'new_attribute',data_type:'text',description:''}]}))}><Plus size={17}/> Add Attribute</button>
              <h3 className="section-title">Metrics</h3><p className="muted">Simple metrics aggregate an attribute; derived metrics combine existing simple metrics using an expression.</p>
              <div className="table-scroll metric-table"><table><thead><tr><th title="YAML: name">Metric Name</th><th title="YAML: type">Type</th><th title="YAML: description">Description</th><th title="YAML: expr">Expression / Attribute</th><th title="YAML: agg (simple), input_metrics (derived)">Aggregation / Inputs</th><th className="metric-action-heading">Action</th></tr></thead><tbody>{metrics.map((m,i)=><tr key={i}>
                <td data-label="Metric"><input aria-label={`Metric ${i+1} name`} value={m.name} onChange={e=>updateItem('metrics',i,'name',e.target.value)}/></td>
                <td data-label="Type"><select aria-label={`Metric ${i+1} type`} value={m.type||'simple'} onChange={e=>update(c => ({...c,metrics:c.metrics.map((x,j) => j === i ? (e.target.value === 'derived' ? {...x,type:'derived',expr:'',input_metrics:[],agg:undefined} : {...x,type:'simple',expr:c.attributes[0]?.name || '',agg:'sum',input_metrics:undefined}) : x)}))}>
                  {!METRIC_TYPES.includes(m.type) && m.type && <option value={m.type}>{m.type} (imported)</option>}
                  {METRIC_TYPES.map(type=><option key={type} value={type}>{type}</option>)}</select></td>
                <td data-label="Description"><input aria-label={`Metric ${i+1} description`} value={m.description||''} onChange={e=>updateItem('metrics',i,'description',e.target.value)} placeholder="Business meaning"/></td>
                <td data-label="Expression / attribute">{m.type === 'derived' ? <div className="derived-metric-fields">
                  <input aria-label={`Metric ${i+1} derived expression`} value={m.expr || ''} placeholder="metric_a - metric_b" onChange={e=>updateItem('metrics',i,'expr',e.target.value)}/>
                  <select aria-label={`Metric ${i+1} insert input metric`} value="" onChange={e=>{ const name=e.target.value; if(!name) return; update(c=>({...c,metrics:c.metrics.map((item,j)=> j===i ? {...item,expr:item.expr ? item.expr + ' ' + name : name,input_metrics:(item.input_metrics||[]).some(ref=>ref.name===name) ? item.input_metrics : [...(item.input_metrics||[]),{name}]} : item)})) }}>
                    <option value="">Insert metric into formula...</option>
                    {metrics.filter(x=>x.type !== 'derived' && x.name !== m.name).map(x=><option key={x.name} value={x.name}>{x.name}</option>)}
                  </select>
                  </div> : <select aria-label={`Metric ${i+1} expression`} value={m.expr||''} onChange={e=>updateItem('metrics',i,'expr',e.target.value)}>
                  <option value="">Select attribute</option>
                  {m.expr && !active.attributes.some(a=>a.name===m.expr) && <option value={m.expr}>{m.expr} (imported)</option>}
                  {active.attributes.map(a=><option key={a.name} value={a.name}>{a.name}</option>)}</select>}</td>
                <td data-label="Aggregation / inputs">{m.type === 'derived' ? <div className="derived-metric-inputs">
                  {(m.input_metrics||[]).length ? (m.input_metrics||[]).map(x=><button key={x.name} type="button" title={`Remove ${x.name} from inputs`} onClick={()=>update(c=>({...c,metrics:c.metrics.map((item,j)=>j===i?{...item,input_metrics:(item.input_metrics||[]).filter(y=>y.name!==x.name)}:item)}))}>{x.name} ×</button>) :
                    <span className="derived-input-empty">Select metrics from the formula dropdown</span>}
                </div> : <select aria-label={`Metric ${i+1} aggregation`} value={m.agg||'sum'} onChange={e=>updateItem('metrics',i,'agg',e.target.value)}>
                  {!SIMPLE_AGGREGATIONS.includes(m.agg) && m.agg && <option value={m.agg}>{m.agg} (imported)</option>}
                  {SIMPLE_AGGREGATIONS.map(agg=><option key={agg} value={agg}>{agg}</option>)}</select>}</td>
                <td data-label="Action"><button className="remove" title={`Delete metric ${m.name}`} aria-label={`Delete metric ${m.name}`} onClick={()=>update(c=>({...c,metrics:c.metrics.filter((_,j)=>j!==i)}))}><Trash2 size={15}/></button></td>
              </tr>)}</tbody></table></div>
              <button className="primary add-button" onClick={()=>update(c=>({...c,metrics:[...c.metrics,{name:'new_metric',type:'simple',agg:'sum',expr:c.attributes[0]?.name||'',description:''}]}))}><Plus size={17}/> Add Metric</button>
            </>}
            {validation && <div className={`validation ${validation.length?'invalid':'valid'}`}>{validation.length ? <><strong>{validation.length} validation issue(s)</strong>{validation.map((msg,i)=><div key={i}>• {msg}</div>)}</> : <><CheckCircle2 size={17}/> Local structural checks passed. Run the CDO Python registry validator after exporting.</>}</div>}
          </div>
          {showYaml && <aside className="yaml-preview yaml-side-panel" ref={yamlRef} aria-label="Live YAML preview">
              <div className="yaml-head"><div className="yaml-file-label"><Code2 size={18}/><div><strong>Live YAML preview</strong><small>{contractFilename(active)} · v{active.version} · contract definition</small></div></div>
                <div className="yaml-buttons"><button type="button" className={`outline yaml-copy-button ${copyState === 'copied' ? 'copied' : ''}`} onClick={copyYaml} aria-label={copyState === 'copied' ? 'YAML copied to clipboard' : 'Copy YAML'} title={copyState === 'copied' ? 'Copied to clipboard' : 'Copy YAML'}>{copyState === 'copied' ? <Check size={15}/> : <ClipboardCopy size={15}/>}<span aria-live="polite">{copyState === 'copied' ? 'Copied!' : copyState === 'error' ? 'Copy failed' : 'Copy YAML'}</span></button><button type="button" className="outline" onClick={() => { if(yamlIssue || currentIssues.length) {setValidation(yamlIssue ? [yamlIssue] : currentIssues);setNotice('Resolve YAML or validation issues before exporting.');return} download(contractFilename(active), yamlText); setNotice('Contract YAML exported. Submit through a GitHub PR for authoritative validation.') }}><Download size={15}/> Export Contract YAML</button><button type="button" className="icon-quiet" aria-label="Hide YAML preview" title="Hide YAML preview" onClick={() => setShowYaml(false)}><X size={16}/></button></div>
              </div><textarea className="cdo-yaml-editor" aria-label="Editable contract YAML" spellCheck={false} value={yamlText} onChange={e => editYaml(e.target.value)}/>{yamlIssue && <p className="cdo-yaml-error" role="alert">YAML not applied: {yamlIssue}</p>}
          </aside>}
          </div>
  </>
}
