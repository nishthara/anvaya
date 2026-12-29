import { useState } from 'react'
import type { Entry } from '@anvaya/shared'
import { en } from '../../copy/en'

export interface SelectedDay {
  year: number
  month: number
  day: number
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
const DAY_ABBRS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const FAMILY_DOT = '#c25a2e'
const COCOON_DOT = '#4a6fa5'

function entryDate(entry: Entry): { year: number; month: number; day: number } {
  const h = entry.happened
  if (h?.year && h.month && h.day) return { year: h.year, month: h.month, day: h.day }
  const d = new Date(entry.arrivedAt)
  return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() }
}

function formatDate(year: number, month: number, day: number): string {
  const m = MONTH_NAMES[month - 1]?.slice(0, 3) ?? ''
  return `${String(day)} ${m} ${String(year)}`
}

function entryTitle(entry: Entry): string {
  if (entry.memory?.title) return entry.memory.title
  if (entry.post?.text) return entry.post.text.slice(0, 80)
  if (entry.kind === 'story') return en.listen.story
  if (entry.kind === 'question') return en.listen.question
  if (entry.kind === 'reply') return en.listen.reply
  return ''
}

function entryThreadId(entry: Entry): string | null {
  if (entry.turn?.threadId) return entry.turn.threadId
  if (entry.memory?.threadId) return entry.memory.threadId
  return null
}

interface DayDots {
  family: boolean
  cocoon: boolean
}

function buildDotMap(entries: Entry[]): Map<string, DayDots> {
  const map = new Map<string, DayDots>()
  for (const entry of entries) {
    const { year, month, day } = entryDate(entry)
    const key = `${String(year)}-${String(month)}-${String(day)}`
    const existing = map.get(key) ?? { family: false, cocoon: false }
    if (entry.private) existing.cocoon = true
    else existing.family = true
    map.set(key, existing)
  }
  return map
}

interface CalendarViewProps {
  entries: Entry[]
  selectedDay: SelectedDay | null
  onSelectDay: (day: SelectedDay | null) => void
}

