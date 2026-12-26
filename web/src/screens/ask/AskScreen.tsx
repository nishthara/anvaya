import { useState, useEffect } from 'react'
import type { Circle, Member } from '@anvaya/shared'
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

interface PersonPickerProps {
  circles: Circle[]
  onPick: (chosen: Chosen) => void
}

function PersonPicker({ circles, onPick }: PersonPickerProps) {
  return (
    <div className="screen">
      <h2 className="screen-heading">{en.ask.pickPerson}</h2>
      <div className="member-list">
        {circles.flatMap((circle) =>
          circle.members
            .filter((m: Member) => m.joined)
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
        {copied ? 'Copied!' : en.actions.copyLink}
      </Button>
      <div className="screen-actions" style={{ marginTop: 16 }}>
        <Button
          onClick={() => {
            navigate('/')
          }}
        >
          {en.actions.done}
        </Button>
      </div>
    </div>
  )
}

export function AskScreen({ navigate }: AskScreenProps) {
  const [circles, setCircles] = useState<Circle[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [chosen, setChosen] = useState<Chosen | null>(null)
  const [linkUrl, setLinkUrl] = useState<string | null>(null)

  function fetchCircles() {
    void (async () => {
      const result = await call('seeCircles', {})
      if (result.ok) {
        setCircles(result.data.items)
      } else {
        setLoadError(true)
      }
    })()
  }

  useEffect(fetchCircles, [])

  if (loadError) return <TryAgain onRetry={fetchCircles} />
  if (circles === null) return <Loading />

  return (
    <PageFrame>
      {linkUrl !== null ? (
        <SentView linkUrl={linkUrl} navigate={navigate} />
      ) : chosen !== null ? (
        <AskComposeForm
          chosen={chosen}
          onBack={() => {
            setChosen(null)
          }}
          onSent={(url) => {
            setLinkUrl(url)
          }}
        />
      ) : (
        <PersonPicker circles={circles} onPick={setChosen} />
      )}
    </PageFrame>
  )
}
