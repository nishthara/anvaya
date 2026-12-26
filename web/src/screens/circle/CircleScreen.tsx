import { useState, useEffect } from 'react'
import type { Circle, Member } from '@anvaya/shared'
import { PageFrame } from '../../components/layout/PageFrame'
import { BottomBar } from '../../components/layout/BottomBar'
import { Button } from '../../components/ui/Button'
import { Loading } from '../../components/states/Loading'
import { TryAgain } from '../../components/states/TryAgain'
import { call } from '../../api/index'
import { InviteForm } from './InviteForm'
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

interface FaceCardProps {
  member: Member
}

function FaceCard({ member }: FaceCardProps) {
  const display = member.callName ?? member.name
  const muted = !member.joined

  return (
    <div className="face-card" style={{ opacity: muted ? 0.6 : 1 }}>
      <div className="face face--lg" style={{ background: faceColor(display) }} aria-hidden="true">
        <span className="face-initials">{initials(display)}</span>
      </div>
      <span className="face-card-name">{display}</span>
      {muted && <span style={{ fontSize: '0.7rem', color: 'var(--soft-ink)' }}>(invited)</span>}
    </div>
  )
}

const FACE_LIMIT = 6

export function CircleScreen({ circleId, navigate, reload: _reload }: CircleScreenProps) {
  const [circle, setCircle] = useState<Circle | null>(null)
  const [myId, setMyId] = useState<string | null>(null)
  const [myName, setMyName] = useState<string | undefined>(undefined)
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
      setMyId(meRes.data.id)
      setMyName(meRes.data.name)
      setCircle(circleRes.data)
    })()
  }

  // navigate/circleId are stable references; effect runs once on mount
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

          <h2 className="screen-heading">{circle.name}</h2>

          {isCore && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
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
            </div>
          )}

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
              {visibleMembers.map((member) => (
                <FaceCard key={member.id} member={member} />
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
        </div>
      </PageFrame>
      <BottomBar navigate={navigate} myName={myName} />
    </>
  )
}