export function CalendarView({ entries, selectedDay, onSelectDay }: CalendarViewProps) {
  const now = new Date()
  const [viewMonth, setViewMonth] = useState({ year: now.getFullYear(), month: now.getMonth() + 1 })
  const dotMap = buildDotMap(entries)

  const daysInView = new Date(viewMonth.year, viewMonth.month, 0).getDate()
  const firstDay = new Date(viewMonth.year, viewMonth.month - 1, 1).getDay()

  function prevMonth() {
    setViewMonth(({ year, month }) => (month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 }))
  }
  function nextMonth() {
    setViewMonth(({ year, month }) => (month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 }))
  }
  function handleDay(day: number) {
    const clicked = { year: viewMonth.year, month: viewMonth.month, day }
    const isSame =
      selectedDay?.year === clicked.year && selectedDay.month === clicked.month && selectedDay.day === clicked.day
    onSelectDay(isSame ? null : clicked)
  }

  const cells: (number | null)[] = [
    ...(Array(firstDay).fill(null) as null[]),
    ...Array.from({ length: daysInView }, (_, i) => i + 1),
  ]

  const navBtn: React.CSSProperties = {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    fontSize: '1.2rem',
    color: 'var(--ink)',
    minHeight: 44,
    minWidth: 44,
    padding: '4px 8px',
  }

  return (
    <div style={{ minWidth: 260 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <button type="button" style={navBtn} onClick={prevMonth} aria-label="Previous month">
          ‹
        </button>
        <span style={{ fontFamily: 'Georgia, serif', fontSize: '1rem', color: 'var(--ink)' }}>
          {MONTH_NAMES[viewMonth.month - 1]} {String(viewMonth.year)}
        </span>
        <button type="button" style={navBtn} onClick={nextMonth} aria-label="Next month">
          ›
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', textAlign: 'center', marginBottom: 2 }}>
        {DAY_ABBRS.map((d) => (
          <div key={d} style={{ fontSize: '0.75rem', color: 'var(--soft-ink)', padding: '2px 0' }}>
            {d}
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 2 }}>
        {cells.map((day, i) => {
          if (day === null) return <div key={i} />
          const key = `${String(viewMonth.year)}-${String(viewMonth.month)}-${String(day)}`
          const dots = dotMap.get(key)
          const isSelected =
            selectedDay?.year === viewMonth.year && selectedDay.month === viewMonth.month && selectedDay.day === day
          return (
            <button
              key={i}
              type="button"
              onClick={() => {
                handleDay(day)
              }}
              style={{
                background: isSelected ? 'var(--ink)' : 'none',
                border: 'none',
                borderRadius: 8,
                cursor: 'pointer',
                padding: '4px 2px',
                minHeight: 44,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 2,
              }}
            >
              <span style={{ fontSize: '0.9rem', color: isSelected ? 'var(--paper)' : 'var(--ink)' }}>
                {String(day)}
              </span>
              {dots && (
                <div style={{ display: 'flex', gap: 2 }}>
                  {dots.family && (
                    <span
                      style={{ width: 5, height: 5, borderRadius: '50%', background: FAMILY_DOT, display: 'block' }}
                    />
                  )}
                  {dots.cocoon && (
                    <span
                      style={{ width: 5, height: 5, borderRadius: '50%', background: COCOON_DOT, display: 'block' }}
                    />
                  )}
                </div>
              )}
            </button>
          )
        })}
      </div>

      <div style={{ display: 'flex', gap: 16, fontSize: '0.8rem', color: 'var(--soft-ink)', marginTop: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: FAMILY_DOT,
              display: 'block',
              flexShrink: 0,
            }}
          />
          {en.home.sharedMemories}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: COCOON_DOT,
              display: 'block',
              flexShrink: 0,
            }}
          />
          {en.pages.cocoon}
        </div>
      </div>
    </div>
  )
}

export function DayPanel({
  entries,
  day,
  navigate,
}: {
  entries: Entry[]
  day: SelectedDay
  navigate: (p: string) => void
}) {
  const visible = entries.filter((e) => {
    const d = entryDate(e)
    return d.day === day.day && d.month === day.month && d.year === day.year
  })

  return (
    <div style={{ flex: '1 1 200px' }}>
      <p style={{ fontFamily: 'Georgia, serif', fontSize: '0.95rem', color: 'var(--soft-ink)', margin: '0 0 12px' }}>
        {formatDate(day.year, day.month, day.day)}
      </p>
      {visible.length === 0 ? (
        <p style={{ color: 'var(--soft-ink)', fontSize: '0.9rem' }}>{en.home.allForToday}</p>
      ) : (
        visible.map((entry) => {
          const title = entryTitle(entry)
          const who = entry.from.name ?? '—'
          const circleNames = entry.circles.map((c) => c.name).join(', ')
          const threadId = entryThreadId(entry)
          return (
            <button
              key={entry.id}
              type="button"
              onClick={() => {
                if (threadId !== null) navigate(`/threads/${threadId}`)
              }}
              style={{
                display: 'block',
                width: '100%',
                textAlign: 'left',
                background: entry.private ? 'var(--sand)' : 'var(--card)',
                borderRadius: 23,
                padding: '14px 16px',
                marginBottom: 8,
                border: 'none',
                cursor: threadId !== null ? 'pointer' : 'default',
              }}
            >
              <div style={{ fontSize: '0.8rem', color: 'var(--soft-ink)', marginBottom: 4 }}>
                {who}
                {circleNames ? ` · ${circleNames}` : ''}
              </div>
              {title && <div style={{ fontSize: '0.95rem', color: 'var(--ink)' }}>{title}</div>}
            </button>
          )
        })
      )}
    </div>
  )
}
