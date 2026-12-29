import { useState } from 'react'
import type { Turn } from '@anvaya/shared'
import { Button } from '../../components/ui/Button'
import { AudioPlayer } from '../../components/media/AudioPlayer'
import { TrashIcon } from '../../components/ui/icons'
import { call } from '../../api/index'
import { en } from '../../copy/en'

interface TurnCardProps {
  turn: Turn
  authorName: string
  authorColor: string
  authorInitials: string
  canDelete: boolean
  onConfirm: () => void
  onReload: () => void
}

function kindLabel(kind: Turn['kind']): string {
  if (kind === 'question') return en.listen.question
  if (kind === 'story') return en.listen.story
  return en.listen.reply
}

function TranscriptToggle({ turn }: { turn: Turn }) {
  const [showWords, setShowWords] = useState(false)

  if (turn.understanding?.status !== 'ready' || turn.understanding.transcript === null) return null

  const words = turn.understanding.transcript.words.map((w) => w.text).join(' ')

  return (
    <div style={{ marginBottom: 8 }}>
      <button
        className="screen-link"
        style={{ fontSize: '0.9rem' }}
        onClick={() => {
          setShowWords((v) => !v)
        }}
      >
        {showWords ? en.listen.hideWords : en.listen.seeWords}
      </button>
      {showWords && (
        <p style={{ marginTop: 8, fontSize: '0.95rem', color: 'var(--soft-ink)', lineHeight: 1.6 }}>{words}</p>
      )}
    </div>
  )
}

function TranslationToggle({ turn }: { turn: Turn }) {
  const [show, setShow] = useState(false)

  if (turn.understanding?.status !== 'ready' || turn.understanding.translation.length === 0) return null

  const text = turn.understanding.translation.map((s) => s.text).join(' ')

  return (
    <div style={{ marginBottom: 8 }}>
      <button
        className="screen-link"
        style={{ fontSize: '0.9rem' }}
        onClick={() => {
          setShow((v) => !v)
        }}
      >
        {show ? en.listen.hideTranslation : en.listen.seeTranslation}
      </button>
      {show && <p style={{ marginTop: 8, fontSize: '0.95rem', color: 'var(--soft-ink)', lineHeight: 1.6 }}>{text}</p>}
    </div>
  )
}

export function TurnCard({
  turn,
  authorName,
  authorColor,
  authorInitials,
  canDelete,
  onConfirm,
  onReload,
}: TurnCardProps) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)

  function confirm() {
    setConfirming(true)
    onConfirm()
  }

  async function deleteTurn() {
    setDeleting(true)
    const result = await call('deleteTurn', { turnId: turn.id })
    if (result.ok) {
      onReload()
    } else {
      setDeleting(false)
    }
  }

  return (
    <div
      style={{
        background: 'var(--card)',
        borderRadius: 23,
        padding: '16px',
        marginBottom: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 12 }}>
        <div className="face face--md" style={{ background: authorColor, flexShrink: 0 }} aria-hidden="true">
          <span className="face-initials">{authorInitials}</span>
        </div>
        <div style={{ flex: 1 }}>
          <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--ink)', display: 'block' }}>
            {authorName}
          </span>
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              color: 'var(--soft-ink)',
            }}
          >
            {kindLabel(turn.kind)}
          </span>
        </div>
        {canDelete && (
          <button
            type="button"
            aria-label="Delete message"
            disabled={deleting}
            onClick={() => {
              void deleteTurn()
            }}
            style={{
              background: 'none',
              border: 'none',
              cursor: deleting ? 'default' : 'pointer',
              color: 'var(--soft-ink)',
              opacity: deleting ? 0.4 : 1,
              padding: '2px 4px',
              lineHeight: 1,
            }}
          >
            <TrashIcon size={15} />
          </button>
        )}
      </div>

      {turn.text !== null && <p style={{ margin: '0 0 12px', fontSize: '1rem', lineHeight: 1.5 }}>{turn.text}</p>}
      {turn.hasAudio && (
        <div style={{ marginBottom: 12 }}>
          <AudioPlayer turnId={turn.id} />
        </div>
      )}
      <TranslationToggle turn={turn} />
      <TranscriptToggle turn={turn} />
      {!turn.speakerConfirmed && turn.kind === 'story' && (
        <>
          <p style={{ fontSize: '0.85rem', color: 'var(--soft-ink)', margin: '0 0 8px' }}>{en.listen.circleWillHear}</p>
          <Button variant="secondary" loading={confirming} onClick={confirm}>
            {en.listen.confirmSpeaker}
          </Button>
        </>
      )}
    </div>
  )
}
