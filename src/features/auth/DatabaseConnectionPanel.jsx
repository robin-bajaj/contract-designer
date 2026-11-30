import React, { useEffect, useState } from 'react'
import { CheckCircle2, Database, PlugZap, ShieldCheck, Unplug } from 'lucide-react'
import {
  leadDatabaseStatus, leadDatabaseTest, leadDatabaseConnect, leadDatabaseDisconnect,
} from '../../services/portal/projectConnectionApi.js'

/** Future central-validator warehouse connection; never stores credentials in browser storage. */
export default function DatabaseConnectionPanel({ role }) {
  const [status, setStatus] = useState(null)
  const [host, setHost] = useState('')
  const [port, setPort] = useState('5432')
  const [database, setDatabase] = useState('')
  const [schema, setSchema] = useState('public')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [sslmode, setSslmode] = useState('require')
  const [verified, setVerified] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let active = true
    leadDatabaseStatus(role).then(result => {
      if (active) setStatus(result.connection)
    }).catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [role])
  const clearVerified = setter => value => {
    setter(value); setVerified(false); setError(''); setNotice('')
  }
  const details = () => ({
    role, engine: 'postgresql', host: host.trim(), port: Number(port),
    database: database.trim(), schema: schema.trim(),
    username: username.trim(), password, sslmode,
  })
  const run = async save => {
    setBusy(true); setError(''); setNotice('')
    try {
      if (save) {
        const result = await leadDatabaseConnect(details())
        setStatus(result.connection)
        setPassword('')
        setVerified(false)
        setNotice('Database connection verified and saved securely.')
      } else {
        await leadDatabaseTest(details())
        setVerified(true)
        setNotice('Connection verified. Save it to make it available to the future central validator.')
      }
    } catch (err) { setVerified(false); setError(err.message) }
    finally { setBusy(false) }
  }
  const disconnect = async () => {
    setBusy(true); setError(''); setNotice('')
    try {
      const result = await leadDatabaseDisconnect(role)
      setStatus(result.connection)
      setPassword('')
      setVerified(false)
      setNotice('Database connection disconnected.')
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }

  return <section className="project-connect-panel database-connection-panel" aria-label="Database connection">
    <h2><Database size={20}/> Database connection</h2>
    <p>Configure an optional <strong>read-only PostgreSQL connection</strong> for future centralized database validation. Existing dbt Cloud warehouse credentials are not copied or changed.</p>
    <div className="project-connect-summary">
      <div><strong>Engine</strong><span>PostgreSQL</span></div>
      <div><strong>Connection status</strong><span>{status?.connected ? 'Verified and saved' : 'Not connected'}</span></div>
      {status?.connected && <>
        <div><strong>Host</strong><span>{status.host}:{status.port}</span></div>
        <div><strong>Database / schema</strong><span>{status.database} / {status.schema}</span></div>
        <div><strong>User</strong><span>{status.username}</span></div>
        <div><strong>TLS</strong><span>{status.sslmode}</span></div>
      </>}
    </div>
    <form autoComplete="off" onSubmit={event => { event.preventDefault(); run(true) }}>
      <div className="project-connect-fields">
        <label>Host
          <input value={host} onChange={e => clearVerified(setHost)(e.target.value)}
            placeholder="ep-example.us-east-1.aws.neon.tech" required autoComplete="off"/>
        </label>
        <label>Port
          <input inputMode="numeric" type="number" min="1" max="65535" value={port}
            onChange={e => clearVerified(setPort)(e.target.value)} required/>
        </label>
        <label>Database
          <input value={database} onChange={e => clearVerified(setDatabase)(e.target.value)}
            placeholder="neondb" required autoComplete="off"/>
        </label>
        <label>Schema
          <input value={schema} onChange={e => clearVerified(setSchema)(e.target.value)}
            placeholder="public" required autoComplete="off"/>
        </label>
        <label>Read-only username
          <input value={username} onChange={e => clearVerified(setUsername)(e.target.value)}
            placeholder="validation_reader" required autoComplete="off"/>
        </label>
        <label>Password
          <input type="password" value={password} onChange={e => clearVerified(setPassword)(e.target.value)}
            placeholder="Database password" required autoComplete="new-password"/>
        </label>
        <label>SSL/TLS mode
          <select value={sslmode} onChange={e => clearVerified(setSslmode)(e.target.value)}>
            <option value="require">Require TLS</option>
            <option value="verify-full">Verify certificate + host</option>
          </select>
        </label>
      </div>
      <div className="database-connection-actions">
        <button type="button" className="outline" onClick={() => run(false)}
          disabled={busy || !host || !database || !username || !password || !schema || !port}>
          <PlugZap size={15}/>{busy ? 'Checking…' : 'Test connection'}
        </button>
        <button type="submit" className="primary"
          disabled={busy || !verified}>
          <ShieldCheck size={15}/>{busy ? 'Saving…' : 'Save database connection'}
        </button>
        {status?.connected && <button type="button" className="outline database-disconnect"
          disabled={busy} onClick={disconnect}><Unplug size={15}/> Disconnect</button>}
      </div>
    </form>
    {notice && <p className="project-connect-success" role="status"><CheckCircle2 size={15}/> {notice}</p>}
    {error && <p className="project-connect-error" role="alert">{error}</p>}
    <small>Use a dedicated least-privilege, read-only PostgreSQL account with access only to the required schemas. The password is sent to the localhost backend, encrypted at rest, and cleared after saving. No credentials are returned to the browser. This connection does not yet execute dbt builds or replace mandatory CI checks.</small>
  </section>
}
