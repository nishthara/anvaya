import { useState, useRef, useEffect } from 'react'
import type { Circle } from '@anvaya/shared'
import { en } from '../../copy/en'

interface CircleRingProps {
  circles: Circle[]
  myId: string
  myName: string
  navigate: (path: string) => void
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

function ringPos(index: number, total: number): React.CSSProperties {
  const angle = ((360 / total) * index - 90) * (Math.PI / 180)
  const r = 38
  const left = 50 + r * Math.cos(angle)
  const top = 50 + r * Math.sin(angle)
  return {
    position: 'absolute',
    left: `${String(left)}%`,
    top: `${String(top)}%`,
    transform: 'translate(-50%, -50%)',
  }
}

interface FaceProps {
  name: string
  size?: 'sm' | 'md' | 'lg'
}

function Face({ name, size = 'md' }: FaceProps) {
  return (
    <div className={`face face--${size}`} style={{ background: faceColor(name) }} aria-hidden="true">
      <span className="face-initials">{initials(name)}</span>
    </div>
  )
}

interface CircleItemProps {
  circle: Circle
  myId: string
  style: React.CSSProperties
  navigate: (path: string) => void
}

function CircleItem({ circle, myId, style, navigate }: CircleItemProps) {
  const others = circle.members.filter((m) => m.id !== myId && m.joined).slice(0, 3)
  const displayName = circle.name

  return (
    <button
      type="button"
      className="ring-item"
      style={style}
      onClick={() => {
        navigate(`/circles/${circle.id}`)
      }}
      aria-label={displayName}
    >
      <div style={{ display: 'flex' }}>
        {others.length === 0 ? (
          <Face name={displayName} size="sm" />
        ) : (
          others.map((m) => (
            <div key={m.id} style={{ marginRight: '-6px' }}>
              <Face name={m.callName ?? m.name} size="sm" />
            </div>
          ))
        )}
      </div>
      <span className="ring-label">{displayName}</span>
    </button>
  )
}

export function CircleRing({ circles, myId, myName, navigate }: CircleRingProps) {
  const [rowVisible, setRowVisible] = useState(false)
  const ringRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ringRef.current
    if (el === null) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        setRowVisible(entry !== undefined && !entry.isIntersecting)
      },
      { threshold: 0 },
    )
    observer.observe(el)
    return () => {
      observer.disconnect()
    }
  }, [])

  const MAX_SLOTS = 6
  const hasOverflow = circles.length > MAX_SLOTS - 1
  // With overflow: show 5 circles + overflow button. Without: show all + new circle.
  const visibleCircles = hasOverflow ? circles.slice(0, MAX_SLOTS - 1) : circles
  // Total slots in the ring for position calculation
  const totalSlots = hasOverflow ? MAX_SLOTS : Math.max(visibleCircles.length + 1, 1)

  return (
    <>
      <div className={`ring-row${rowVisible ? ' ring-row--visible' : ''}`} aria-hidden={!rowVisible}>
        <button
          type="button"
          className="ring-chip"
          onClick={() => {
            navigate('/')
          }}
        >
          {myName}
        </button>
        {circles.slice(0, 5).map((c) => (
          <button
            key={c.id}
            type="button"
            className="ring-chip"
            onClick={() => {
              navigate(`/circles/${c.id}`)
            }}
          >
            {c.name}
          </button>
        ))}
        {hasOverflow && (
          <button
            type="button"
            className="ring-chip"
            onClick={() => {
              navigate('/circles')
            }}
          >
            {en.home.allCircles(circles.length)}
          </button>
        )}
      </div>

      <div className="ring" ref={ringRef}>
        <div className="ring-track" />

        <button
          type="button"
          className="ring-center"
          onClick={() => {
            navigate('/cocoon')
          }}
          aria-label={en.nav.justMe}
        >
          <Face name={myName} size="md" />
          <span className="ring-label">{en.nav.justMe}</span>
        </button>

        {visibleCircles.map((circle, i) => (
          <CircleItem key={circle.id} circle={circle} myId={myId} style={ringPos(i, totalSlots)} navigate={navigate} />
        ))}

        {hasOverflow ? (
          <button
            type="button"
            className="ring-item"
            style={ringPos(MAX_SLOTS - 1, totalSlots)}
            onClick={() => {
              navigate('/circles')
            }}
          >
            <div
              className="face face--sm"
              style={{ background: 'var(--soft-ink)', color: '#fff', fontSize: '0.6rem', fontWeight: 600 }}
            >
              {en.home.overflowMore(circles.length - (MAX_SLOTS - 1))}
            </div>
            <span className="ring-label">{en.home.allCircles(circles.length)}</span>
          </button>
        ) : (
          <button
            type="button"
            className="ring-item"
            style={ringPos(visibleCircles.length, totalSlots)}
            onClick={() => {
              navigate('/circles')
            }}
          >
            <div
              className="face face--sm"
              style={{ background: 'var(--pale-green)', color: 'var(--ink)', fontSize: '1rem', fontWeight: 300 }}
            >
              +
            </div>
            <span className="ring-label">{en.nav.newCircle}</span>
          </button>
        )}
      </div>
    </>
  )
}
