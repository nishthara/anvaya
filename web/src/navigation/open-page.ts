import type { Circle, Entry, Profile, Thread, ThreadCard } from '@anvaya/shared'
import type { Call, Result } from '../api/client'

interface Home {
  me: Profile
  circles: Circle[]
  /** Threads across all circles that have no story yet. */
  threads: ThreadCard[]
  /** Memories and posts ordered by when they happened, for the Shared Memories list. */
  memories: Entry[]
}

export type Page =
  | { show: 'home'; home: Home }
  | { show: 'thread'; thread: Thread }
  /** `then` is where to go afterwards. */
  | { show: 'sign_in'; then: string }
  /** `/sign-up` — create a new account. */
  | { show: 'sign_up' }
  /** The `/reset-password` page. `token` comes from the URL hash. */
  | { show: 'reset_password'; token: string | null }
  /** The `/join` page. `token` comes from the URL hash. */
  | { show: 'join'; token: string | null }
  /** The `/answer` page. `token` is the private link token from the URL hash. */
  | { show: 'answer'; token: string | null }
  /** `/circles` — the list of all circles. */
  | { show: 'circles' }
  /** `/circles/:id` — a single circle. */
  | { show: 'circle'; circleId: string }
  /** `/circles/:id/manage` — manage a circle (admin). */
  | { show: 'manage_circle'; circleId: string }
  /** `/ask` — pick a person and record or type a question. */
  | { show: 'ask' }
  /** `/timeline` — the family timeline grouped by day. */
  | { show: 'timeline' }
  /** `/cocoon` — the private journal. */
  | { show: 'cocoon' }
  /** `/show` — the shadow puppet show. */
  | { show: 'show' }
  /** Says the same thing whether it is someone else's or was never there. */
  | { show: 'nothing_here' }
  | { show: 'try_again' }

const THREAD = /^\/threads\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/
const CIRCLE = /^\/circles\/([0-9a-f-]{36})$/
const MANAGE = /^\/circles\/([0-9a-f-]{36})\/manage$/

const STATIC: Partial<Record<string, Page>> = {
  '/circles': { show: 'circles' },
  /** Backwards compat: old `/circle` link now opens the circles list. */
  '/circle': { show: 'circles' },
  '/ask': { show: 'ask' },
  '/timeline': { show: 'timeline' },
  '/cocoon': { show: 'cocoon' },
  '/show': { show: 'show' },
  '/sign-up': { show: 'sign_up' },
  '/sign-in': { show: 'sign_in', then: '/' },
}

function tokenPage(path: string, token: string | null): Page | null {
  if (path === '/reset-password') return { show: 'reset_password', token }
  if (path === '/join') return { show: 'join', token }
  if (path === '/answer') return { show: 'answer', token }
  return null
}

function dynamicPage(path: string): Page | null {
  const manageId = MANAGE.exec(path)?.[1]
  if (manageId !== undefined) return { show: 'manage_circle', circleId: manageId }
  const circleId = CIRCLE.exec(path)?.[1]
  if (circleId !== undefined) return { show: 'circle', circleId }
  return null
}

/** Decides what someone sees when they open Anvaya, or a link into it. Only known pages open. */
export async function openPage(call: Call, path: string, _search = '', hash = ''): Promise<Page> {
  const staticPage = STATIC[path]
  if (staticPage !== undefined) return staticPage
  /** Tokens travel after `#` so they never appear in server logs. */
  const token = hash.startsWith('#') && hash.length > 1 ? hash.slice(1) : null
  if (path === '/') return openHome(call)
  const tp = tokenPage(path, token)
  if (tp !== null) return tp
  const dp = dynamicPage(path)
  if (dp !== null) return dp
  return openThread(call, path)
}

async function openHome(call: Call): Promise<Page> {
  const [me, circles, timeline] = await Promise.all([
    call('seeProfile', {}),
    call('seeCircles', {}),
    call('seeTimeline', { order: 'arrived', limit: 50 }),
  ])
  if (!me.ok) return refused(me.error, '/')
  if (!circles.ok) return refused(circles.error, '/')
  if (!timeline.ok) return refused(timeline.error, '/')
  const threadResults = await Promise.all(
    circles.data.items.map((c) => call('seeThreads', { circleId: c.id, waiting: true })),
  )
  const threads = threadResults.flatMap((r) => (r.ok ? r.data.items : []))
  const memories = timeline.data.items
  return { show: 'home', home: { me: me.data, circles: circles.data.items, threads, memories } }
}

async function openThread(call: Call, path: string): Promise<Page> {
  const threadId = THREAD.exec(path)?.[1]
  if (threadId === undefined) return { show: 'nothing_here' }
  const thread = await call('seeThread', { threadId })
  return thread.ok ? { show: 'thread', thread: thread.data } : refused(thread.error, path)
}

function refused(error: Extract<Result<unknown>, { ok: false }>['error'], path: string): Page {
  if (error === 'sign_in_required') return { show: 'sign_in', then: path }
  return { show: error === 'not_found' ? 'nothing_here' : 'try_again' }
}
