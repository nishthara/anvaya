import { useState, useEffect } from 'react'
import type { Circle, Post } from '@anvaya/shared'
import { Button } from '../../components/ui/Button'
import { Loading } from '../../components/states/Loading'
import { call } from '../../api/index'
import { en } from '../../copy/en'

interface PostsListProps {
  newPosts: Post[]
  circles: Circle[]
}

function formatDate(ts: string | null): string {
  if (ts === null) return ''
  const d = new Date(ts)
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
}

function sharingLabel(post: Post, circles: Circle[]): string {
  if (post.circles === null || post.circles.length === 0) return en.cocoon.onlyYou
  const names = post.circles
    .map((id) => circles.find((c) => c.id === id)?.name)
    .filter((n): n is string => n !== undefined)
  return names.length > 0 ? en.cocoon.sharedWith(names.join(', ')) : en.cocoon.onlyYou
}

interface SharePickerProps {
  post: Post
  circles: Circle[]
  onShared: (postId: string, circleId: string) => void
}

function SharePicker({ post, circles, onShared }: SharePickerProps) {
  const [open, setOpen] = useState(false)
  const [sharing, setSharing] = useState<string | null>(null)

  const sharedIds = new Set(post.circles ?? [])
  const available = circles.filter((c) => !sharedIds.has(c.id))

  if (available.length === 0) return null

  async function share(circleId: string) {
    setSharing(circleId)
    const result = await call('sharePost', { postId: post.id, circleId })
    if (result.ok) {
      onShared(post.id, circleId)
      setOpen(false)
    }
    setSharing(null)
  }

  return (
    <div style={{ marginTop: 8 }}>
      {!open ? (
        <button
          className="screen-link"
          style={{ fontSize: '0.85rem' }}
          onClick={() => {
            setOpen(true)
          }}
        >
          {en.cocoon.shareWith}
        </button>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
          {available.map((c) => (
            <button
              key={c.id}
              type="button"
              disabled={sharing !== null}
              onClick={() => {
                void share(c.id)
              }}
              style={{
                background: sharing === c.id ? 'var(--ink)' : 'var(--pale-green)',
                color: sharing === c.id ? 'var(--paper)' : 'var(--ink)',
                border: 'none',
                borderRadius: 20,
                padding: '5px 12px',
                fontSize: '0.85rem',
                cursor: sharing !== null ? 'default' : 'pointer',
                opacity: sharing !== null && sharing !== c.id ? 0.5 : 1,
              }}
            >
              {c.name}
            </button>
          ))}
          <button
            className="screen-link"
            style={{ fontSize: '0.85rem' }}
            onClick={() => {
              setOpen(false)
            }}
          >
            {en.actions.cancel}
          </button>
        </div>
      )}
    </div>
  )
}

export function PostsList({ newPosts, circles }: PostsListProps) {
  const [fetchedPosts, setFetchedPosts] = useState<Post[]>([])
  const [next, setNext] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)

  useEffect(() => {
    void (async () => {
      const result = await call('seePosts', { private: true })
      if (result.ok) {
        setFetchedPosts(result.data.items)
        setNext(result.data.next)
      }
      setLoading(false)
    })()
  }, [])

  function loadMore() {
    if (next === null) return
    setLoadingMore(true)
    void (async () => {
      const result = await call('seePosts', { private: true, before: next })
      if (result.ok) {
        setFetchedPosts((prev) => [...prev, ...result.data.items])
        setNext(result.data.next)
      }
      setLoadingMore(false)
    })()
  }

  function handleShared(postId: string, circleId: string) {
    const update = (p: Post): Post =>
      p.id === postId ? { ...p, circles: [...(p.circles ?? []), circleId] as Post['circles'] } : p
    setFetchedPosts((prev) => prev.map(update))
  }

  if (loading) return <Loading />

  const newIds = new Set(newPosts.map((p) => p.id))
  const posts = [...newPosts, ...fetchedPosts.filter((p) => !newIds.has(p.id))]

  if (posts.length === 0) {
    return <p style={{ color: 'var(--soft-ink)', marginTop: 16 }}>{en.states.empty}</p>
  }

  return (
    <div style={{ marginTop: 24 }}>
      {posts.map((post) => (
        <div
          key={post.id}
          style={{ background: 'var(--card)', borderRadius: 23, padding: '14px 16px', marginBottom: 12 }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              marginBottom: 6,
              fontSize: '0.8rem',
              color: 'var(--soft-ink)',
            }}
          >
            <span>{formatDate(post.createdAt)}</span>
            <span>{sharingLabel(post, circles)}</span>
          </div>
          {post.text !== null && <p style={{ margin: 0, fontSize: '1rem', lineHeight: 1.5 }}>{post.text}</p>}
          <SharePicker post={post} circles={circles} onShared={handleShared} />
        </div>
      ))}
      {next !== null && (
        <Button variant="secondary" loading={loadingMore} onClick={loadMore}>
          {en.timeline.loadMore}
        </Button>
      )}
    </div>
  )
}
