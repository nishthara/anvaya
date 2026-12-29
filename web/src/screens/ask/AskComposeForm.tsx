import { useState, useEffect } from 'react'
import type { AudioContentType, Child } from '@anvaya/shared'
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
  child: Child | null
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
    const putRes = await fetch(upload.data.uploadUrl, { method: 'PUT', body: blob, headers: { 'Content-Type': mime } })
    if (!putRes.ok) return null
    return { kind: 'audio', audioId: upload.data.audioId }
  }
  return { kind: 'text', text: text.trim() }
}

async function loadSuggestions(circleId: string, memberId: string, myId: string | null): Promise<string[]> {
  const threads = await call('seeThreads', { circleId, waiting: false, limit: 20 })
  if (!threads.ok) return []
  const relevant = threads.data.items.filter(
    (t) => (t.askedBy === myId && t.tellerId === memberId) || (t.tellerId === myId && t.askedBy === memberId),
  )
  if (relevant.length === 0) return []
  const first = relevant[0]
  if (first === undefined) return []
  const thread = await call('seeThread', { threadId: first.id })
  if (!thread.ok) return []
  const suggestions: string[] = []
  for (const turn of thread.data.turns) {
    const q = turn.understanding?.nextQuestion
    if (q) suggestions.push(q)
  }
  return suggestions
}

interface TabSwitcherProps {
  activeTab: 'type' | 'record'
  onTabChange: (tab: 'type' | 'record') => void
}

function TabSwitcher({ activeTab, onTabChange }: TabSwitcherProps) {
  return (
    <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
      <button
        className={activeTab === 'type' ? 'btn btn-primary' : 'btn btn-secondary'}
        onClick={() => {
          onTabChange('type')
        }}
      >
        {en.ask.typeTab}
      </button>
      <button
        className={activeTab === 'record' ? 'btn btn-primary' : 'btn btn-secondary'}
        onClick={() => {
          onTabChange('record')
        }}
      >
        {en.ask.recordTab}
      </button>
    </div>
  )
}

interface QuestionInputProps {
  activeTab: 'type' | 'record'
  text: string
  onTextChange: (t: string) => void
  onRecorded: (b: Blob, m: string) => void
  onCancel: () => void
}

function QuestionInput({ activeTab, text, onTextChange, onRecorded, onCancel }: QuestionInputProps) {
  if (activeTab === 'record') {
    return <Recorder onRecorded={onRecorded} onCancel={onCancel} />
  }
  return (
    <textarea
      className="screen-form"
      rows={4}
      maxLength={1000}
      placeholder={en.ask.placeholder}
      value={text}
      onChange={(e) => {
        onTextChange(e.target.value)
      }}
      style={{ width: '100%', fontSize: '1rem', padding: 12, borderRadius: 14, border: '1px solid var(--line)' }}
    />
  )
}

export function AskComposeForm({ chosen, child, onBack, onSent }: ComposeProps) {
  const [activeTab, setActiveTab] = useState<'type' | 'record'>('type')
  const [text, setText] = useState('')
  const [blob, setBlob] = useState<Blob | null>(null)
  const [mime, setMime] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [suggestions, setSuggestions] = useState<string[]>([])

  const isChildAsking = child !== null
  const hasRecording = activeTab === 'record' && blob !== null
  const canSend = activeTab === 'type' ? text.trim().length > 0 : blob !== null

  useEffect(() => {
    void (async () => {
      const me = await call('seeProfile', {})
      const id = me.ok ? me.data.id : null
      const found = await loadSuggestions(chosen.circleId, chosen.memberId, id)
      setSuggestions(found)
    })()
  }, [chosen.circleId, chosen.memberId])

  function finalText(): string {
    const base = text.trim()
    if (isChildAsking) return `${child.name} ${en.ask.childAsksPrefix} ${base}`
    return base
  }

  async function send(aiAllowed?: boolean) {
    setSending(true)
    setError(null)
    try {
      if (aiAllowed !== undefined) {
        await call('setConsent', { kind: 'ai_processing', granted: aiAllowed })
      }
      const questionText = finalText()
      const said = isChildAsking
        ? { kind: 'text' as const, text: questionText }
        : await buildSaid(activeTab, questionText, blob, mime)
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
        {isChildAsking
          ? en.ask.childAskingHeading(child.name, chosen.memberName)
          : en.ask.askHeading(chosen.memberName)}
      </h2>

      {suggestions.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <p style={{ fontSize: '0.85rem', color: 'var(--soft-ink)', margin: '0 0 8px' }}>{en.ask.suggestedLabel}</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {suggestions.map((s, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setText(s)
                  setActiveTab('type')
                }}
                style={{
                  background: 'var(--card)',
                  border: '1px solid var(--line)',
                  borderRadius: 14,
                  padding: '10px 14px',
                  cursor: 'pointer',
                  textAlign: 'left',
                  fontSize: '0.95rem',
                  color: 'var(--ink)',
                  lineHeight: 1.4,
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {!isChildAsking && (
        <>
          <TabSwitcher activeTab={activeTab} onTabChange={setActiveTab} />
          <QuestionInput
            activeTab={activeTab}
            text={text}
            onTextChange={setText}
            onRecorded={(b, m) => {
              setBlob(b)
              setMime(m)
            }}
            onCancel={() => {
              setBlob(null)
            }}
          />
        </>
      )}

      {isChildAsking && (
        <>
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
          {text.trim().length > 0 && (
            <p style={{ fontSize: '0.85rem', color: 'var(--soft-ink)', margin: '8px 0 0' }}>
              {en.ask.circleSeesName(child.name)}
            </p>
          )}
        </>
      )}

      {error !== null && <p className="screen-error">{error}</p>}

      {hasRecording ? (
        <div style={{ marginTop: 16 }}>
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
      )}
    </div>
  )
}
