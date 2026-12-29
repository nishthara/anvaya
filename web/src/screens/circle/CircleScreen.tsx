import { useState, useEffect } from 'react'
import type { Circle, Member, MemoryCard, ThreadCard } from '@anvaya/shared'
import { PageFrame } from '../../components/layout/PageFrame'
import { BottomBar } from '../../components/layout/BottomBar'
import { Button } from '../../components/ui/Button'
import { Loading } from '../../components/states/Loading'
import { TryAgain } from '../../components/states/TryAgain'
import { call } from '../../api/index'
import { InviteForm } from './InviteForm'
import { CirclesIcon } from '../../components/ui/icons'
import { en } from '../../copy/en'

interface CircleScreenProps {
  circleId: string
  navigate: (path: string) => void
  reload: () => void
}

function errorMessage(code: string): string {
  return (en.errors as Record<string, string>)[code] ?? en.errors.internal
}

function initials(name: string): string {
  const [a = '', b = ''] = name.split(' ')
  return ((a[0] ?? '') + (b[0] ?? '')).toUpperCase()
}

function faceColor(name: string): string {
  const hue = name.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) % 360
  return `hsl(${String(hue)}, 45%, 60%)`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function formatHappened(h: MemoryCard['happened']): string {
  if (!h) return ''
  const m = MONTHS[(h.month ?? 1) - 1] ?? ''
  if (h.day && h.month) return `${String(h.day)} ${m} ${String(h.year)}`
  if (h.month) return `${m} ${String(h.year)}`
  return String(h.year)
}

/** Map: personId → most recent threadId for threads involving the viewer */
function buildThreadMap(threads: ThreadCard[], myId: string): Map<string, string> {
  const map = new Map<string, string>()
  for (const t of threads) {
    const other = t.askedBy === myId ? t.tellerId : t.askedBy
    if (!map.has(other)) map.set(other, t.id)
  }
  return map
}

// ── FaceCard ──────────────────────────────────────────────────────────────────

interface FaceCardProps {
  member: Member
  threadId: string | undefined
  navigate: (path: string) => void
}

function FaceCard({ member, threadId, navigate }: FaceCardProps) {
  const display = member.callName ?? member.name
  const muted = !member.joined
  const clickable = threadId !== undefined

  return (
    <button
      type="button"
      className="face-card"
      style={{
        opacity: muted ? 0.6 : 1,
        cursor: clickable ? 'pointer' : 'default',
        background: 'none',
        border: 'none',
      }}
      onClick={() => {
        if (threadId) navigate(`/threads/${threadId}`)
      }}
      aria-label={clickable ? `Open conversation with ${display}` : display}
    >
      <div className="face face--lg" style={{ background: faceColor(display) }} aria-hidden="true">
        <span className="face-initials">{initials(display)}</span>
      </div>
      <span className="face-card-name">{display}</span>
      {muted && <span style={{ fontSize: '0.7rem', color: 'var(--soft-ink)' }}>(invited)</span>}
    </button>
  )
}

// ── CircleMemories ────────────────────────────────────────────────────────────

interface CircleMemoriesProps {
  memories: MemoryCard[]
  navigate: (path: string) => void
}

function CircleMemories({ memories, navigate }: CircleMemoriesProps) {
  if (memories.length === 0) return null
  return (
    <div style={{ marginTop: 24 }}>
      <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1rem', color: 'var(--soft-ink)', margin: '0 0 12px' }}>
        {en.home.sharedMemories}
      </h3>
      {memories.map((m) => {
        const date = formatHappened(m.happened)
        const clickable = m.threadId !== null
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              if (m.threadId !== null) navigate(`/threads/${m.threadId}`)
            }}
            style={{
              display: 'block',
              width: '100%',
              textAlign: 'left',
              background: 'var(--card)',
              borderRadius: 23,
              padding: '14px 16px',
              marginBottom: 8,
              border: 'none',
              cursor: clickable ? 'pointer' : 'default',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.85rem',
                color: 'var(--soft-ink)',
                marginBottom: 4,
              }}
            >
              <span>{m.owner.name}</span>
              {date && <span>{date}</span>}
            </div>
            <div style={{ fontSize: '1rem', color: 'var(--ink)' }}>{m.title}</div>
          </button>
        )
      })}
    </div>
  )
}

