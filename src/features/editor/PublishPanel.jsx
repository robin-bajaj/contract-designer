import React from 'react'
import { GitBranch, LockKeyhole } from 'lucide-react'
import { GOVERNANCE_REPO, registryFilename } from '../../services/github/githubPublish.js'

/** Use the configured source connection, never ask again for credentials in the editor. */
export default function PublishPanel({ contract, token, onPublish, onConnectGitHub, isPublishing, pullRequest }) {
  const validIdentity = /^[a-z][a-z0-9_.]*$/.test(contract.name) &&
    Number.isSafeInteger(Number(contract.version)) && Number(contract.version) > 0
  const path = validIdentity ? registryFilename(contract) : 'Set a valid contract name/version'
  const connected = Boolean(token?.trim())
  return <section className="github-publish-panel github-publish-compact" aria-label="GitHub publishing">
    <div className="github-publish-summary">
      <div><strong>Publish for review</strong><p className="muted">${GOVERNANCE_REPO} · ${path}</p></div>
      <div className="github-publish-controls">
        {!connected && <button type="button" className="outline" onClick={onConnectGitHub}><LockKeyhole size={15}/> Connect GitHub</button>}
        <button type="button" className="primary" onClick={onPublish} disabled={isPublishing || !connected || !validIdentity}>
          <GitBranch size={16}/>${isPublishing ? 'Creating PR...' : 'Create pull request'}
        </button>
      </div>
    </div>
    {!connected && <small className="muted">Public contracts load without a token. To publish, connect GitHub from the repository settings in the left panel (Contents and Pull requests: Read/Write).</small>}
    {pullRequest && <p><a href={pullRequest.url} target="_blank" rel="noopener noreferrer">Open pull request #${pullRequest.number}</a></p>}
  </section>
}
