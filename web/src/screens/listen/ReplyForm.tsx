import { useState } from 'react'
import type { AudioContentType } from '@anvaya/shared'
import { Button } from '../../components/ui/Button'
import { Recorder } from '../../components/media/Recorder'
import { call } from '../../api/index'
import { en } from '../../copy/en'

interface ReplyFormProps {
  threadId: string
  onReplied: () => void
  heading?: string
}

async function buildReplySaid(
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

export function ReplyForm({ threadId, onReplied, heading }: ReplyFormProps) {
  const [activeTab, setActiveTab] = useState<'type' | 'record'>('type')
  const [text, setText] = useState('')
  const [blob, setBlob] = useState<Blob | null>(null)
  const [mime, setMime] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const hasRecording = activeTab === 'record' && blob !== null
  const canSend = activeTab === 'type' ? text.trim().length > 0 : blob !== null

  async function send(aiAllowed?: boolean) {
    setSending(true)
    setError(null)
    try {
      if (aiAllowed !== undefined) {
        await call('setConsent', { kind: 'ai_processing', granted: aiAllowed })
      }
      const said = await buildReplySaid(activeTab, text, blob, mime)
      if (said === null) {
        setError(en.errors.internal)
        setSending(false)
        return
      }
      const result = await call('reply', { threadId, said })
      if (result.ok) {
        setText('')
        setBlob(null)
        onReplied()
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
    <div>
      <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1rem', margin: '24px 0 8px' }}>
        {heading ?? en.listen.replyHeading}
      </h3>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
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
          rows={3}
          maxLength={1000}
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
      {error !== null && <p style={{ color: 'var(--clay)', fontSize: '0.9rem' }}>{error}</p>}
      {hasRecording ? (
        <div style={{ marginTop: 8 }}>
          <p style={{ fontFamily: 'Georgia, serif', fontSize: '1rem', color: 'var(--ink)', margin: '0 0 12px' }}>
            {en.ask.consentQuestion}
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Button
              loading={sending}
              onClick={() => {
                void send(true)
              }}
            >
              {en.answer.consentYes}
            </Button>
            <Button
              variant="secondary"
              loading={sending}
              onClick={() => {
                void send(false)
              }}
            >
              {en.answer.consentNo}
            </Button>
          </div>
        </div>
      ) : (
        <Button
          disabled={!canSend}
          loading={sending}
          onClick={() => {
            void send()
          }}
        >
          {en.listen.sendReply}
        </Button>
      )}
    </div>
  )
}
