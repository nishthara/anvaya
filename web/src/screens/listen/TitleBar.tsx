import { useState } from 'react'
import { en } from '../../copy/en'

interface TitleBarProps {
  title: string
  canEdit: boolean
  onSave: (newTitle: string) => Promise<void>
}

export function TitleBar({ title, canEdit, onSave }: TitleBarProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)

  if (editing) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
        <input
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value)
          }}
          maxLength={200}
          autoFocus
          style={{
            flex: 1,
            fontSize: '1.1rem',
            fontFamily: 'Georgia, serif',
            padding: '6px 10px',
            borderRadius: 8,
            border: '1px solid var(--line)',
            background: 'var(--paper)',
            color: 'var(--ink)',
          }}
        />
        <button
          className="screen-link"
          onClick={() => {
            setSaving(true)
            void onSave(draft).finally(() => {
              setSaving(false)
              setEditing(false)
            })
          }}
          disabled={saving || draft.trim().length === 0}
        >
          {en.listen.saveTitle}
        </button>
        <button
          className="screen-link"
          onClick={() => {
            setEditing(false)
          }}
        >
          {en.actions.cancel}
        </button>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
      <h2 style={{ fontFamily: 'Georgia, serif', fontSize: '1.3rem', margin: 0, flex: 1 }}>{title}</h2>
      {canEdit && (
        <button
          type="button"
          aria-label={en.listen.editTitle}
          onClick={() => {
            setDraft(title)
            setEditing(true)
          }}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: 'var(--soft-ink)',
            fontSize: '1.1rem',
            padding: '4px 6px',
            lineHeight: 1,
          }}
        >
          ✏
        </button>
      )}
    </div>
  )
}
