import { useState, useEffect } from 'react'
import type { AudioContentType } from '@anvaya/shared'
import { PageFrame } from '../../components/layout/PageFrame'
import { Button } from '../../components/ui/Button'
import { Loading } from '../../components/states/Loading'
import { TryAgain } from '../../components/states/TryAgain'
import { Recorder } from '../../components/media/Recorder'
import { call } from '../../api/index'
import { en } from '../../copy/en'

interface AnswerScreenProps {
  token: string | null
  navigate: (path: string) => void
}

type Stage = 'loading' | 'question' | 'record' | 'review' | 'sending' | 'sent' | 'error'

interface QuestionData {
  threadId: string
  askedBy: string
  tellerName: string
  language: string
  question: string | null
  readAloudUrl: string | null
  originalUrl: string | null
}

function errorMessage(code: string): string {
  return (en.errors as Record<string, string>)[code] ?? en.errors.internal
}

interface ReviewFormProps {
  localUrl: string
  onRecordAgain: () => void
  onSend: (aiAllowed: boolean) => void
  sending: boolean
  error: string | null
}

function ReviewForm({ localUrl, onRecordAgain, onSend, sending, error }: ReviewFormProps) {
  const [aiAllowed, setAiAllowed] = useState<boolean | null>(null)

  return (
    <div className="screen">
      <p className="screen-heading" style={{ fontFamily: 'Georgia, serif' }}>
        {en.answer.reviewHeading}
      </p>
      <audio controls src={localUrl} style={{ width: '100%' }} />
      <button className="screen-link" onClick={onRecordAgain}>
        {en.answer.recordAgain}
      </button>
      <fieldset style={{ border: 'none', padding: 0, margin: '16px 0 0' }}>
        <legend style={{ fontWeight: 600, marginBottom: 8 }}>{en.answer.consentQuestion}</legend>
        <label style={{ display: 'block', padding: '8px 0', fontSize: '1rem' }}>
          <input
            type="radio"
            name="ai"
            value="yes"
            onChange={() => {
              setAiAllowed(true)
            }}
            style={{ marginRight: 8 }}
          />
          {en.answer.consentYes}
        </label>
        <label style={{ display: 'block', padding: '8px 0', fontSize: '1rem' }}>
          <input
            type="radio"
            name="ai"
            value="no"
            onChange={() => {
              setAiAllowed(false)
            }}
            style={{ marginRight: 8 }}
          />
          {en.answer.consentNo}
        </label>
      </fieldset>
      {error !== null && <p className="screen-error">{error}</p>}
      <Button
        disabled={aiAllowed === null}
        loading={sending}
        onClick={() => {
          if (aiAllowed !== null) onSend(aiAllowed)
        }}
      >
        {en.actions.send}
      </Button>
    </div>
  )
}

interface QuestionViewProps {
  question: QuestionData | null
  onRecord: () => void
}

function QuestionView({ question, onRecord }: QuestionViewProps) {
  return (
    <div className="screen">
      {question !== null && (
        <>
          <p style={{ fontFamily: 'Georgia, serif', fontSize: '1.1rem' }}>{en.answer.hasQuestion(question.askedBy)}</p>
          {question.readAloudUrl !== null && (
            <audio controls src={question.readAloudUrl} style={{ width: '100%', marginBottom: 16 }} />
          )}
          {question.question !== null && (
            <div
              style={{
                background: 'var(--pale-green)',
                borderRadius: 14,
                padding: '12px 16px',
                marginBottom: 16,
              }}
            >
              <p style={{ margin: 0, fontSize: '1.05rem' }}>{question.question}</p>
            </div>
          )}
        </>
      )}
      <Button onClick={onRecord}>{en.answer.recordPrompt}</Button>
    </div>
  )
}

export function AnswerScreen({ token: _, navigate }: AnswerScreenProps) {
  const [stage, setStage] = useState<Stage>('loading')
  const [question, setQuestion] = useState<QuestionData | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [mime, setMime] = useState('')
  const [localUrl, setLocalUrl] = useState<string | null>(null)
  const [sendError, setSendError] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      const result = await call('seeQuestion', {})
      if (!result.ok) {
        if (result.error === 'sign_in_required') {
          navigate('/sign-in')
          return
        }
        setStage('error')
        return
      }
      setQuestion(result.data)
      setStage('question')
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function sendAnswer(aiAllowed: boolean) {
    if (blob === null) return
    setStage('sending')
    setSendError(null)
    const upload = await call('startAnswerUpload', { contentType: mime as AudioContentType })
    if (!upload.ok) {
      setSendError(errorMessage(upload.error))
      setStage('review')
      return
    }
    await fetch(upload.data.uploadUrl, { method: 'PUT', body: blob, headers: { 'Content-Type': mime } })
    const result = await call('answer', { audioId: upload.data.audioId, aiAllowed })
    if (result.ok) {
      if (localUrl !== null) URL.revokeObjectURL(localUrl)
      setStage('sent')
    } else {
      setSendError(errorMessage(result.error))
      setStage('review')
    }
  }

  if (stage === 'loading') return <Loading />
  if (stage === 'error') return <TryAgain />

  if (stage === 'sent') {
    return (
      <PageFrame>
        <div className="screen">
          <h2 style={{ fontFamily: 'Georgia, serif', fontSize: '1.5rem' }}>{en.answer.sent}</h2>
          <p className="screen-subheading">{en.answer.sentBody}</p>
        </div>
      </PageFrame>
    )
  }

  if ((stage === 'review' || stage === 'sending') && localUrl !== null) {
    return (
      <PageFrame>
        <ReviewForm
          localUrl={localUrl}
          onRecordAgain={() => {
            setStage('record')
          }}
          onSend={(aiAllowed) => {
            void sendAnswer(aiAllowed)
          }}
          sending={stage === 'sending'}
          error={sendError}
        />
      </PageFrame>
    )
  }

  if (stage === 'record') {
    return (
      <PageFrame>
        <div className="screen">
          <p className="screen-subheading">{en.answer.tellStory}</p>
          <Recorder
            onRecorded={(b, m) => {
              setBlob(b)
              setMime(m)
              setLocalUrl(URL.createObjectURL(b))
              setStage('review')
            }}
            onCancel={() => {
              setStage('question')
            }}
          />
        </div>
      </PageFrame>
    )
  }

  return (
    <PageFrame>
      <QuestionView
        question={question}
        onRecord={() => {
          setStage('record')
        }}
      />
    </PageFrame>
  )
}
