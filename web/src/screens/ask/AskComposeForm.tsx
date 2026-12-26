import { useState } from 'react'
import type { AudioContentType } from '@anvaya/shared'
import { Button } from '../../components/ui/Button'
import { Recorder } from '../../components/media/Recorder'
import { call } from '../../api/index'
import { en } from '../../copy/en'

export interface Chosen {
  memberId: string
  memberName: string
  circleId: string
}

interface ComposeProps {
  chosen: Chosen
  onBack: () => void
  onSent: (linkUrl: string) => void
}

async function buildSaid(
  activeTab: 'type' | 'record',
  text: string,
  blob: Blob | null,
  mime: string,
): Promise<{ kind: 'text'; text: string } | { kind: 'audio'; audioId: string } | null> {
  if (activeTab === 'record' && blob !== null) {
    const upload = await call('startUpload', { contentType: mime as AudioContentType })
    if (!upload.ok) return null
    await fetch(upload.data.uploadUrl, { method: 'PUT', body: blob, headers: { 'Content-Type': mime } })
    return { kind: 'audio', audioId: upload.data.audioId }
  }
  return { kind: 'text', text: text.trim() }
}

export function AskComposeForm({ chosen, onBack, onSent }: ComposeProps) {
  const [activeTab, setActiveTab] = useState<'type' | 'record'>('type')
  const [text, setText] = useState('')
  const [blob, setBlob] = useState<Blob | null>(null)
  const [mime, setMime] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canSend = activeTab === 'type' ? text.trim().length > 0 : blob !== null

  async function send() {
    setSending(true)
    setError(null)
    try {
      const said = await buildSaid(activeTab, text, blob, mime)
      if (said === null) {
        setError(en.errors.internal)
        setSending(false)
        return
      }
      const result = await call('ask', {
        circleId: chosen.circleId,
        tellerId: chosen.memberId,
        question: said,
        withoutJoining: false,
      })
      if (result.ok) {
        onSent(result.data.linkUrl)
      } else {
        setError(en.errors.internal)
        setSending(false)
      }
    } catch {
      setError(en.errors.internal)
      setSending(false)
    }
  }

  return (
    <div className="screen">
      <h2 className="screen-heading" style={{ fontFamily: 'Georgia, serif' }}>
        Ask {chosen.memberName}
      </h2>
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <button
          className={`btn ${activeTab === 'type' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => {
            setActiveTab('type')
          }}
        >
          {en.ask.typeTab}
        </button>
        <button
          className={`btn ${activeTab === 'record' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => {
            setActiveTab('record')
          }}
        >
          {en.ask.recordTab}
        </button>
      </div>
      {activeTab === 'type' ? (
        <textarea
          className="screen-form"
          rows={4}
          maxLength={1000}
          placeholder={en.ask.placeholder}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
          }}
          style={{ width: '100%', fontSize: '1rem', padding: 12, borderRadius: 14, border: '1px solid var(--line)' }}
        />
      ) : (
        <Recorder
          onRecorded={(b, m) => {
            setBlob(b)
            setMime(m)
          }}
          onCancel={() => {
            setBlob(null)
          }}
        />
      )}
      {error !== null && <p className="screen-error">{error}</p>}
      <div className="screen-actions">
        <Button
          disabled={!canSend}
          loading={sending}
          onClick={() => {
            void send()
          }}
        >
          {en.actions.send}
        </Button>
        <button className="screen-link" onClick={onBack}>
          {en.actions.back}
        </button>
      </div>
    </div>
  )
}
