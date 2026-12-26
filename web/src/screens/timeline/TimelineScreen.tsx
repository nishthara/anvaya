import { useState, useEffect } from 'react'
import type { Entry, Happened } from '@anvaya/shared'
import { PageFrame } from '../../components/layout/PageFrame'
import { Button } from '../../components/ui/Button'
import { Loading } from '../../components/states/Loading'
import { TryAgain } from '../../components/states/TryAgain'
import { call } from '../../api/index'
import { en } from '../../copy/en'

interface TimelineScreenProps {
  navigate: (path: string) => void
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function monthName(index: number): string {
  return MONTHS[index] ?? ''
}

function formatHappened(h: Happened): string {
  if (h.day !== undefined && h.month !== undefined) {
    return `${String(h.day)} ${monthName(h.month - 1)} ${String(h.year)}`
  }
  if (h.month !== undefined) return `${monthName(h.month - 1)} ${String(h.year)}`
  return String(h.year)
}

const NAME_KINDS: Record<string, string> = {
  question: 'asked a question',
  story: 'answered',
  reply: 'added to a story',
}

function entryDescription(entry: Entry): string {
  const name = entry.from.name ?? 'Someone'
  const nameSuffix = NAME_KINDS[entry.kind]
  if (nameSuffix !== undefined) return `${name} ${nameSuffix}`
  if (entry.kind === 'memory') return entry.memory?.title ?? 'A memory'
  if (entry.kind === 'post') return entry.post?.text?.slice(0, 80) ?? 'A memory'
  return 'A letter or something new'
}

function entryDateLabel(entry: Entry): string {
  if (entry.happened !== null) return formatHappened(entry.happened)
  const d = new Date(entry.arrivedAt)
  return `Received ${String(d.getDate())} ${monthName(d.getMonth())} ${String(d.getFullYear())}`
}

function groupByMonth(entries: Entry[]): Map<string, Entry[]> {
  const groups = new Map<string, Entry[]>()
  for (const entry of entries) {
    const d = new Date(entry.arrivedAt)
    const key = `${String(d.getFullYear())}-${String(d.getMonth()).padStart(2, '0')}`
    const group = groups.get(key)
    if (group !== undefined) {
      group.push(entry)
    } else {
      groups.set(key, [entry])
    }
  }
  return groups
}

function monthLabel(key: string): string {
  const parts = key.split('-')
  const year = parts[0] ?? ''
  const month = Number(parts[1] ?? '0')
  return `${monthName(month)} ${year}`
}

interface EntryCardProps {
  entry: Entry
  navigate: (path: string) => void
}

function EntryCard({ entry, navigate }: EntryCardProps) {
  function handleClick() {
    if (entry.turn !== null) navigate('/threads/' + entry.turn.threadId)
  }

  const circleNames = entry.circles.map((c) => c.name).join(', ')

  return (
    <button
      onClick={handleClick}
      style={{
        width: '100%',
        textAlign: 'left',
        background: 'var(--card)',
        borderRadius: 14,
        padding: '12px 16px',
        marginBottom: 8,
        border: 'none',
        cursor: entry.turn !== null ? 'pointer' : 'default',
        display: 'block',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          marginBottom: 4,
          fontSize: '0.85rem',
          color: 'var(--soft-ink)',
        }}
      >
        <span>{entryDateLabel(entry)}</span>
        {circleNames.length > 0 && <span>{circleNames}</span>}
      </div>
      <div style={{ fontSize: '1rem', color: 'var(--ink)' }}>{entryDescription(entry)}</div>
    </button>
  )
}

export function TimelineScreen({ navigate }: TimelineScreenProps) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [next, setNext] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  function fetchInitial() {
    void (async () => {
      const result = await call('seeTimeline', { order: 'happened', limit: 20 })
      if (result.ok) {
        setEntries(result.data.items)
        setNext(result.data.next)
      } else {
        setLoadError(true)
      }
      setLoading(false)
    })()
  }

  function loadMore() {
    if (next === null) return
    setLoadingMore(true)
    void (async () => {
      const result = await call('seeTimeline', { order: 'happened', limit: 20, before: next })
      if (result.ok) {
        setEntries((prev) => [...prev, ...result.data.items])
        setNext(result.data.next)
      }
      setLoadingMore(false)
    })()
  }

  useEffect(fetchInitial, [])

  if (loading) return <Loading />
  if (loadError) return <TryAgain onRetry={fetchInitial} />

  const groups = groupByMonth(entries)

  return (
    <PageFrame>
      <div className="screen">
        <h2 className="screen-heading">{en.timeline.heading}</h2>
        {entries.length === 0 && <p style={{ color: 'var(--soft-ink)' }}>{en.timeline.empty}</p>}
        {Array.from(groups.entries()).map(([key, groupEntries]) => (
          <div key={key}>
            <h3
              style={{
                fontFamily: 'Georgia, serif',
                fontSize: '1rem',
                color: 'var(--soft-ink)',
                margin: '16px 0 4px',
              }}
            >
              {monthLabel(key)}
            </h3>
            {groupEntries.map((entry) => (
              <EntryCard key={entry.id} entry={entry} navigate={navigate} />
            ))}
          </div>
        ))}
        {next !== null && (
          <div style={{ marginTop: 16 }}>
            <Button variant="secondary" loading={loadingMore} onClick={loadMore}>
              {en.timeline.loadMore}
            </Button>
          </div>
        )}
      </div>
    </PageFrame>
  )
}
