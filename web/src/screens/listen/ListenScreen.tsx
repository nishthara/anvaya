import { useState, useEffect, useRef } from 'react'
import type { Circle, Thread, Turn } from '@anvaya/shared'
import { PageFrame } from '../../components/layout/PageFrame'
import { Loading } from '../../components/states/Loading'
import { TryAgain } from '../../components/states/TryAgain'
import { Button } from '../../components/ui/Button'
import { Logo } from '../../components/ui/Logo'
import { TitleBar } from './TitleBar'
import { TurnCard } from './TurnCard'
import { ReplyForm } from './ReplyForm'
import { call } from '../../api/index'
import { en } from '../../copy/en'

interface ListenScreenProps {
  thread: Thread
  navigate: (path: string) => void
}

function buildDefaultTitle(thread: Thread, circle: Circle | null): string {
  if (circle === null) return 'A story'
  const teller = circle.members.find((m) => m.id === thread.tellerId)
  const asker = circle.members.find((m) => m.id === thread.askedBy)
  const tellerName = teller?.callName ?? teller?.name ?? 'Someone'
  const askerName = asker?.callName ?? asker?.name ?? 'someone'
  return `${askerName} asked ${tellerName}`
}

function turnHappenedDate(turn: Turn): { year: number; month: number; day: number } {
  const d = new Date(turn.createdAt)
  return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() }
}

function initials(name: string): string {
  const [a = '', b = ''] = name.split(' ')
  return ((a[0] ?? '') + (b[0] ?? '')).toUpperCase()
}
function faceColor(name: string): string {
  const hue = name.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) % 360
  return `hsl(${String(hue)}, 45%, 60%)`
}

function chatDateLabel(isoDate: string): string {
  const d = new Date(isoDate)
  const today = new Date()
  const dMid = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const tMid = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const diffDays = Math.round((tMid.getTime() - dMid.getTime()) / 86_400_000)
  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) return d.toLocaleDateString('en-US', { weekday: 'long' })
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
}

type TurnItem = { type: 'separator'; label: string } | { type: 'turn'; turn: Turn }

function buildTurnItems(turns: Turn[]): TurnItem[] {
  const items: TurnItem[] = []
  let lastKey = ''
  for (const turn of turns) {
    const d = new Date(turn.createdAt)
    const key = `${String(d.getFullYear())}-${String(d.getMonth())}-${String(d.getDate())}`
    if (key !== lastKey) {
      items.push({ type: 'separator', label: chatDateLabel(turn.createdAt) })
      lastKey = key
    }
    items.push({ type: 'turn', turn })
  }
  return items
}

interface MemoryPanelProps {
  memoryId: string | null
  saving: boolean
  onSave: () => void
}

function MemoryPanel({ memoryId, saving, onSave }: MemoryPanelProps) {
  if (memoryId !== null) {
    return <p style={{ color: 'var(--soft-ink)', fontSize: '0.9rem', margin: 0 }}>{en.listen.inMemories}</p>
  }
  return (
    <>
      <Button loading={saving} onClick={onSave}>
        {en.listen.saveToMemories}
      </Button>
      <p style={{ fontSize: '0.85rem', color: 'var(--soft-ink)', margin: '6px 0 0' }}>{en.listen.saveToMemoriesBody}</p>
    </>
  )
}

interface ThreadFooterProps {
  threadId: string
  hasStory: boolean
  canParticipate: boolean
  isTeller: boolean
  memoryId: string | null
  savingMemory: boolean
  onSaveMemory: () => void
  onReplied: () => void
}

function ThreadFooter({
  threadId,
  hasStory,
  canParticipate,
  isTeller,
  memoryId,
  savingMemory,
  onSaveMemory,
  onReplied,
}: ThreadFooterProps) {
  return (
    <>
      {hasStory && canParticipate && (
        <div style={{ marginTop: 16, marginBottom: 8 }}>
          <MemoryPanel memoryId={memoryId} saving={savingMemory} onSave={onSaveMemory} />
        </div>
      )}
      {!hasStory && isTeller && (
        <ReplyForm threadId={threadId} onReplied={onReplied} heading={en.answer.recordPrompt} />
      )}
      {hasStory && canParticipate && <ReplyForm threadId={threadId} onReplied={onReplied} />}
    </>
  )
}

