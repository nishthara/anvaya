import { useState } from 'react'
import type { Circle, ThreadCard } from '@anvaya/shared'
import type { Page } from '../../navigation/open-page'
import { PageFrame } from '../../components/layout/PageFrame'
import { BottomBar } from '../../components/layout/BottomBar'
import { Button } from '../../components/ui/Button'
import { en } from '../../copy/en'
import { CircleRing } from './CircleRing'
import { CalendarView, DayPanel } from './CalendarView'
import type { SelectedDay } from './CalendarView'
import { Logo } from '../../components/ui/Logo'
import madhubanTree from '../../assets/madhubani-tree.png'

type HomeScreenProps = Extract<Page, { show: 'home' }> & {
  navigate: (path: string) => void
  reload: () => void
}

function NoCircles({ navigate }: { navigate: (p: string) => void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
      <p style={{ color: 'var(--soft-ink)', margin: 0 }}>{en.home.noCircleBody}</p>
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          navigate('/circles')
        }}
      >
        {en.home.noCircle}
      </Button>
    </div>
  )
}

interface ThreadsListProps {
  threads: ThreadCard[]
  circles: Circle[]
  myId: string
  navigate: (p: string) => void
}

function memberName(circles: Circle[], personId: string): string {
  for (const circle of circles) {
    const m = circle.members.find((mem) => mem.id === personId)
    if (m) return m.callName ?? m.name
  }
  return '?'
}

function ThreadsList({ threads, circles, myId, navigate }: ThreadsListProps) {
  if (threads.length === 0) return null

  return (
    <div style={{ marginTop: 8 }}>
      {threads.map((thread) => {
        const askerName = memberName(circles, thread.askedBy)
        const tellerName = memberName(circles, thread.tellerId)
        const isTeller = myId === thread.tellerId
        return (
          <button
            key={thread.id}
            type="button"
            onClick={() => {
              navigate(`/threads/${thread.id}`)
            }}
            style={{
              display: 'block',
              width: '100%',
              textAlign: 'left',
              background: 'var(--card)',
              borderRadius: 16,
              padding: '14px 16px',
              marginBottom: 8,
              border: 'none',
              cursor: 'pointer',
            }}
          >
            <div style={{ fontSize: '0.8rem', color: 'var(--soft-ink)', marginBottom: 4 }}>
              {askerName} → {tellerName}
            </div>
            {thread.question !== null && (
              <p style={{ margin: '0 0 6px', fontSize: '0.95rem', color: 'var(--ink)', lineHeight: 1.4 }}>
                {thread.question}
              </p>
            )}
            <span style={{ fontSize: '0.8rem', color: 'var(--accent)', fontWeight: 500 }}>
              {isTeller ? en.pages.answer : en.pages.listen} →
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function HomeScreen({ home, navigate, reload: _reload }: Omit<HomeScreenProps, 'show'>) {
  const [selectedDay, setSelectedDay] = useState<SelectedDay | null>(null)
  return (
    <>
      <PageFrame>
        <div className="screen page-with-bar">
          <div style={{ marginBottom: 12 }}>
            <Logo size={28} showWordmark />
          </div>

          <div>
            <p style={{ fontFamily: 'Georgia, serif', fontSize: '1.25rem', marginBottom: 4 }}>{en.home.greeting}</p>
            <p style={{ color: 'var(--soft-ink)' }}>{en.home.greetingLine}</p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'flex-start' }}>
            <div style={{ flex: '1 1 280px', minWidth: 0 }}>
              {home.circles.length === 0 ? (
                <NoCircles navigate={navigate} />
              ) : (
                <CircleRing circles={home.circles} myId={home.me.id} myName={home.me.name} navigate={navigate} />
              )}

              <ThreadsList threads={home.threads} circles={home.circles} myId={home.me.id} navigate={navigate} />

              <div style={{ marginTop: 24 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
                  <CalendarView entries={home.memories} selectedDay={selectedDay} onSelectDay={setSelectedDay} />
                  {selectedDay !== null && <DayPanel entries={home.memories} day={selectedDay} navigate={navigate} />}
                </div>
              </div>
            </div>

            {home.circles.length === 0 && (
              <div style={{ flex: '0 1 auto', display: 'flex', justifyContent: 'center', alignItems: 'flex-start' }}>
                <img
                  src={madhubanTree}
                  alt=""
                  aria-hidden="true"
                  style={{ maxWidth: 300, width: '100%', height: 'auto' }}
                />
              </div>
            )}
          </div>
        </div>
      </PageFrame>
      <BottomBar navigate={navigate} />
    </>
  )
}
