import { useState } from 'react'
import type { Turn } from '@anvaya/shared'
import { Button } from '../../components/ui/Button'
import { AudioPlayer } from '../../components/media/AudioPlayer'
import { en } from '../../copy/en'

interface TurnCardProps {
  turn: Turn
  onConfirm: () => void
  onReload: () => void
}

function kindLabel(kind: Turn['kind']): string {
  if (kind === 'question') return en.listen.question
  if (kind === 'story') return en.listen.story
  return en.listen.reply
}

interface TranscriptToggleProps {
  turn: Turn
}

function TranscriptToggle({ turn }: TranscriptToggleProps) {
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

export function TurnCard({ turn, onConfirm, onReload: _ }: TurnCardProps) {
  const [confirming, setConfirming] = useState(false)

  function confirm() {
    setConfirming(true)
    onConfirm()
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
      <span
        style={{
          fontSize: '0.75rem',
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
          color: 'var(--soft-ink)',
          display: 'block',
          marginBottom: 8,
        }}
      >
        {kindLabel(turn.kind)}
      </span>
      {turn.text !== null && <p style={{ margin: '0 0 12px', fontSize: '1rem', lineHeight: 1.5 }}>{turn.text}</p>}
      {turn.hasAudio && (
        <div style={{ marginBottom: 12 }}>
          <AudioPlayer turnId={turn.id} />
        </div>
      )}
      <TranscriptToggle turn={turn} />
      {!turn.speakerConfirmed && turn.kind === 'story' && (
        <Button variant="secondary" loading={confirming} onClick={confirm}>
          {en.listen.confirmSpeaker}
        </Button>
      )}
    </div>
  )
}
