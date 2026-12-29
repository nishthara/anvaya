import { useState, useRef, useEffect } from 'react'
import { en } from '../../copy/en'
import { Button } from '../ui/Button'

interface RecorderProps {
  onRecorded: (blob: Blob, mimeType: string) => void
  onCancel?: () => void
}

type RecorderState = 'idle' | 'recording' | 'done' | 'error'

function pickMime(): string {
  return MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4'
}

function formatTime(seconds: number): string {
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`
}

export function Recorder({ onRecorded, onCancel }: RecorderProps) {
  const [state, setState] = useState<RecorderState>('idle')
  const [seconds, setSeconds] = useState(0)
  const [objectUrl, setObjectUrl] = useState<string | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [mime, setMime] = useState('')

  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => {
        t.stop()
      })
      if (intervalRef.current !== null) clearInterval(intervalRef.current)
      if (objectUrl !== null) URL.revokeObjectURL(objectUrl)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function startRecording() {
    const mimeType = pickMime()
    setMime(mimeType)
    chunksRef.current = []

    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        streamRef.current = stream
        const recorder = new MediaRecorder(stream, { mimeType })
        recorderRef.current = recorder

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data)
        }

        recorder.onstop = () => {
          const recorded = new Blob(chunksRef.current, { type: mimeType })
          const url = URL.createObjectURL(recorded)
          setBlob(recorded)
          setObjectUrl(url)
          setState('done')
          stream.getTracks().forEach((t) => {
            t.stop()
          })
        }

        recorder.start()
        setState('recording')
        setSeconds(0)
        intervalRef.current = setInterval(() => {
          setSeconds((s) => s + 1)
        }, 1000)
      })
      .catch(() => {
        setState('error')
      })
  }

  function stopRecording() {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
    recorderRef.current?.stop()
  }

  function recordAgain() {
    if (objectUrl !== null) {
      URL.revokeObjectURL(objectUrl)
      setObjectUrl(null)
    }
    setBlob(null)
    setSeconds(0)
    setState('idle')
  }

  function useRecording() {
    if (blob !== null) onRecorded(blob, mime)
  }

  if (state === 'error') {
    return (
      <div className="recorder">
        <p style={{ color: 'var(--clay)' }}>{en.recorder.unavailable}</p>
        {onCancel !== undefined && (
          <Button variant="secondary" onClick={onCancel}>
            {en.actions.cancel}
          </Button>
        )}
      </div>
    )
  }

  if (state === 'done' && objectUrl !== null) {
    return (
      <div className="recorder">
        <audio controls src={objectUrl} style={{ width: '100%' }} />
        <Button onClick={useRecording}>{en.recorder.send}</Button>
        <button className="screen-link" onClick={recordAgain}>
          {en.recorder.again}
        </button>
      </div>
    )
  }

  if (state === 'recording') {
    return (
      <div className="recorder">
        <button className="recorder-btn recorder-btn--recording" aria-label="Stop recording" onClick={stopRecording}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
            <rect x="4" y="4" width="16" height="16" rx="2" />
          </svg>
        </button>
        <span className="recorder-timer">{formatTime(seconds)}</span>
      </div>
    )
  }

  return (
    <div className="recorder">
      <button className="recorder-btn recorder-btn--idle" aria-label="Start recording" onClick={startRecording}>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 1a4 4 0 0 1 4 4v7a4 4 0 0 1-8 0V5a4 4 0 0 1 4-4zm7 10a1 1 0 0 1 2 0 9 9 0 0 1-8 8.94V22h2a1 1 0 0 1 0 2H9a1 1 0 0 1 0-2h2v-2.06A9 9 0 0 1 3 11a1 1 0 0 1 2 0 7 7 0 0 0 14 0z" />
        </svg>
      </button>
      <span style={{ color: 'var(--soft-ink)', fontSize: '0.95rem' }}>{en.recorder.tap}</span>
    </div>
  )
}
