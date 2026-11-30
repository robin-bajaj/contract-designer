import React, { useState } from 'react'
import { ChevronLeft, ChevronRight, Database, GitBranch, RefreshCw } from 'lucide-react'
import ProjectFileTree from './ProjectFileTree.jsx'

/** Shared CDO-style navigation frame for every team role, including editors and settings. */
export default function TeamWorkspaceFrame({
  roleLabel, connection, files = [], openedPath, catalogLoading = false,
  catalogError = '', creating = false, connecting = false,
  onOpenFile, onShowProject, onCreateModel, onRefresh, onManageConnections, children,
}) {
  const [collapsed, setCollapsed] = useState(false)
  return <div className={`workspace team-workspace-shell ${collapsed ? 'workspace-sidebar-collapsed' : ''}`}>
    <aside className="sidebar team-workspace-sidebar" aria-label={roleLabel + ' workspace navigation'}>
      <div className="sidebar-toggle-row">
        {!collapsed && <span className="section-label">WORKSPACE</span>}
        <button type="button" className="sidebar-toggle icon-quiet"
          aria-label={collapsed ? 'Expand team sidebar' : 'Collapse team sidebar'}
          aria-expanded={!collapsed} title={collapsed ? 'Expand left panel' : 'Collapse left panel'}
          onClick={() => setCollapsed(value => !value)}>
          {collapsed ? <ChevronRight size={19}/> : <ChevronLeft size={19}/>}
        </button>
      </div>
      {!collapsed && <>
        <div className="sidebar-library-head">
          <div className="sidebar-library-name"><Database size={18}/><strong>Connected dbt Project</strong></div>
          <button type="button" className="sidebar-icon-action" disabled={catalogLoading}
            title="Refresh project files and semantic models" aria-label="Refresh project files"
            onClick={onRefresh}><RefreshCw size={16}/></button>
        </div>
        <div className="sidebar-source-selector">
          <button type="button" className="sidebar-source-trigger" onClick={onShowProject}
            title="View connected dbt project overview">
            <Database size={15}/>
            <span className="sidebar-source-details">
              <strong>{connection?.projectName || 'Connect existing dbt project'}</strong>
              <small>{connection?.repository || 'No project connected'}</small>
            </span>
            <ChevronRight size={14}/>
          </button>
        </div>
        <div className="team-sidebar-files">
          {connection
            ? <ProjectFileTree paths={files} activePath={openedPath}
                onOpen={onOpenFile} onCreate={onCreateModel}/>
            : <p className="team-sidebar-hint">Connect your dbt project to browse its files.</p>}
          {catalogError && <p className="team-sidebar-hint" role="status">{catalogError}</p>}
        </div>
        <div className="sidebar-bottom team-sidebar-bottom">
          <button type="button" className="sidebar-import-action" onClick={onManageConnections}>
            <GitBranch size={16}/> Manage connections
          </button>
        </div>
      </>}
    </aside>
    <main className="main-content team-main-content">{children}</main>
  </div>
}
