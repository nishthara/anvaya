import { useState } from 'react'
import { call } from '../../api/index'
import { Button } from '../ui/Button'

interface AudioPlayerProps {
  turnId: string
  label?: string
}

type PlayerState = 'idle' | 'loading' | 'ready' | 'error'

export function AudioPlayer({ turnId, label = 'Listen' }: AudioPlayerProps) {
  const [state, setState] = useState<PlayerState>('idle')
  const [url, setUrl] = useState<string | null>(null)

  async function load() {
    setState('loading')
    const result = await call('play', { turnId })
    if (result.ok) {
      setUrl(result.data.url)
      setState('ready')
    } else {
      setState('error')
    }
  }

  if (state === 'error') {
    return <p style={{ color: 'var(--clay)', fontSize: '0.9rem' }}>Could not load audio.</p>
  }

  if (state === 'ready' && url !== null) {
    return <audio controls src={url} style={{ width: '100%' }} />
  }

  return (
    <Button
      variant="secondary"
      disabled={state === 'loading'}
      loading={state === 'loading'}
      onClick={() => {
        void load()
      }}
    >
      {state === 'loading' ? 'Loading…' : label}
    </Button>
  )
}
