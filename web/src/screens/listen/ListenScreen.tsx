import { useState, useEffect } from 'react'
import type { Thread, Turn } from '@anvaya/shared'
import { PageFrame } from '../../components/layout/PageFrame'
import { Loading } from '../../components/states/Loading'
import { TryAgain } from '../../components/states/TryAgain'
import { TurnCard } from './TurnCard'
import { ReplyForm } from './ReplyForm'
import { call } from '../../api/index'
import { en } from '../../copy/en'

interface ListenScreenProps {
  thread: Thread
  navigate: (path: string) => void
}

function headingText(turns: Turn[]): string {
  const first = turns[0]
  if (first?.text) {
    return first.text.length > 60 ? first.text.slice(0, 60) + '…' : first.text
  }
  return 'A conversation'
}

export function ListenScreen({ thread, navigate }: ListenScreenProps) {
  const [fullThread, setFullThread] = useState<Thread | null>(null)
  const [loadError, setLoadError] = useState(false)

  function fetchThread() {
    void (async () => {
      const result = await call('seeThread', { threadId: thread.id })
      if (result.ok) {
        setFullThread(result.data)
        setLoadError(false)
      } else {
        setLoadError(true)
      }
    })()
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(fetchThread, [])

  async function confirmTurn(turnId: string) {
    await call('confirmSpeaker', { turnId })
    fetchThread()
  }

  if (loadError) return <TryAgain onRetry={fetchThread} />
  if (fullThread === null) return <Loading />

  const hasStory = fullThread.turns.some((t) => t.kind === 'story')

  return (
    <PageFrame>
      <div className="screen">
        <nav className="nav-bar">
          <button
            className="screen-link"
            onClick={() => {
              navigate('/')
            }}
          >
            {en.actions.back}
          </button>
        </nav>
        <h2 style={{ fontFamily: 'Georgia, serif', fontSize: '1.3rem', margin: '0 0 20px' }}>
          {headingText(fullThread.turns)}
        </h2>
        <div>
          {fullThread.turns.map((turn) => (
            <TurnCard
              key={turn.id}
              turn={turn}
              onConfirm={() => {
                void confirmTurn(turn.id)
              }}
              onReload={fetchThread}
            />
          ))}
        </div>
        {hasStory && <ReplyForm threadId={fullThread.id} onReplied={fetchThread} />}
      </div>
    </PageFrame>
  )
}
