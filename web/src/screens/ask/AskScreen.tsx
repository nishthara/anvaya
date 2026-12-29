import { useState, useEffect } from 'react'
import type { Child, Circle, Member } from '@anvaya/shared'
import { PageFrame } from '../../components/layout/PageFrame'
import { Button } from '../../components/ui/Button'
import { Loading } from '../../components/states/Loading'
import { TryAgain } from '../../components/states/TryAgain'
import { AskComposeForm } from './AskComposeForm'
import type { Chosen } from './AskComposeForm'
import { call } from '../../api/index'
import { en } from '../../copy/en'

interface AskScreenProps {
  navigate: (path: string) => void
}

function faceColor(name: string): string {
  const hue = name.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) % 360
  return `hsl(${String(hue)}, 45%, 60%)`
}

function initials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

// ── PersonPicker ───────────────────────────────────────────────────────────────

interface PersonPickerProps {
  circles: Circle[]
  currentUserId: string
  onPick: (chosen: Chosen) => void
}

function PersonPicker({ circles, currentUserId, onPick }: PersonPickerProps) {
  return (
    <div className="screen">
      <h2 className="screen-heading">{en.ask.pickPerson}</h2>
      <div className="member-list">
        {circles.flatMap((circle) =>
          circle.members
            .filter((m: Member) => m.joined && m.id !== currentUserId)
            .map((m: Member) => {
              const display = m.callName ?? m.name
              return (
                <button
                  key={`${circle.id}-${m.id}`}
                  className="member-item"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    width: '100%',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    textAlign: 'left',
                    padding: '10px 0',
                    minHeight: 48,
                  }}
                  onClick={() => {
                    onPick({ memberId: m.id, memberName: display, circleId: circle.id })
                  }}
                >
                  <div
                    className="face"
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: '50%',
                      background: faceColor(display),
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.9rem',
                      fontWeight: 600,
                      color: '#fff',
                      flexShrink: 0,
                    }}
                    aria-hidden="true"
                  >
                    {initials(display)}
                  </div>
                  <div>
                    <div className="member-name">{display}</div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--soft-ink)' }}>{circle.name}</div>
                  </div>
                </button>
              )
            }),
        )}
      </div>
    </div>
  )
}

// ── WhoIsAsking ────────────────────────────────────────────────────────────────

interface WhoIsAskingProps {
  children: Child[]
  memberName: string
  onPick: (child: Child | null) => void
  onBack: () => void
}

function WhoIsAsking({ children, memberName, onPick, onBack }: WhoIsAskingProps) {
  return (
    <div className="screen">
      <h2 className="screen-heading" style={{ fontFamily: 'Georgia, serif' }}>
        {en.ask.whoIsAsking}
      </h2>
      <p style={{ color: 'var(--soft-ink)', marginBottom: 16 }}>{en.ask.whoIsAskingBody(memberName)}</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Button
          onClick={() => {
            onPick(null)
          }}
        >
          {en.ask.askerMe}
        </Button>
        {children.map((child) => (
          <Button
            key={child.id}
            variant="secondary"
            onClick={() => {
              onPick(child)
            }}
          >
            {child.name}
          </Button>
        ))}
      </div>
      <div style={{ marginTop: 16 }}>
        <button className="screen-link" onClick={onBack}>
          {en.actions.back}
        </button>
      </div>
    </div>
  )
}

// ── SentView ──────────────────────────────────────────────────────────────────

interface SentProps {
  linkUrl: string
  navigate: (path: string) => void
}

function SentView({ linkUrl, navigate }: SentProps) {
  const [copied, setCopied] = useState(false)

  function copyLink() {
    void navigator.clipboard.writeText(linkUrl).then(() => {
      setCopied(true)
      setTimeout(() => {
        setCopied(false)
      }, 2000)
    })
  }

  return (
    <div className="screen">
      <h2 className="screen-heading" style={{ fontFamily: 'Georgia, serif' }}>
        {en.ask.sent}
      </h2>
      <p className="screen-subheading">{en.ask.sentBody}</p>
      <div
        style={{
          background: 'var(--pale-green)',
          borderRadius: 14,
          padding: '12px 16px',
          marginBottom: 16,
          wordBreak: 'break-all',
          fontSize: '0.9rem',
        }}
      >
        {linkUrl}
      </div>
      <Button variant="secondary" onClick={copyLink}>
        {copied ? en.actions.copied : en.actions.copyLink}
      </Button>
      <div className="screen-actions" style={{ marginTop: 16 }}>
        <Button
          onClick={() => {
            try {
              navigate(new URL(linkUrl).pathname)
            } catch {
              navigate('/')
            }
          }}
        >
          {en.actions.done}
        </Button>
      </div>
    </div>
  )
}

// ── AskScreen ─────────────────────────────────────────────────────────────────

type Step =
  | { name: 'pick' }
  | { name: 'who'; chosen: Chosen }
  | { name: 'compose'; chosen: Chosen; child: Child | null }
  | { name: 'sent'; linkUrl: string }

export function AskScreen({ navigate }: AskScreenProps) {
  const [circles, setCircles] = useState<Circle[] | null>(null)
  const [myChildren, setMyChildren] = useState<Child[]>([])
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [step, setStep] = useState<Step>({ name: 'pick' })

  function fetchData() {
    void (async () => {
      const [circlesResult, profileResult, childrenResult] = await Promise.all([
        call('seeCircles', {}),
        call('seeProfile', {}),
        call('seeChildren', {}),
      ])
      if (circlesResult.ok && profileResult.ok) {
        setCircles(circlesResult.data.items)
        setCurrentUserId(profileResult.data.id)
        if (childrenResult.ok) setMyChildren(childrenResult.data.items)
      } else {
        setLoadError(true)
      }
    })()
  }

  useEffect(fetchData, [])

  if (loadError) return <TryAgain onRetry={fetchData} />
  if (circles === null || currentUserId === null) return <Loading />

  function pickPerson(chosen: Chosen) {
    const circleChildren = myChildren.filter((c) => c.circleId === chosen.circleId)
    if (circleChildren.length > 0) {
      setStep({ name: 'who', chosen })
    } else {
      setStep({ name: 'compose', chosen, child: null })
    }
  }

  return (
    <PageFrame>
      {step.name === 'sent' ? (
        <SentView linkUrl={step.linkUrl} navigate={navigate} />
      ) : step.name === 'compose' ? (
        <AskComposeForm
          chosen={step.chosen}
          child={step.child}
          onBack={() => {
            const circleChildren = myChildren.filter((c) => c.circleId === step.chosen.circleId)
            setStep(circleChildren.length > 0 ? { name: 'who', chosen: step.chosen } : { name: 'pick' })
          }}
          onSent={(url) => {
            setStep({ name: 'sent', linkUrl: url })
          }}
        />
      ) : step.name === 'who' ? (
        <WhoIsAsking
          children={myChildren.filter((c) => c.circleId === step.chosen.circleId)}
          memberName={step.chosen.memberName}
          onPick={(child) => {
            setStep({ name: 'compose', chosen: step.chosen, child })
          }}
          onBack={() => {
            setStep({ name: 'pick' })
          }}
        />
      ) : (
        <PersonPicker circles={circles} currentUserId={currentUserId} onPick={pickPerson} />
      )}
    </PageFrame>
  )
}
