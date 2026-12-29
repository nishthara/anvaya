import { useState } from 'react'
import { call } from '../../api/index'
import { HeadphonesIcon } from '../ui/icons'

interface AudioPlayerProps {
  turnId: string
}

type PlayerState = 'idle' | 'loading' | 'ready' | 'error'

export function AudioPlayer({ turnId }: AudioPlayerProps) {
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
    <button
      type="button"
      disabled={state === 'loading'}
      onClick={() => {
        void load()
      }}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        background: 'var(--pale-green)',
        border: 'none',
        borderRadius: 20,
        padding: '7px 14px',
        cursor: state === 'loading' ? 'default' : 'pointer',
        color: 'var(--ink)',
        fontSize: '0.9rem',
        fontWeight: 500,
        opacity: state === 'loading' ? 0.6 : 1,
      }}
      aria-label="Listen"
    >
      <HeadphonesIcon size={18} />
      {state === 'loading' ? 'Loading…' : 'Listen'}
    </button>
  )
}
