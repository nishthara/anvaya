import type { Child, ChildId, Post } from '@anvaya/shared'
import { useChildPosts } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { Link } from '../router'
import { cameFrom } from '../way-back'
import { Opens, PartNotNow } from './opens'
import { aboutPost } from './timeline'

/** Sharing or asking something new for this child. */
export function ForThisChild({ child: { id, name } }: { child: Child }) {
  const copy = useWords()
  return (
    <>
      <Link to={`/post?child=${id}`} className="big quiet" data-step="child.share">
        {copy.children.share({ name })}
      </Link>
      <Link to={`/ask?child=${id}`} className="big quiet" data-step="child.ask">
        {copy.children.ask({ name })}
      </Link>
    </>
  )
}

/** What they shared for this child. It loads once it is opened. */
export function SharedFor({ child: { id } }: { child: Child }) {
  const copy = useWords()
  return (
    <Opens title={copy.children.shared} step="child.shared">
      <Posts childId={id} />
    </Opens>
  )
}

function Posts({ childId }: { childId: ChildId }) {
  const copy = useWords()
  const [state, flow] = useChildPosts(childId)
  if (state.show !== 'ready') return <PartNotNow show={state.show} again={() => void flow.open()} />
  const { posts, more } = state.data
  if (posts.length === 0) return <p className="soft">{copy.time.none}</p>
  return (
    <>
      {posts.map((post) => (
        <Link
          key={post.id}
          to={cameFrom(`/posts/${post.id}`, `/children/${childId}`)}
          className="card"
          data-step="child.post"
        >
          {post.text !== null && <span className="quote short">{post.text}</span>}
          <Note post={post} />
        </Link>
      ))}
      {more === 'failed' && <p role="alert">{copy.circle.olderFailed}</p>}
      {more !== 'none' && (
        <button className="big quiet" disabled={more === 'loading'} onClick={() => void flow.more()}>
          {more === 'loading' ? copy.circle.loadingOlder : copy.circle.older}
        </button>
      )}
    </>
  )
}

function Note({ post }: { post: Post }) {
  const [{ words: copy, tag }] = useLanguage()
  const note = [post.circles?.length === 0 && copy.thing.private, aboutPost(post, copy, tag)]
    .filter(Boolean)
    .join(' · ')
  return note === '' ? null : <span className="small soft">{note}</span>
}
