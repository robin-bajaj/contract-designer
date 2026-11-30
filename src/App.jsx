import React, { useEffect, useRef, useState } from 'react'
import yaml from 'js-yaml'
import { ChevronLeft, ChevronRight, CircleAlert, FolderTree, GitBranch, Plus, RotateCcw, Search, Upload, X, Database, Network } from 'lucide-react'
import { toContractDocument, validateContract } from './domain/contracts/contracts.js'
import ContractCanvas from './features/canvas/ContractCanvas.jsx'
import ContractExplorer from './features/explorer/ContractExplorer.jsx'
import ContractEditor from './features/editor/ContractEditor.jsx'
import CompositionDesigner from './features/composition/CompositionDesigner.jsx'
import { COMPOSITION_PATH, listCompositionFiles } from './services/github/compositionRegistry.js'

import { fetchGovernanceContracts, validateContractSource } from './services/github/githubRegistry.js'
import { restoreRegistryBaseline, persistRegistryBaseline } from './services/storage/registryCache.js'
import { publishContractPR, GOVERNANCE_REPO } from './services/github/githubPublish.js'
import './styles.css'

const clone = value => JSON.parse(JSON.stringify(value))
const toYaml = c => yaml.dump(toContractDocument(c), { noRefs: true, lineWidth: 100, sortKeys: false })
function App() {
  const [contracts, setContracts] = useState(restoreRegistryBaseline)
  const [draftContract, setDraftContract] = useState(null)
  const [activeId, setActiveId] = useState(null)
  const [search, setSearch] = useState('')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [view, setView] = useState('canvas')
  const [showYaml, setShowYaml] = useState(true)
  const [notice, setNotice] = useState('')
  const [validation, setValidation] = useState(null)
  const [yamlEditorIssue, setYamlEditorIssue] = useState('')
  const [githubToken, setGithubToken] = useState('')
  const [publishing, setPublishing] = useState(false)
  const [publishedPR, setPublishedPR] = useState(null)
  const [syncingRegistry, setSyncingRegistry] = useState(false)
  const [registryStatus, setRegistryStatus] = useState('')
  const [sourceConfig, setSourceConfig] = useState({ repository: GOVERNANCE_REPO, branch: 'main' })
  const [sourceDraft, setSourceDraft] = useState({ repository: GOVERNANCE_REPO, branch: 'main' })
  const [sourceOpen, setSourceOpen] = useState(false)
  const [compositionFiles, setCompositionFiles] = useState([COMPOSITION_PATH])
  const [compositionFile, setCompositionFile] = useState(COMPOSITION_PATH)
  const [compositionOpenRequest, setCompositionOpenRequest] = useState(0)
  const [compositionCreateRequest, setCompositionCreateRequest] = useState(0)
  const [compositionLoading, setCompositionLoading] = useState(false)
  const [compositionError, setCompositionError] = useState('')
  const refreshCompositionFiles = async (token = '') => {
    setCompositionLoading(true)
    setCompositionError('')
    try {
      const files = await listCompositionFiles({ token })
      setCompositionFiles(files)
    } catch (err) {
      setCompositionError('Cannot load compositions: ' + err.message)
    } finally { setCompositionLoading(false) }
  }
  useEffect(() => { refreshCompositionFiles() }, [])
  const openComposition = file => {
    setCompositionFile(file)
    setCompositionCreateRequest(0)
    setCompositionOpenRequest(current => current + 1)
    setView('composition')
    setNotice('')
  }
  const newComposition = () => {
    setCompositionCreateRequest(current => current + 1)
    setView('composition')
    setNotice('')
  }
  const syncGitHub = async (token = '', silent = false, selection = sourceConfig) => {
    setSyncingRegistry(true)
    try {
      const checked = validateContractSource(selection.repository.trim(), selection.branch.trim())
      const remote = await fetchGovernanceContracts(fetch, token, checked)
      // GitHub main is the sole source for the catalog: never merge local samples or drafts.
      setContracts(remote)
      // Only cache the official governance catalog. Avoid showing another
      // repository's contracts as the governance source at next startup.
      if (checked.repository === GOVERNANCE_REPO && checked.branch === 'main') persistRegistryBaseline(remote)
      setSourceConfig(checked)
      setSourceDraft(checked)
      setSourceOpen(false)
      setDraftContract(null)
      setActiveId(null)
      setView('canvas')
      const summary = `${remote.length} contracts loaded from ${checked.repository} (${checked.branch}).`
      setRegistryStatus(summary)
      if (!silent) setNotice(summary)
    } catch (error) {
      setRegistryStatus(`GitHub load failed: ${error.message}. Current source remains unchanged.`)
      if (!silent) setNotice(`GitHub sync failed: ${error.message}`)
    } finally { setSyncingRegistry(false) }
  }
  useEffect(() => { syncGitHub('', true) }, []) // Load approved main-branch contracts on startup.
  const publish = async () => {
    if (!active || publishing) return
    if (yamlEditorIssue) { setNotice('Fix the invalid YAML changes before publishing.'); return }
    if (sourceConfig.repository !== GOVERNANCE_REPO || sourceConfig.branch !== 'main') {
      setNotice(`Publishing requires the official governance source (${GOVERNANCE_REPO}, main). Switch the source before publishing.`)
      return
    }
    const errors = validateContract(active, contracts)
    setValidation(errors)
    if (errors.length) { setNotice('Resolve validation issues before submitting a pull request.'); return }
    setPublishing(true); setPublishedPR(null)
    try {
      const result = await publishContractPR({ contract: active, yamlText: selectedYaml, token: githubToken })
      setPublishedPR(result)
      setNotice(`Pull request #${result.number} created in ${GOVERNANCE_REPO}. Review and merge after CI validation.`)
    } catch (error) { setNotice(`GitHub publish failed: ${error.message}`) }
    finally { setPublishing(false) }
  }
  const importRef = useRef(null)
  const yamlRef = useRef(null)
  const active = draftContract?.id === activeId ? draftContract : contracts.find(c => c.id === activeId)
  const filtered = contracts.filter(c => c.name.toLowerCase().includes(search.toLowerCase()))
  const selectedYaml = active ? toYaml(active) : ''
  const update = updater => {
    if (draftContract?.id === activeId) setDraftContract(current => updater(clone(current)))
    else { const current = contracts.find(c => c.id === activeId); if (current) setDraftContract(updater(clone(current))) }
    setValidation(null)
  }
  const replaceContract = contract => { setDraftContract(contract); setValidation(null) }
  const updateField = (key, value) => update(c => ({ ...c, [key]: value }))
  const updateItem = (kind, index, key, value) => update(c => { c[kind][index][key] = value; return c })
  const addContract = (child, selectedParent = null) => {
    const prefix = child ? `${selectedParent?.name || active?.name || 'cdo'}.new_concept` : 'new_contract'
    const base = prefix; let name = base; let suffix = 2
    while (contracts.some(c => c.name === name)) name = `${base}_${suffix++}`
    const parent = selectedParent || (active && contracts.some(c => c.id === active.id) ? active : null) || contracts.find(c => c.name === 'cdo.all') || contracts.find(c => !c.uses)
    // Prefill a new child's inherited selections from the parent already chosen
    // on the graph. Users can uncheck individual definitions in the child editor.
    const inherited = parent
      ? parent.uses
        ? { attributes: [...(parent.include?.attributes || [])], metrics: [...(parent.include?.metrics || [])] }
        : { attributes: (parent.attributes || []).map(a => a.name), metrics: (parent.metrics || []).map(m => m.name) }
      : { attributes: [], metrics: [] }
    const item = { id: name, name, version: 1, description: '', uses: child && parent ? { name: parent.name, version: parent.version } : null, include: child ? inherited : null, attributes: [], metrics: [] }
    setYamlEditorIssue(''); setDraftContract(item); setActiveId(item.id); setView('edit'); setShowYaml(true); setNotice('Unpublished editor draft. Publish through a PR; it appears in the catalog only after merge.'); setValidation(null)
  }
  const removeContract = id => {
    if (contracts.some(c => c.uses?.name === contracts.find(x => x.id === id)?.name)) { setNotice('Cannot remove this contract: a child contract depends on it.'); return }
    setNotice('The catalog is GitHub-only. Remove contracts through a governance repository pull request.')
  }
  const open = id => { setYamlEditorIssue(''); setDraftContract(null); setActiveId(id); setView('edit'); setShowYaml(true); setValidation(null); setNotice('') }
  const importContract = async e => {
    const f = e.target.files?.[0]; if (!f) return
    try {
      const raw = yaml.load(await f.text())
      if (!raw || typeof raw !== 'object' || !raw.name || !raw.version) throw Error('Expected a contract with name and version.')
      const child = Boolean(raw.uses)
      const c = { id: `import-${Date.now()}`, name: raw.name, version: Number(raw.version), description: raw.description || '', uses: child ? raw.uses : null, include: child ? { attributes: raw.include?.attributes || [], metrics: raw.include?.metrics || [] } : null, attributes: child ? [] : raw.attributes || [], metrics: child ? [] : raw.metrics || [] }
      const existing = contracts.find(x => x.name === c.name && Number(x.version) === Number(c.version))
      setYamlEditorIssue(''); setDraftContract({ ...c, id: existing?.id || c.id }); setActiveId(existing?.id || c.id); setView('edit'); setShowYaml(true)
      setNotice(`Imported ${f.name} into the editor only. It will not appear in the GitHub catalog until published and merged.`)
    } catch(err) { setNotice(`Import failed: ${err.message}`) }
    e.target.value = ''
  }
  useEffect(() => {
    const onEscape = event => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      // Leave text editing intact; first Escape releases focus.
      if (event.target instanceof HTMLElement &&
          (event.target.matches('input, textarea, select') || event.target.isContentEditable)) {
        event.target.blur()
        return
      }
      if (view === 'edit') {
        setView('canvas')
        setValidation(null)
      } else if (notice) {
        setNotice('')
      }
    }
    window.addEventListener('keydown', onEscape)
    return () => window.removeEventListener('keydown', onEscape)
  }, [view, notice])
  const cards = filtered
  return <div className="app-shell">
    <div className={`workspace ${sidebarCollapsed ? 'workspace-sidebar-collapsed' : ''}`}>
      <aside className="sidebar" aria-label="CDO contract explorer">
        <div className="sidebar-toggle-row">
          {!sidebarCollapsed && <div className="sidebar-heading"><span className="section-label">WORKSPACE</span></div>}
          <button type="button" className="sidebar-toggle icon-quiet"
            aria-label={sidebarCollapsed ? 'Expand contract explorer' : 'Collapse contract explorer'}
            aria-expanded={!sidebarCollapsed} title={sidebarCollapsed ? 'Expand left panel' : 'Collapse left panel'}
            onClick={() => setSidebarCollapsed(value => !value)}>
            {sidebarCollapsed ? <ChevronRight size={19}/> : <ChevronLeft size={19}/>}
          </button>
        </div>
        {!sidebarCollapsed && <>
          <div className="sidebar-library-head">
            <div className="sidebar-library-name"><FolderTree size={18}/><strong>Contracts</strong><span className="sidebar-count">{contracts.length}</span></div>
            <button type="button" className="sidebar-icon-action" disabled={syncingRegistry} title={`Refresh contracts from ${sourceConfig.repository} (${sourceConfig.branch})`} aria-label="Refresh contracts from GitHub" data-tooltip={`Refresh contracts from ${sourceConfig.repository} (${sourceConfig.branch})`} onClick={() => syncGitHub(githubToken)}>
              <RotateCcw size={16} className={syncingRegistry ? 'sidebar-spinning' : ''}/>
            </button>
          </div>
          <div className="sidebar-source-selector">
            <button type="button" className="sidebar-source-trigger" aria-expanded={sourceOpen}
              onClick={() => setSourceOpen(open => !open)} title="Choose the GitHub repository and branch used for this contract canvas">
              <Database size={14}/><span className="sidebar-source-details"><strong>{sourceConfig.repository}</strong><small>Branch: {sourceConfig.branch} · contracts/</small></span>
              {sourceOpen ? <ChevronLeft size={14}/> : <ChevronRight size={14}/>}
            </button>
            {sourceOpen && <form className="sidebar-source-form" onSubmit={event => {
              event.preventDefault()
              syncGitHub(githubToken, false, sourceDraft)
            }}>
              <label>GitHub repository (owner/repo)<input aria-label="Contract GitHub repository" value={sourceDraft.repository} onChange={event => setSourceDraft(v => ({ ...v, repository: event.target.value }))} required/></label>
              <label>Branch<input aria-label="Contract GitHub branch" value={sourceDraft.branch} onChange={event => setSourceDraft(v => ({ ...v, branch: event.target.value }))} required/></label>
              <label>GitHub token (optional for private repos)<input aria-label="Contract GitHub token" type="password" autoComplete="off" value={githubToken} onChange={event => setGithubToken(event.target.value)} placeholder="Read-only GitHub token"/></label>
              <button type="submit" disabled={syncingRegistry}>Load contracts</button>
              <small>Reads YAML from contracts/. Publishing still targets {GOVERNANCE_REPO}; loading another repository is read-only.</small>
            </form>}
          </div>
          <label className="search sidebar-search"><Search size={17}/><input aria-label="Search contracts" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search contracts..."/>{search && <button type="button" className="sidebar-clear-search" aria-label="Clear search" onClick={() => setSearch('')}><X size={14}/></button>}</label>
          {registryStatus && <p className="registry-sync-status" role="status">{registryStatus}</p>}
          <div className="sidebar-tree-region">
            <ContractExplorer contracts={contracts} search={search} activeId={activeId} onOpen={open} onRemove={null} onAddChild={parent => addContract(true, parent)}/>
          </div>
          <section className="sidebar-compositions" aria-label="Enterprise compositions">
            <div className="sidebar-library-head">
              <button type="button" className="sidebar-library-name sidebar-section-button"
                onClick={() => openComposition(compositionFiles[0] || COMPOSITION_PATH)}
                title="Open Enterprise Compositions">
                <GitBranch size={17}/><strong>Enterprise Compositions</strong>
                <span className="sidebar-count">{compositionFiles.length}</span>
              </button>
              <div className="sidebar-composition-actions">
                <button type="button" className="sidebar-icon-action" disabled={compositionLoading}
                  title="Refresh compositions from governance GitHub" aria-label="Refresh compositions"
                  onClick={() => refreshCompositionFiles(githubToken)}><RotateCcw size={15}/></button>
                <button type="button" className="sidebar-icon-action" title="Create enterprise composition"
                  aria-label="Create enterprise composition" onClick={newComposition}><Plus size={16}/></button>
              </div>
            </div>
            <nav className="sidebar-composition-list" aria-label="Saved enterprise compositions">
              {compositionFiles.map(file => <button type="button" key={file}
                className={'sidebar-composition-link' + (view === 'composition' && compositionFile === file ? ' selected' : '')}
                title={file} onClick={() => openComposition(file)}>
                <GitBranch size={14}/><span>{file.split('/').pop().replace(/\\.ya?ml$/, '')}</span>
              </button>)}
              {!compositionFiles.length && !compositionLoading && <p className="muted">No published compositions.</p>}
            </nav>
            {compositionError && <p className="sidebar-composition-error" role="status">{compositionError}</p>}
          </section>
          <div className="sidebar-bottom">
            <button className="sidebar-import-action" type="button" onClick={() => importRef.current?.click()}><Upload size={16}/> Import contract YAML</button>
            <input ref={importRef} accept=".yml,.yaml,text/yaml" type="file" hidden onChange={importContract}/>

          </div>
        </>}
      </aside>
      <main className={`main-content ${view === 'canvas' ? 'canvas-main-content' : ''}`}>
        {view !== 'edit' && <nav className="cdo-workspace-tabs" aria-label="CDO workspace views">
          <button type="button" className={view === 'canvas' ? 'active' : ''} aria-current={view === 'canvas' ? 'page' : undefined} onClick={() => setView('canvas')}><Network size={16}/> Contract Graph</button>
        </nav>}
        {notice && <div className="notice"><CircleAlert size={16}/><span>{notice}</span><button className="icon-quiet" onClick={() => setNotice('')}><X size={15}/></button></div>}
        {view === 'composition' ? <CompositionDesigner githubToken={githubToken}
          initialFile={compositionFile} openRequest={compositionOpenRequest}
          createRequest={compositionCreateRequest} onCreateHandled={() => setCompositionCreateRequest(0)}
          onCatalogChange={setCompositionFiles}
          onConnectGitHub={() => { setSourceOpen(true); setSidebarCollapsed(false); setNotice('Connect GitHub in the repository settings in the left panel (Contents and Pull requests: Read/Write).') }} onBack={() => setView('canvas')}/> : view === 'canvas' ? <>
          <div className="page-head"><h1>Contract Inheritance Graph</h1></div>
          <div className="graph-area"><ContractCanvas contracts={cards} onOpen={open} onCreateStandalone={() => addContract(false)} onCreateChild={parent => addContract(true, parent)}/></div>
        </> : active ? <ContractEditor
          active={active} contracts={contracts} selectedYaml={selectedYaml}
          validation={validation} setValidation={setValidation} setNotice={setNotice}
          showYaml={showYaml} setShowYaml={setShowYaml} yamlRef={yamlRef}
          onBack={() => { setView('canvas'); setValidation(null) }}
          update={update} updateField={updateField} updateItem={updateItem} onReplaceContract={replaceContract} onYamlIssueChange={setYamlEditorIssue} onConnectGitHub={() => { setSourceOpen(true); setSidebarCollapsed(false); setNotice('Connect a GitHub token with Contents and Pull requests write access in the repository settings.')}}
          githubToken={githubToken} setGithubToken={setGithubToken}
          publishing={publishing} publish={publish} publishedPR={publishedPR}
        /> : <p>Choose a contract to edit.</p>}
      </main>
    </div>
  </div>
}
export default App
