import { useState, useEffect } from 'react'
import type { Circle } from '@anvaya/shared'
import { PageFrame } from '../../components/layout/PageFrame'
import { BottomBar } from '../../components/layout/BottomBar'
import { Button } from '../../components/ui/Button'
import { Field } from '../../components/ui/Field'
import { Loading } from '../../components/states/Loading'
import { TryAgain } from '../../components/states/TryAgain'
import { EmptyCircles } from '../../components/states/EmptyCircles'
import { call } from '../../api/index'
import { CirclesIcon } from '../../components/ui/icons'
import { en } from '../../copy/en'

interface CirclesScreenProps {
  navigate: (path: string) => void
  reload: () => void
}

function loadPins(): string[] {
  try {
    return JSON.parse(localStorage.getItem('anvaya-pins') ?? '[]') as string[]
  } catch {
    return []
  }
}

function savePins(ids: string[]): void {
  localStorage.setItem('anvaya-pins', JSON.stringify(ids))
}

function errorMessage(code: string): string {
  return (en.errors as Record<string, string>)[code] ?? en.errors.internal
}

function initials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

function faceColor(name: string): string {
  const hue = name.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) % 360
  return `hsl(${String(hue)}, 45%, 60%)`
}

function matchesSearch(circle: Circle, query: string): boolean {
  const q = query.toLowerCase()
  if (circle.name.toLowerCase().includes(q)) return true
  return circle.members.some((m) => m.name.toLowerCase().includes(q) || m.callName?.toLowerCase().includes(q) === true)
}

function sortCircles(circles: Circle[], pins: string[]): Circle[] {
  return [...circles].sort((a, b) => {
    const aPin = pins.indexOf(a.id)
    const bPin = pins.indexOf(b.id)
    if (aPin !== -1 && bPin !== -1) return aPin - bPin
    if (aPin !== -1) return -1
    if (bPin !== -1) return 1
    return 0
  })
}

interface CircleRowProps {
  circle: Circle
  pinned: boolean
  onPin: () => void
  navigate: (path: string) => void
}

function CircleRow({ circle, pinned, onPin, navigate }: CircleRowProps) {
  const joined = circle.members.filter((m) => m.joined).slice(0, 3)

  return (
    <div className="circles-row">
      <button
        type="button"
        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, flex: 1 }}
        onClick={() => {
          navigate(`/circles/${circle.id}`)
        }}
        aria-label={`Open ${circle.name}`}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="circles-row-faces">
            {joined.map((m) => (
              <div
                key={m.id}
                className="face face--sm"
                style={{ background: faceColor(m.callName ?? m.name), zIndex: 1 }}
                aria-hidden="true"
              >
                <span className="face-initials">{initials(m.callName ?? m.name)}</span>
              </div>
            ))}
          </div>
          <div className="circles-row-info">
            <span className="circles-row-name">{circle.name}</span>
            <span className="circles-row-meta">{en.circles.people(circle.members.length)}</span>
          </div>
        </div>
      </button>
      <button type="button" className="screen-link" onClick={onPin} aria-pressed={pinned}>
        {pinned ? en.circles.unpin : en.circles.pin}
      </button>
    </div>
  )
}

interface NewCircleFormProps {
  onDone: () => void
}

function NewCircleForm({ onDone }: NewCircleFormProps) {
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function create() {
    setError(null)
    setLoading(true)
    const result = await call('startCircle', { name: name.trim() })
    setLoading(false)
    if (!result.ok) {
      setError(errorMessage(result.error))
      return
    }
    onDone()
  }

  return (
    <div className="screen-form" style={{ marginBottom: 16 }}>
      <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1.1rem', margin: 0 }}>{en.circles.newCircleHeading}</h3>
      {error !== null && (
        <p className="screen-error" role="alert">
          {error}
        </p>
      )}
      <Field id="new-circle-name" label={en.fields.circleName} value={name} onChange={setName} required />
      <div style={{ display: 'flex', gap: 8 }}>
        <Button
          type="button"
          loading={loading}
          disabled={!name.trim()}
          onClick={() => {
            void create()
          }}
        >
          {en.actions.startCircle}
        </Button>
        <Button type="button" variant="secondary" onClick={onDone}>
          {en.actions.cancel}
        </Button>
      </div>
    </div>
  )
}

export function CirclesScreen({ navigate, reload: _reload }: CirclesScreenProps) {
  const [circles, setCircles] = useState<Circle[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [pins, setPins] = useState<string[]>(loadPins)
  const [showNew, setShowNew] = useState(false)

  function fetchCircles() {
    void (async () => {
      const result = await call('seeCircles', {})
      if (!result.ok) {
        if (result.error === 'sign_in_required') {
          navigate('/sign-in')
          return
        }
        setError(errorMessage(result.error))
        return
      }
      setCircles(result.data.items)
    })()
  }

  // navigate is stable across renders; runs once on mount
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(fetchCircles, [])

  function togglePin(id: string) {
    setPins((prev) => {
      const next = prev.includes(id) ? prev.filter((p) => p !== id) : prev.length < 3 ? [...prev, id] : prev
      savePins(next)
      return next
    })
  }

  if (error !== null) return <TryAgain onRetry={fetchCircles} />
  if (circles === null) return <Loading />

  const sorted = sortCircles(circles, pins)
  const filtered = search.trim() ? sorted.filter((c) => matchesSearch(c, search.trim())) : sorted

  return (
    <>
      <PageFrame>
        <div className="screen page-with-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ color: 'var(--soft-ink)' }}>
              <CirclesIcon size={28} />
            </span>
            <h2 className="screen-heading" style={{ margin: 0 }}>
              {en.circles.heading}
            </h2>
          </div>
          <Field id="circles-search" label="" value={search} onChange={setSearch} placeholder={en.circles.search} />
          <p className="screen-info" style={{ fontSize: '0.85rem' }}>
            {en.circles.pinHint}
          </p>
          {showNew ? (
            <NewCircleForm
              onDone={() => {
                setShowNew(false)
                fetchCircles()
              }}
            />
          ) : (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setShowNew(true)
              }}
            >
              {en.nav.newCircle}
            </Button>
          )}
          {circles.length === 0 && !search.trim() && <EmptyCircles />}
          <div className="circles-list">
            {filtered.map((circle) => (
              <CircleRow
                key={circle.id}
                circle={circle}
                pinned={pins.includes(circle.id)}
                onPin={() => {
                  togglePin(circle.id)
                }}
                navigate={navigate}
              />
            ))}
          </div>
        </div>
      </PageFrame>
      <BottomBar navigate={navigate} />
    </>
  )
}