export function ListenScreen({ thread, navigate }: ListenScreenProps) {
  const [fullThread, setFullThread] = useState<Thread | null>(null)
  const [circle, setCircle] = useState<Circle | null>(null)
  const [myId, setMyId] = useState<string | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [title, setTitle] = useState('')
  const [memoryId, setMemoryId] = useState<string | null>(null)
  const [memoryOwnerId, setMemoryOwnerId] = useState<string | null>(null)
  const [savingMemory, setSavingMemory] = useState(false)
  const titleSetByUser = useRef(false)

  function fetchThread() {
    void (async () => {
      const [threadRes, meRes, circleRes, memoriesRes] = await Promise.all([
        call('seeThread', { threadId: thread.id }),
        call('seeProfile', {}),
        call('seeCircle', { circleId: thread.circleId }),
        call('seeMemories', { limit: 50 }),
      ])
      if (!threadRes.ok) {
        setLoadError(true)
        return
      }
      const c = circleRes.ok ? circleRes.data : null
      setFullThread(threadRes.data)
      setCircle(c)
      if (meRes.ok) setMyId(meRes.data.id)
      const linked = memoriesRes.ok ? memoriesRes.data.items.find((m) => m.threadId === thread.id) : undefined
      if (linked) {
        setMemoryId(linked.id)
        setMemoryOwnerId(linked.owner.personId)
        if (!titleSetByUser.current) setTitle(linked.title)
      } else if (!titleSetByUser.current) {
        setTitle(buildDefaultTitle(threadRes.data, c))
      }
      setLoadError(false)
    })()
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(fetchThread, [])

  async function confirmTurn(turnId: string) {
    await call('confirmSpeaker', { turnId })
    fetchThread()
  }

  async function applyTitle(newTitle: string) {
    if (fullThread === null) return
    if (memoryId !== null) {
      await call('renameMemory', { memoryId, title: newTitle })
    } else {
      const storyTurn = fullThread.turns.find((t) => t.kind === 'story')
      if (storyTurn !== undefined) {
        const created = await call('createMemory', {
          title: newTitle,
          text: null,
          happened: turnHappenedDate(storyTurn),
          things: [{ kind: 'turn', id: storyTurn.id }],
          circleIds: [],
        })
        if (created.ok) {
          await call('shareMemory', { memoryId: created.data.id, circleId: fullThread.circleId })
          setMemoryId(created.data.id)
          setMemoryOwnerId(created.data.owner.personId)
        }
      }
    }
    titleSetByUser.current = true
    setTitle(newTitle)
  }

  async function saveToSharedMemories() {
    if (fullThread === null) return
    const storyTurn = fullThread.turns.find((t) => t.kind === 'story')
    if (storyTurn === undefined) return
    setSavingMemory(true)
    const created = await call('createMemory', {
      title,
      text: null,
      happened: turnHappenedDate(storyTurn),
      things: [{ kind: 'turn', id: storyTurn.id }],
      circleIds: [],
    })
    if (created.ok) {
      await call('shareMemory', { memoryId: created.data.id, circleId: fullThread.circleId })
      setMemoryId(created.data.id)
      setMemoryOwnerId(created.data.owner.personId)
    }
    setSavingMemory(false)
  }

  if (loadError) return <TryAgain onRetry={fetchThread} />
  if (fullThread === null || myId === null) return <Loading />

  const canParticipate = myId === fullThread.askedBy || myId === fullThread.tellerId
  const isTeller = myId === fullThread.tellerId
  const hasStory = fullThread.turns.some((t) => t.kind === 'story')
  const canRename = memoryOwnerId === null || memoryOwnerId === myId
  const authorName = (authorId: string) => {
    const member = circle?.members.find((m) => m.id === authorId)
    return member?.callName ?? member?.name ?? '?'
  }
  const turnItems = buildTurnItems(fullThread.turns)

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
          <Logo size={24} />
        </nav>

        <TitleBar title={title} canEdit={canRename && canParticipate} onSave={applyTitle} />

        <div>
          {turnItems.map((item, i) =>
            item.type === 'separator' ? (
              <div key={'sep-' + String(i)} style={{ textAlign: 'center', margin: '8px 0 12px' }}>
                <span
                  style={{
                    display: 'inline-block',
                    background: 'var(--pale-green)',
                    borderRadius: 20,
                    padding: '3px 12px',
                    fontSize: '0.78rem',
                    color: 'var(--soft-ink)',
                    fontWeight: 500,
                  }}
                >
                  {item.label}
                </span>
              </div>
            ) : (
              <TurnCard
                key={item.turn.id}
                turn={item.turn}
                authorName={authorName(item.turn.authorId)}
                authorColor={faceColor(authorName(item.turn.authorId))}
                authorInitials={initials(authorName(item.turn.authorId))}
                canDelete={item.turn.authorId === myId && item.turn.kind !== 'question'}
                onConfirm={() => {
                  void confirmTurn(item.turn.id)
                }}
                onReload={fetchThread}
              />
            ),
          )}
        </div>

        <ThreadFooter
          threadId={fullThread.id}
          hasStory={hasStory}
          canParticipate={canParticipate}
          isTeller={isTeller}
          memoryId={memoryId}
          savingMemory={savingMemory}
          onSaveMemory={() => {
            void saveToSharedMemories()
          }}
          onReplied={fetchThread}
        />
      </div>
    </PageFrame>
  )
}
