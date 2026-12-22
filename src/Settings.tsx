import { Select } from './components/ui/select'
import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { FolderOpen, Upload, Download, Save, Sun, Moon } from 'lucide-react'
import { Notice, notify } from './Feedback'
import { backupNow, choose, download, filename, supported, toggle } from './backup'
import { db, metadata, restore, mergeData, backupState, snapshot, save, DELETE_WORD } from './db'
import { DeleteField } from './DeleteConfirmation'
import { parseBackup, portable, message, tables, type Backup } from './model'
import { Modal, Panel, run, useTracker } from './ui'
import { displayDate } from './finance'
import { NotificationSettings } from './NotificationSettings'
import type { Reminders } from './push'

type Preview = { backup: Backup; revision: number; summary: ReturnType<typeof mergeData> }
export function Settings({ reminders }: { reminders: Reminders }) {
  const { data, ask } = useTracker()
  const m = useLiveQuery(metadata)
  const safety = useLiveQuery(() => db.snapshots.get('safety'))
  const [preview, show] = useState<Preview>()
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const [confirmed, confirmRestore] = useState(false)
  const [mode, setMode] = useState<'merge' | 'replace'>('merge')
  const [word, setWord] = useState('')
  const canRestore = confirmed && !busy && (mode === 'merge' || word === DELETE_WORD)
  const [error, setError] = useState('')
  const can = supported()
  async function load(file: File | Backup) {
    setBusy(true)
    setError('')
    try {
      const backup = parseBackup(file instanceof File ? await file.text() : JSON.stringify(file))
      const { data, meta } = await backupState()
      show({ backup, revision: meta.revision, summary: mergeData(data, backup.data) })
      setMode('merge')
      setWord('')
      confirmRestore(false)
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  async function apply() {
    if (!preview || !canRestore) return
    setBusy(true)
    try {
      await restore(preview.backup, mode, preview.revision, word)
      show(undefined)
      notify.success('Data restored. Automatic backups are paused.')
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  if (!m) return <p>Loading backup settings…</p>
  const active = can && m.enabled && !m.paused
  const pending = m.pending || m.filename !== filename()
  const working = m.status === 'Backup in Progress'
  async function enable() {
    if (m?.paused) {
      const resume = await ask({
        title: 'Resume automatic backups?',
        description: (
          <>
            Saldo will save your restored data in <strong>{m.folder?.name}</strong> and replace any
            existing backup for today.
          </>
        ),
        action: 'Resume backups',
      })
      if (!resume) return
    }
    run(() => toggle(true))
  }
  function chooseFolder() {
    run(() =>
      choose((name) =>
        ask({
          title: 'Enable daily backups?',
          description: (
            <>
              Saldo will save your data in <strong>{name}</strong> and replace any existing backup
              for today. Changes will update the same file throughout the day.
            </>
          ),
          action: 'Enable backups',
        }),
      ),
    )
  }
  return (
    <div className="stack">
      <Panel title="Preferences">
        <div className="between">
          Appearance
          <Select
            label="Appearance"
            variant="picker"
            align="end"
            value={data.settings[0].theme}
            onChange={(theme) =>
              run(() => save('settings', { id: 'preferences', theme: theme as 'light' | 'dark' }))
            }
            options={[
              { value: 'light', label: 'Light', icon: Sun },
              { value: 'dark', label: 'Dark', icon: Moon },
            ]}
          />
        </div>
      </Panel>
      <Panel title="Backup & Restore">
        <p className="muted">
          Saldo keeps financial records in this browser. Clearing site storage can erase them. Save
          a backup outside your browser and keep it private.
        </p>
        {!can ? (
          <Notice>
            Automatic backup is disabled. This browser cannot overwrite daily files in a folder.
            Export and import JSON manually. Repeat downloads may create numbered copies.
          </Notice>
        ) : m.paused ? (
          <Notice>
            Automatic backups are paused after import. Resume only when you’re ready to replace
            today’s file.
          </Notice>
        ) : !active ? (
          <Notice>
            Automatic backup is disabled. Choose a folder or export JSON to protect your records.
          </Notice>
        ) : null}
        <dl className="metadata" data-tour="backup-status">
          <dt>Backup folder</dt>
          <dd>{m.folder?.name ?? 'None selected'}</dd>
          <dt>Last successful backup</dt>
          <dd>{m.last ? displayDate(m.last, 'MMM d, yyyy · h:mm:ss a') : 'Never'}</dd>
          <dt>Current backup filename</dt>
          <dd>{filename()}</dd>
          <dt>Backup status</dt>
          <dd>{can ? m.status : 'Backup Disabled'}</dd>
          <dt>Pending changes</dt>
          <dd>{pending ? 'Yes' : 'No'}</dd>
        </dl>
        {m.error && <Notice error>{m.error}</Notice>}
        {can && (
          <>
            <div className="inline-actions my-4">
              <button className="btn" disabled={working} onClick={chooseFolder}>
                <FolderOpen />
                Choose Backup Folder
              </button>
              {m.status === 'Permission Required' && (
                <button className="btn" onClick={enable}>
                  Grant permission
                </button>
              )}
              <button
                className="btn primary"
                disabled={!m.folder || working || m.paused}
                onClick={() => run(() => backupNow())}
              >
                <Save />
                {working ? 'Writing…' : 'Backup Now'}
              </button>
            </div>
            <label className="inline-actions">
              <input
                type="checkbox"
                disabled={!m.folder || working}
                checked={active}
                onChange={() => (active ? run(() => toggle(false)) : enable())}
              />
              Enable Automatic Backup
            </label>
            <p className="muted mt-2">
              Changes update one file per local day. Backups run while Saldo is open and folder
              permission is available.
            </p>
          </>
        )}
        <hr className="my-6" />
        <h3>Manual backups</h3>
        <p className="muted my-3">
          JSON includes receipts and all accounts. Files are unencrypted. Importing requires a
          preview and confirmation.
        </p>
        <div className="inline-actions" data-tour="manual-backup">
          <button
            className="btn"
            onClick={() =>
              run(async () => download(filename(), JSON.stringify(portable(await snapshot()))))
            }
          >
            <Download />
            Export JSON
          </button>
          <button className="btn" disabled={busy} onClick={() => input.current?.click()}>
            <Upload />
            {busy ? 'Reading…' : 'Import JSON'}
          </button>
          <input
            type="file"
            hidden
            ref={input}
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void load(file)
            }}
          />
          {safety && (
            <button className="link" onClick={() => load(safety.content)}>
              Restore safety snapshot ({displayDate(safety.content.exportedAt, 'MMM d, h:mm a')})
            </button>
          )}
        </div>
        {!preview && error && <Notice error>{error}</Notice>}
      </Panel>
      <NotificationSettings reminders={reminders} />
      {preview && (
        <Modal
          title="Import backup"
          close={() => {
            if (!busy) {
              show(undefined)
              setError('')
            }
          }}
        >
          <p>Exported {displayDate(preview.backup.exportedAt, 'MMM d, yyyy · h:mm a')} · PHP</p>
          <div className="preview">
            {tables.map((k) => (
              <div key={k} className="between capitalize">
                <span>{k.replace(/([A-Z])/g, ' $1')}</span>
                <strong>{preview.backup.data[k].length}</strong>
              </div>
            ))}
          </div>
          <Select
            label="Restore method"
            value={mode}
            onChange={(value) => {
              setMode(value as typeof mode)
              setWord('')
              confirmRestore(false)
            }}
            options={[
              { value: 'merge', label: 'Merge data' },
              { value: 'replace', label: 'Replace all data' },
            ]}
          />
          {mode === 'merge' ? (
            <p>
              {preview.summary.added} new records, {preview.summary.duplicates} duplicates,{' '}
              {preview.summary.conflicts} conflicts. Existing IDs and monthly limits win. Invalid
              relationships cancel the import.
            </p>
          ) : (
            <Notice>
              All records will be replaced. A safety snapshot of your current data will replace the
              previous snapshot in this browser.
            </Notice>
          )}
          <label className="flex gap-3 items-start">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => confirmRestore(e.target.checked)}
            />
            I confirm {mode === 'merge' ? 'merging these records' : 'replacing all existing data'}.
            Automatic backups will pause.
          </label>
          {error && <Notice error>{error}</Notice>}
          {mode === 'replace' && <DeleteField value={word} onChange={setWord} disabled={busy} />}
          <button
            className={mode === 'replace' ? 'btn destructive' : 'btn primary'}
            disabled={!canRestore}
            onClick={apply}
          >
            {busy ? 'Restoring…' : 'Restore data'}
          </button>
        </Modal>
      )}
    </div>
  )
}
