import { useState, useEffect } from 'react'
import type { Circle, Invited } from '@anvaya/shared'
import { PageFrame } from '../../components/layout/PageFrame'
import { BottomBar } from '../../components/layout/BottomBar'
import { Button } from '../../components/ui/Button'
import { Loading } from '../../components/states/Loading'
import { TryAgain } from '../../components/states/TryAgain'
import { call } from '../../api/index'
import { InviteForm } from './InviteForm'
import { RenameCircleForm } from './RenameCircleForm'
import { CirclesIcon } from '../../components/ui/icons'
import { en } from '../../copy/en'

interface ManageCircleScreenProps {
  circleId: string
  navigate: (path: string) => void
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

interface PendingListProps {
  circleId: string
  invitations: Invited[]
  onChanged: () => void
}

function PendingList({ circleId, invitations, onChanged }: PendingListProps) {
  const [loadingId, setLoadingId] = useState<string | null>(null)

  async function takeBack(invitationId: string) {
    setLoadingId(invitationId)
    await call('takeBackInvitation', { circleId, invitationId })
    setLoadingId(null)
    onChanged()
  }

  if (invitations.length === 0) {
    return <p className="screen-info">{en.manageCircle.noPending}</p>
  }

  return (
    <div className="member-list">
      {invitations.map((inv) => (
        <div key={inv.id} className="member-item">
          <span className="member-name">{inv.name}</span>
          <Button
            type="button"
            variant="secondary"
            loading={loadingId === inv.id}
            onClick={() => {
              void takeBack(inv.id)
            }}
          >
            {en.manageCircle.takeBack}
          </Button>
        </div>
      ))}
    </div>
  )
}

interface MembersListProps {
  circleId: string
  circle: Circle
  onChanged: () => void
}

function MembersList({ circleId, circle, onChanged }: MembersListProps) {
  const [loadingId, setLoadingId] = useState<string | null>(null)

  async function makeAdmin(personId: string) {
    setLoadingId(personId)
    await call('changeMember', { circleId, personId, role: 'core' })
    setLoadingId(null)
    onChanged()
  }

  async function removeMember(personId: string) {
    setLoadingId(personId)
    await call('removeMember', { circleId, personId })
    setLoadingId(null)
    onChanged()
  }

  const joined = circle.members.filter((m) => m.joined)

  return (
    <div className="member-list">
      {joined.map((member) => {
        const display = member.callName ?? member.name
        return (
          <div key={member.id} className="member-item">
            <div className="face face--sm" style={{ background: faceColor(display) }} aria-hidden="true">
              <span className="face-initials">{initials(display)}</span>
            </div>
            <span className="member-name">{display}</span>
            <span className="member-role">{member.role === 'core' ? en.circle.admin : en.circle.member}</span>
            {member.role === 'member' && (
              <Button
                type="button"
                variant="secondary"
                loading={loadingId === member.id}
                onClick={() => {
                  void makeAdmin(member.id)
                }}
              >
                {en.manageCircle.makeAdmin}
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              loading={loadingId === member.id}
              onClick={() => {
                void removeMember(member.id)
              }}
            >
              {en.actions.remove}
            </Button>
          </div>
        )
      })}
    </div>
  )
}

export function ManageCircleScreen({ circleId, navigate }: ManageCircleScreenProps) {
  const [circle, setCircle] = useState<Circle | null>(null)
  const [invitations, setInvitations] = useState<Invited[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [inviting, setInviting] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [leaveError, setLeaveError] = useState<string | null>(null)

  function fetchData() {
    void (async () => {
      const [circleRes, invRes] = await Promise.all([
        call('seeCircle', { circleId }),
        call('seeInvitations', { circleId }),
      ])
      if (!circleRes.ok) {
        if (circleRes.error === 'sign_in_required') {
          navigate('/sign-in')
          return
        }
        setError(errorMessage(circleRes.error))
        return
      }
      if (!invRes.ok) {
        setError(errorMessage(invRes.error))
        return
      }
      setCircle(circleRes.data)
      setInvitations(invRes.data.items)
    })()
  }

  async function leave() {
    setLeaveError(null)
    setLeaving(true)
    const result = await call('leaveCircle', { circleId })
    setLeaving(false)
    if (!result.ok) {
      setLeaveError(errorMessage(result.error))
      return
    }
    navigate('/circles')
  }

  // navigate/circleId are stable; runs once on mount
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(fetchData, [])

  if (error !== null) return <TryAgain onRetry={fetchData} />
  if (circle === null || invitations === null) return <Loading />

  return (
    <>
      <PageFrame>
        <div className="screen page-with-bar">
          <div className="nav-bar">
            <button
              type="button"
              className="screen-link"
              onClick={() => {
                navigate(`/circles/${circleId}`)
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
              {en.manageCircle.heading}
            </h2>
          </div>

          <RenameCircleForm
            circleId={circleId}
            currentName={circle.name}
            onRenamed={(newName) => {
              setCircle((prev) => (prev !== null ? { ...prev, name: newName } : prev))
            }}
          />

          {inviting ? (
            <InviteForm
              circle={circle}
              onDone={() => {
                setInviting(false)
                fetchData()
              }}
            />
          ) : (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setInviting(true)
              }}
            >
              {en.circle.addMember}
            </Button>
          )}

          <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1.1rem', margin: '8px 0 0' }}>
            {en.manageCircle.pendingHeading}
          </h3>
          <PendingList circleId={circleId} invitations={invitations} onChanged={fetchData} />

          <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1.1rem', margin: '8px 0 0' }}>
            {en.manageCircle.membersHeading}
          </h3>
          <MembersList circleId={circleId} circle={circle} onChanged={fetchData} />

          <div style={{ marginTop: 32, paddingTop: 16, borderTop: '1px solid var(--line)' }}>
            {leaveError !== null && (
              <p className="screen-error" role="alert">
                {leaveError}
              </p>
            )}
            <span style={{ color: 'var(--clay)' }}>
              <Button
                type="button"
                variant="secondary"
                loading={leaving}
                onClick={() => {
                  void leave()
                }}
              >
                {en.manageCircle.leaveCircle}
              </Button>
            </span>
          </div>
        </div>
      </PageFrame>
      <BottomBar navigate={navigate} />
    </>
  )
}
