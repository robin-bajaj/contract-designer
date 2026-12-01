import React,{useState,useEffect} from 'react'
import {ArrowLeft,CheckCircle2,Cloud,Database,GitBranch,Link2,ShieldCheck} from 'lucide-react'
import {leadDiscoverProjects,leadPreviewProject,leadConnectProject,leadGithubStatus,leadConnectGithubToken,leadDisconnectGithub} from '../../services/portal/projectConnectionApi.js'
import DatabaseConnectionPanel from './DatabaseConnectionPanel.jsx'
import './ProjectConnectionsAdmin.css'

/** Local POC dbt Cloud onboarding, without a redundant Team Lead code.
 * The role selector is not authentication. Do not expose this app publicly.
 * The dbt token stays in component memory and is erased after successful save.
 */
export default function ProjectConnectionsAdmin({role,onBack}) {
  const [apiHost,setApiHost]=useState('cloud.getdbt.com')
  const [accountId,setAccountId]=useState('')
  const [serviceToken,setServiceToken]=useState('')
  const [projects,setProjects]=useState([])
  const [projectId,setProjectId]=useState('')
  const [preview,setPreview]=useState(null)
  const [environmentId,setEnvironmentId]=useState('')
  const [saved,setSaved]=useState(null)
  const [loading,setLoading]=useState(false)
  const [error,setError]=useState('')
  const [github,setGithub]=useState(null)
  const [githubError,setGithubError]=useState('')
  const [githubLoading,setGithubLoading]=useState(false)
  const [githubToken,setGithubToken]=useState('')
  const [activeSection,setActiveSection]=useState('dbt')
  const refreshGithub=async()=>{try{setGithub(await leadGithubStatus(role));setGithubError('')}catch(e){setGithubError(e.message)}}
  useEffect(()=>{refreshGithub()},[role])
  const connectGithub=async(e)=>{
    e.preventDefault();setGithubLoading(true);setGithubError('')
    try {const result=await leadConnectGithubToken(role,githubToken);setGithub(result);setGithubToken('')}
    catch(e){setGithubError(e.message)}
    finally{setGithubLoading(false)}
  }
  const disconnectGithub=async()=>{setGithubLoading(true);setGithubError('')
    try{setGithub(await leadDisconnectGithub(role));setGithubToken('')}
    catch(e){setGithubError(e.message)}
    finally{setGithubLoading(false)}
  }
  const team = 'Team ' + role.replace(/^team-/, '').split('-').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' ')
  const details=()=>({role,apiHost:apiHost.trim().toLowerCase(),accountId:Number(accountId),serviceToken})
  const resetSelection=()=>{setProjects([]);setProjectId('');setPreview(null);setEnvironmentId('');setSaved(null);setError('')}

  const discover=async(e)=>{
    e.preventDefault();setLoading(true);setError('');setSaved(null)
    try {
      const result=await leadDiscoverProjects(details())
      setProjects(result.projects||[])
      setProjectId('');setPreview(null);setEnvironmentId('')
    } catch(e){setError(e.message)}
    finally{setLoading(false)}
  }
  const choose=async(value)=>{
    setProjectId(value);setPreview(null);setEnvironmentId('');setError('')
    if(!value) return
    setLoading(true)
    try {
      const result=await leadPreviewProject({...details(),projectId:Number(value)})
      setPreview(result.project)
      setEnvironmentId(result.project.environments?.[0]?.id ? String(result.project.environments[0].id) : '')
    }catch(e){setError(e.message)}
    finally{setLoading(false)}
  }
  const save=async()=>{
    setLoading(true);setError('')
    try{
      const result=await leadConnectProject({...details(),projectId:Number(projectId),environmentId:Number(environmentId)})
      setSaved(result.connection)
      await refreshGithub()
      setServiceToken('') // Never keep the token in the UI after success
      setProjects([])
      setPreview(null)
    }catch(e){setError(e.message)}
    finally{setLoading(false)}
  }
  return <main className="project-connect-screen">
    <div className="project-connect-heading">
      <button type="button" className="outline" onClick={onBack}><ArrowLeft size={15}/> Back to {team} workspace</button>
      <div><span className="team-label">{team.toUpperCase()} · PROJECT ONBOARDING</span>
        <h1>Manage Connections</h1>
        <p>Connect your existing dbt Cloud project, GitHub repository and optional read-only database. Team models remain owned by their team.</p>
      </div>
    </div>
    <nav className="project-connection-tabs" aria-label="Connection types">
      <button type="button" aria-current={activeSection === 'dbt' ? 'page' : undefined}
        className={activeSection === 'dbt' ? 'active' : ''} onClick={() => setActiveSection('dbt')}>
        <Cloud size={16}/> dbt Cloud
      </button>
      <button type="button" aria-current={activeSection === 'github' ? 'page' : undefined}
        className={activeSection === 'github' ? 'active' : ''} onClick={() => setActiveSection('github')}>
        <GitBranch size={16}/> GitHub
      </button>
      <button type="button" aria-current={activeSection === 'database' ? 'page' : undefined}
        className={activeSection === 'database' ? 'active' : ''} onClick={() => setActiveSection('database')}>
        <Database size={16}/> Database
      </button>
    </nav>
    {activeSection === 'dbt' && <>
    {saved ? <section className="project-connect-panel">
      <h2><CheckCircle2 size={20}/> Connection saved</h2>
      <div className="project-connect-connected"><CheckCircle2 size={19}/>
        <div><strong>{saved.projectName} · {saved.environmentName}</strong>
          <small>{saved.repository} · {saved.branch}</small></div>
      </div>
      <p>Project discovery is ready. The service token was encrypted on the server and cleared from this form.</p>
      <button type="button" className="primary" onClick={onBack}>View {team} models</button>
    </section> : <section className="project-connect-panel">
      <h2><ShieldCheck size={20}/> {team} dbt Cloud connection</h2>
      <p>Connect your account once. Your database credentials remain in dbt Cloud. Use a scoped service token with permission to read your dbt projects, environments and Git configuration.</p>
      <form onSubmit={discover}>
        <div className="project-connect-fields">
          <label>dbt Cloud API host
            <input value={apiHost} onChange={e=>{setApiHost(e.target.value);resetSelection()}} placeholder="cloud.getdbt.com or account.us1.dbt.com" required autoComplete="off"/>
          </label>
          <label>dbt Cloud account ID
            <input type="number" min="1" step="1" value={accountId} onChange={e=>{setAccountId(e.target.value);resetSelection()}} placeholder="Account ID" required/>
          </label>
          <label>dbt Cloud service token
            <input type="password" autoComplete="off" value={serviceToken} onChange={e=>{setServiceToken(e.target.value);resetSelection()}} placeholder="Paste scoped service token" required/>
          </label>
        </div>
        <button className="primary" type="submit" disabled={loading||!accountId||!serviceToken||!apiHost}>
          {loading?'Verifying with dbt Cloud…':'Discover dbt projects'}
        </button>
      </form>
      {projects.length>0 && <div className="project-connect-fields">
        <label>Existing dbt Cloud project
          <select value={projectId} onChange={e=>choose(e.target.value)} disabled={loading}>
            <option value="">Choose project…</option>
            {projects.map(project=><option value={project.id} key={project.id}>{project.name} (#{project.id})</option>)}
          </select>
        </label>
        {preview && <label>Environment
          <select value={environmentId} onChange={e=>setEnvironmentId(e.target.value)}>
            <option value="">Choose environment…</option>
            {preview.environments.map(env=><option value={env.id} key={env.id}>{env.name}</option>)}
          </select>
        </label>}
      </div>}
      {preview && <div className="project-connect-summary">
        <div><strong>Project</strong><span>{preview.name}</span></div>
        <div><strong>Verified GitHub repository</strong><span>{preview.repository}</span></div>
        <div><strong>Branch</strong><span>{preview.defaultBranch}</span></div>
        <div><strong>Project folder</strong><span>{preview.subdirectory||'Repository root'}</span></div>
        <p>We will read the project's committed models. The database connection is managed by dbt Cloud.</p>
      </div>}
      {preview && <button type="button" className="primary" disabled={loading||!environmentId} onClick={save}>
        <Link2 size={15}/>{loading?'Saving connection…':`Connect to ${team}`}
      </button>}
      {error && <p className="project-connect-error" role="alert">{error}</p>}
      <small>Local development only: this screen has no sign-in or Team Lead authentication. Do not expose the portal publicly. Production requires company SSO and team permissions. Service tokens are encrypted server-side, and never saved to browser storage.</small>
    </section>}
    </>}
    {activeSection === 'github' && <>
    <section className="project-connect-panel" aria-label="GitHub token connection">
      <h2><GitBranch size={20}/> GitHub repository access</h2>
      <p>Connect the exact repository already linked to this team's dbt project. Use a fine-grained GitHub personal access token restricted to that repository. For browsing, grant <strong>Contents: Read-only</strong>. To create model pull requests, grant <strong>Contents: Read and write</strong> and <strong>Pull requests: Read and write</strong>.</p>
      <div className="project-connect-summary">
        <div><strong>Linked repository</strong><span>{github?.repository||'Connect a dbt project first'}</span></div>
        <div><strong>GitHub access</strong><span>{github?.connected?'Connected (encrypted server-side)':'Not connected'}</span></div>
      </div>
      {github?.repository && !github?.connected && <form onSubmit={connectGithub}>
        <div className="project-connect-fields">
          <label>GitHub fine-grained personal access token
            <input type="password" value={githubToken} autoComplete="off" required
              onChange={e=>{setGithubToken(e.target.value);setGithubError('')}}
              placeholder="Paste token (stored encrypted server-side)"/>
          </label>
        </div>
        <button type="submit" className="primary" disabled={githubLoading||!githubToken.trim()}>
          <CheckCircle2 size={15}/>{githubLoading?'Checking repository access…':'Connect GitHub'}
        </button>
      </form>}
      {github?.connected && <button type="button" className="outline" disabled={githubLoading} onClick={disconnectGithub}>
        Disconnect GitHub
      </button>}
      {githubError && <p className="project-connect-error" role="alert">{githubError}</p>}
      <small>Generate a <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">fine-grained GitHub token</a> with access only to the repository above. The token is verified against GitHub, encrypted on the local backend and erased from the form after success. No GitHub token is stored in browser storage. This localhost POC has no authentication; do not deploy publicly. PR publishing is not enabled yet.</small>
    </section>
    </>}
    {activeSection === 'database' && <DatabaseConnectionPanel role={role}/>}
    <p className="project-connect-footnote">
      Connections are stored on the local backend. Database credentials prepare a future central validator;
      dbt builds and CI enforcement remain unchanged.
    </p>
  </main>
}