// ── CircleScreen ──────────────────────────────────────────────────────────────

const FACE_LIMIT = 6

export function CircleScreen({ circleId, navigate, reload: _reload }: CircleScreenProps) {
  const [circle, setCircle] = useState<Circle | null>(null)
  const [myId, setMyId] = useState<string | null>(null)
  const [threadMap, setThreadMap] = useState<Map<string, string>>(new Map())
  const [memories, setMemories] = useState<MemoryCard[]>([])
  const [error, setError] = useState<string | null>(null)
  const [inviting, setInviting] = useState(false)
  const [showAll, setShowAll] = useState(false)

  function fetchData() {
    void (async () => {
      const [circleRes, meRes] = await Promise.all([call('seeCircle', { circleId }), call('seeProfile', {})])
      if (!circleRes.ok) {
        if (circleRes.error === 'sign_in_required') {
          navigate('/sign-in')
          return
        }
        setError(errorMessage(circleRes.error))
        return
      }
      if (!meRes.ok) {
        setError(errorMessage(meRes.error))
        return
      }

      const id = meRes.data.id
      setMyId(id)
      setCircle(circleRes.data)

      const [threadsRes, memoriesRes] = await Promise.all([
        call('seeThreads', { circleId, waiting: false, limit: 50 }),
        call('seeCircleMemories', { circleId, limit: 50 }),
      ])
      if (threadsRes.ok) setThreadMap(buildThreadMap(threadsRes.data.items, id))
      if (memoriesRes.ok) setMemories(memoriesRes.data.items)
    })()
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(fetchData, [])

  if (error !== null) return <TryAgain onRetry={fetchData} />
  if (circle === null || myId === null) return <Loading />

  const me = circle.members.find((m) => m.id === myId)
  const isCore = me?.role === 'core'
  const visibleMembers = showAll ? circle.members : circle.members.slice(0, FACE_LIMIT)
  const overflow = circle.members.length - FACE_LIMIT

  return (
    <>
      <PageFrame>
        <div className="screen page-with-bar">
          <div className="nav-bar">
            <button
              type="button"
              className="screen-link"
              onClick={() => {
                navigate('/circles')
              }}
            >
              {en.actions.back}
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ color: 'var(--soft-ink)' }}>
              <CirclesIcon size={28} />
            </span>
            <h2 className="screen-heading" style={{ margin: 0 }}>
              {circle.name}
            </h2>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button
              type="button"
              onClick={() => {
                navigate('/ask')
              }}
            >
              {en.actions.askQuestion}
            </Button>
            {isCore && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    navigate(`/circles/${circleId}/manage`)
                  }}
                >
                  {en.circle.manage}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setInviting(true)
                  }}
                >
                  {en.circle.addMember}
                </Button>
              </>
            )}
          </div>

          {inviting ? (
            <InviteForm
              circle={circle}
              onDone={() => {
                setInviting(false)
                fetchData()
              }}
            />
          ) : (
            <div className="faces-grid">
              {visibleMembers
                .filter((m) => m.id !== myId)
                .map((member) => (
                  <FaceCard key={member.id} member={member} threadId={threadMap.get(member.id)} navigate={navigate} />
                ))}
              {!showAll && overflow > 0 && (
                <button
                  type="button"
                  className="face-card"
                  onClick={() => {
                    setShowAll(true)
                  }}
                >
                  <div
                    className="face face--lg"
                    style={{ background: 'var(--pale-green)', color: 'var(--ink)', fontWeight: 600, fontSize: '1rem' }}
                    aria-hidden="true"
                  >
                    +{overflow}
                  </div>
                  <span className="face-card-name">{en.circle.everybody}</span>
                </button>
              )}
            </div>
          )}

          <CircleMemories memories={memories} navigate={navigate} />
        </div>
      </PageFrame>
      <BottomBar navigate={navigate} />
    </>
  )
}
