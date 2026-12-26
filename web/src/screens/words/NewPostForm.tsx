import { useState } from 'react'
import type { Post } from '@anvaya/shared'
import { Button } from '../../components/ui/Button'
import { call } from '../../api/index'
import { en } from '../../copy/en'

interface NewPostFormProps {
  onCreated: (post: Post) => void
}

export function NewPostForm({ onCreated }: NewPostFormProps) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function openForm() {
    setOpen(true)
    setText('')
    setError(null)
  }

  async function save() {
    if (text.trim().length === 0) return
    setSaving(true)
    setError(null)
    const result = await call('createPost', {
      text: text.trim(),
      mediaIds: [],
      happened: null,
      circleIds: [],
    })
    if (result.ok) {
      onCreated(result.data)
      setOpen(false)
      setText('')
    } else {
      setError(en.errors.internal)
    }
    setSaving(false)
  }

  if (!open) {
    return (
      <div style={{ marginTop: 24 }}>
        <Button variant="secondary" onClick={openForm}>
          {en.cocoon.addMemory}
        </Button>
      </div>
    )
  }

  return (
    <div style={{ marginTop: 24 }}>
      <textarea
        rows={4}
        maxLength={2000}
        placeholder={en.cocoon.memoryPlaceholder}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
        }}
        style={{
          width: '100%',
          fontSize: '1rem',
          padding: 12,
          borderRadius: 14,
          border: '1px solid var(--line)',
          marginBottom: 12,
        }}
      />
      {error !== null && <p style={{ color: 'var(--clay)', fontSize: '0.9rem' }}>{error}</p>}
      <div style={{ display: 'flex', gap: 8 }}>
        <Button
          disabled={text.trim().length === 0}
          loading={saving}
          onClick={() => {
            void save()
          }}
        >
          {en.actions.send}
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            setOpen(false)
          }}
        >
          {en.actions.cancel}
        </Button>
      </div>
    </div>
  )
}
