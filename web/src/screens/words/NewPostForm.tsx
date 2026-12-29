import { useState } from 'react'
import type { Post } from '@anvaya/shared'
import { Button } from '../../components/ui/Button'
import { Recorder } from '../../components/media/Recorder'
import { call } from '../../api/index'
import { en } from '../../copy/en'

interface NewPostFormProps {
  onCreated: (post: Post) => void
}

type Phase = 'closed' | 'voice' | 'uploading' | 'transcribing' | 'reviewing' | 'type' | 'saving'

function todayHappened() {
  const d = new Date()
  return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() }
}

async function uploadVoice(blob: Blob, mime: string): Promise<string | null> {
  const started = await call('startMedia', {
    kind: 'voice',
    contentType: mime,
    bytes: blob.size,
  })
  if (!started.ok) return null
  const { mediaId, uploadUrl } = started.data
  const put = await fetch(uploadUrl, { method: 'PUT', body: blob, headers: { 'Content-Type': mime } })
  if (!put.ok) return null
  const finished = await call('finishMedia', { mediaId, status: 'sent' })
  return finished.ok ? mediaId : null
}

async function pollDraft(draftId: string): Promise<string | null> {
  for (let i = 0; i < 30; i++) {
    await new Promise<void>((r) => setTimeout(r, 2000))
    const result = await call('seeLetterDraft', { draftId })
    if (!result.ok) return null
    if (result.data.status === 'ready') return result.data.text ?? ''
    if (result.data.status !== 'working') return null
  }
  return null
}

export function NewPostForm({ onCreated }: NewPostFormProps) {
  const [phase, setPhase] = useState<Phase>('closed')
  const [draftText, setDraftText] = useState('')
  const [error, setError] = useState<string | null>(null)

  function open() {
    setPhase('voice')
    setDraftText('')
    setError(null)
  }

  function close() {
    setPhase('closed')
    setError(null)
  }

  async function handleRecorded(blob: Blob, mime: string) {
    setPhase('uploading')
    setError(null)
    const mediaId = await uploadVoice(blob, mime)
    if (mediaId === null) {
      setError(en.errors.internal)
      setPhase('voice')
      return
    }
    setPhase('transcribing')
    const draft = await call('startLetterDraft', { mediaIds: [mediaId] })
    if (!draft.ok) {
      setError(en.errors.internal)
      setPhase('voice')
      return
    }
    if (draft.data.status === 'ready') {
      setDraftText(draft.data.text ?? '')
      setPhase('reviewing')
      return
    }
    const text = await pollDraft(draft.data.id)
    if (text === null) {
      setError(en.errors.internal)
      setPhase('voice')
      return
    }
    setDraftText(text)
    setPhase('reviewing')
  }

  async function save(text: string) {
    if (text.trim().length === 0) return
    setPhase('saving')
    setError(null)
    const result = await call('createPost', {
      text: text.trim(),
      mediaIds: [],
      happened: todayHappened(),
      circleIds: [],
    })
    if (result.ok) {
      onCreated(result.data)
      setPhase('closed')
      setDraftText('')
    } else {
      setError(en.errors.internal)
      setPhase(draftText ? 'reviewing' : 'type')
    }
  }

  if (phase === 'closed') {
    return (
      <div style={{ marginTop: 24 }}>
        <Button variant="secondary" onClick={open}>
          {en.nav.addMemory}
        </Button>
      </div>
    )
  }

  const loadingLabel: Partial<Record<Phase, string>> = {
    uploading: en.cocoon.uploading,
    transcribing: en.cocoon.transcribing,
  }
  const activeLoadingLabel = loadingLabel[phase]
  if (activeLoadingLabel !== undefined) {
    return (
      <div style={{ marginTop: 24, textAlign: 'center', padding: '24px 0' }}>
        <p style={{ color: 'var(--soft-ink)', fontSize: '1rem' }}>{activeLoadingLabel}</p>
      </div>
    )
  }

  if (phase === 'voice') {
    return (
      <div style={{ marginTop: 24 }}>
        <p style={{ fontFamily: 'Georgia, serif', fontSize: '1.2rem', color: 'var(--ink)', margin: '0 0 20px' }}>
          {en.cocoon.howWasYourDay}
        </p>
        {error !== null && <p style={{ color: 'var(--clay)', fontSize: '0.9rem', marginBottom: 8 }}>{error}</p>}
        <Recorder
          onRecorded={(blob, mime) => {
            void handleRecorded(blob, mime)
          }}
          onCancel={close}
        />
        <div style={{ marginTop: 16 }}>
          <button
            className="screen-link"
            onClick={() => {
              setPhase('type')
            }}
          >
            {en.cocoon.typeInstead}
          </button>
        </div>
      </div>
    )
  }

  if (phase === 'reviewing' || phase === 'type') {
    return (
      <div style={{ marginTop: 24 }}>
        {phase === 'reviewing' && (
          <p style={{ fontSize: '0.85rem', color: 'var(--soft-ink)', margin: '0 0 8px' }}>{en.cocoon.reviewWords}</p>
        )}
        <textarea
          rows={5}
          maxLength={2000}
          placeholder={en.cocoon.memoryPlaceholder}
          value={draftText}
          autoFocus
          onChange={(e) => {
            setDraftText(e.target.value)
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
            disabled={draftText.trim().length === 0}
            loading={false}
            onClick={() => {
              void save(draftText)
            }}
          >
            {en.actions.send}
          </Button>
          <Button variant="secondary" onClick={close}>
            {en.actions.cancel}
          </Button>
        </div>
      </div>
    )
  }

  return null
}
