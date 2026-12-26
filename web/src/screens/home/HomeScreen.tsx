import { useState } from 'react'
import type { NewsItem } from '@anvaya/shared'
import type { Page } from '../../navigation/open-page'
import { PageFrame } from '../../components/layout/PageFrame'
import { BottomBar } from '../../components/layout/BottomBar'
import { Button } from '../../components/ui/Button'
import { Field } from '../../components/ui/Field'
import { call } from '../../api/index'
import { en } from '../../copy/en'
import { CircleRing } from './CircleRing'
import { Logo } from '../../components/ui/Logo'

type HomeScreenProps = Extract<Page, { show: 'home' }> & {
  navigate: (path: string) => void
  reload: () => void
}

function errorMessage(code: string): string {
  return (en.errors as Record<string, string>)[code] ?? en.errors.internal
}

function newsHeadline(item: NewsItem): string {
  const from = item.from ?? '—'
  const what = en.newsKind[item.kind]
  return `${from} ${what}`
}

interface StartCircleProps {
  reload: () => void
}

function StartCircle({ reload }: StartCircleProps) {
  const [circleName, setCircleName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function start() {
    setError(null)
    setLoading(true)
    const result = await call('startCircle', { name: circleName.trim() })
    setLoading(false)
    if (!result.ok) {
      setError(errorMessage(result.error))
      return
    }
    reload()
  }

  return (
    <div className="screen-form">
      <h2 className="screen-heading">{en.circles.newCircleHeading}</h2>
      {error !== null && (
        <p className="screen-error" role="alert">
          {error}
        </p>
      )}
      <Field
        id="circle-name"
        label={en.fields.circleName}
        value={circleName}
        onChange={setCircleName}
        placeholder={en.fields.circleNamePlaceholder}
        required
      />
      <Button
        type="button"
        loading={loading}
        disabled={!circleName.trim()}
        onClick={() => {
          void start()
        }}
      >
        {en.actions.startCircle}
      </Button>
    </div>
  )
}

export function HomeScreen({ home, navigate, reload }: Omit<HomeScreenProps, 'show'>) {
  const firstNews = home.news[0]

  return (
    <>
      <PageFrame>
        <div className="screen page-with-bar">
          <div style={{ marginBottom: 12 }}>
            <Logo size={28} showWordmark />
          </div>
          {firstNews !== undefined ? (
            <p className="screen-info" style={{ fontWeight: 500, color: 'var(--ink)' }}>
              {newsHeadline(firstNews)}
            </p>
          ) : (
            <div>
              <p style={{ fontFamily: 'Georgia, serif', fontSize: '1.25rem', marginBottom: 4 }}>{en.home.greeting}</p>
              <p style={{ color: 'var(--soft-ink)' }}>{en.home.greetingLine}</p>
            </div>
          )}

          {home.circles.length === 0 ? (
            <StartCircle reload={reload} />
          ) : (
            <CircleRing circles={home.circles} myId={home.me.id} myName={home.me.name} navigate={navigate} />
          )}
        </div>
      </PageFrame>
      <BottomBar navigate={navigate} myName={home.me.name} />
    </>
  )
}
