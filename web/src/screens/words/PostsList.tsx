import { useState, useEffect } from 'react'
import type { Post } from '@anvaya/shared'
import { Button } from '../../components/ui/Button'
import { Loading } from '../../components/states/Loading'
import { call } from '../../api/index'
import { en } from '../../copy/en'

interface PostsListProps {
  newPosts: Post[]
}

function formatDate(ts: string | null): string {
  if (ts === null) return ''
  const d = new Date(ts)
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

function sharingLabel(post: Post): string {
  if (post.circles === null || post.circles.length === 0) return en.cocoon.onlyYou
  return en.cocoon.sharedWith(String(post.circles.length))
}

export function PostsList({ newPosts }: PostsListProps) {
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
          style={{
            background: 'var(--card)',
            borderRadius: 23,
            padding: '14px 16px',
            marginBottom: 12,
          }}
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
            <span>{sharingLabel(post)}</span>
          </div>
          {post.text !== null && <p style={{ margin: 0, fontSize: '1rem', lineHeight: 1.5 }}>{post.text}</p>}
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
