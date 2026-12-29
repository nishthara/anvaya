import { useState, useEffect } from 'react'
import type { Circle, Post, Profile } from '@anvaya/shared'
import { PageFrame } from '../../components/layout/PageFrame'
import { BottomBar } from '../../components/layout/BottomBar'
import { Button } from '../../components/ui/Button'
import { Loading } from '../../components/states/Loading'
import { TryAgain } from '../../components/states/TryAgain'
import { NewPostForm } from './NewPostForm'
import { PostsList } from './PostsList'
import { call } from '../../api/index'
import { en } from '../../copy/en'

interface CocoonScreenProps {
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

function errorMessage(code: string): string {
  return (en.errors as Record<string, string>)[code] ?? en.errors.internal
}

interface ProfileCardProps {
  profile: Profile
  onSignOut: () => void
  signingOut: boolean
}

function ProfileCard({ profile, onSignOut, signingOut }: ProfileCardProps) {
  const display = profile.name
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '24px 0 16px' }}>
      <div
        className="face"
        style={{
          width: 80,
          height: 80,
          borderRadius: '50%',
          background: faceColor(display),
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '1.75rem',
          fontWeight: 600,
          color: '#fff',
          flexShrink: 0,
        }}
        aria-hidden="true"
      >
        {initials(display)}
      </div>
      <div style={{ textAlign: 'center' }}>
        <p style={{ fontFamily: 'Georgia, serif', fontSize: '1.2rem', margin: 0, color: 'var(--ink)' }}>{display}</p>
      </div>
      <Button type="button" variant="secondary" loading={signingOut} onClick={onSignOut}>
        {en.actions.signOut}
      </Button>
    </div>
  )
}

export function CocoonScreen({ navigate }: CocoonScreenProps) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [circles, setCircles] = useState<Circle[]>([])
  const [error, setError] = useState<string | null>(null)
  const [signingOut, setSigningOut] = useState(false)
  const [newPosts, setNewPosts] = useState<Post[]>([])

  function fetchData() {
    void (async () => {
      const [profileResult, circlesResult] = await Promise.all([call('seeProfile', {}), call('seeCircles', {})])
      if (!profileResult.ok) {
        if (profileResult.error === 'sign_in_required') {
          navigate('/sign-in')
          return
        }
        setError(errorMessage(profileResult.error))
        return
      }
      setProfile(profileResult.data)
      if (circlesResult.ok) setCircles(circlesResult.data.items)
    })()
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(fetchData, [])

  async function signOut() {
    setSigningOut(true)
    await call('signOut', {})
    navigate('/sign-in')
  }

  if (error !== null) return <TryAgain onRetry={fetchData} />
  if (profile === null) return <Loading />

  return (
    <>
      <PageFrame>
        <div className="screen page-with-bar">
          <h2 className="screen-heading">{en.pages.cocoon}</h2>
          <ProfileCard
            profile={profile}
            onSignOut={() => {
              void signOut()
            }}
            signingOut={signingOut}
          />
          <NewPostForm
            onCreated={(post) => {
              setNewPosts((prev) => [post, ...prev])
            }}
          />
          <PostsList newPosts={newPosts} circles={circles} />
        </div>
      </PageFrame>
      <BottomBar navigate={navigate} />
    </>
  )
}
