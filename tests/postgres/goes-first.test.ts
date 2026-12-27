import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DatabaseFailed } from '../../api/src/integrations/supabase'
import type { Call, Result } from '../../web/src/api/client'
import { newPerson, PASSWORD, removeMember, send, startAlone } from '../support/circles'
import { closeCircle } from '../support/closing'
import { allowChild, becomeParent, keepChildOut } from '../support/parents'
import { must } from '../support/people'
import { postOf, report, shutDown, startAdmin, takeOrder } from '../support/safety'
import { createPost, writes } from '../support/timelines'
import { realDatabase } from './support/database'
import { createOutside } from './support/servers'
import type { Outside, Server } from './support/servers'
import { aFamily } from './support/writes'
import type { Family } from './support/writes'

const database = realDatabase()
const SLOW = 120_000
/** Of one person, as when a page asks for everything it needs. */
const AT_ONCE = 14
/** Nobody waits longer than this for somebody else. */
const SOON_MS = 5000
let outside: Outside
let server: Server

beforeEach(async () => {
  await database().pool.query('truncate person, circle, admin_case, guess cascade')
  outside = createOutside(database())
  server = outside.startServer({ newAccountsDailyMax: 1000, circlesPerPersonMax: 1000 })
})
afterEach(async () => {
  await outside.settle()
})

interface Home extends Family {
  /** Ravi's own. The child may be there too. */
  own: { id: string }
  /** In the circle that they all share, and for no child. */
  ravisPostId: string
  admin: Call
}

async function home(): Promise<Home> {
  const [arjun, ravi, meera, diya] = [
    await newPerson(server, 'Arjun'),
    await newPerson(server, 'Ravi'),
    await newPerson(server, 'Meera'),
    await newPerson(server, 'Diya'),
  ]
  const lakshmi = await newPerson(server, 'Lakshmi')
  const family = await aFamily(database().pool, { arjun, ravi, meera, diya })
  const own = must(await startAlone(ravi.call, 'Own'))
  must(await allowChild(ravi.call, family.childId, own))
  must(await becomeParent(meera.call, family.childId, [family.circle]))
  const admin = outside.startServer({ admins: [lakshmi.id] }).browser()
  must(await admin('signIn', { email: 'lakshmi@example.com', password: PASSWORD }))
  must(await startAdmin(admin))
  const ravisPostId = await writes(ravi.call, 'The rain', [family.circle])
  await outside.settle()
  return { ...family, own, admin, ravisPostId }
}

/** What people do in a family where a lot happens. */
const BUSY: Record<string, (home: Home) => (() => Promise<Result<unknown>>)[]> = {
  'a child': ({ ravi, circle, childId }) => [
    () => keepChildOut(ravi.call, childId, circle),
    () => allowChild(ravi.call, childId, circle),
  ],
  'posts there': ({ ravi, circle }) => [() => createPost(ravi.call, { text: 'Hello', circleIds: [circle.id] })],
  'posts for a child elsewhere': ({ ravi, own, childId }) => [
    () => createPost(ravi.call, { text: 'Hello', circleIds: [own.id], forChildId: childId }),
  ],
  names: ({ ravi, meera, circle }) => [
    () => send(ravi.call, 'changeRelationship', { circleId: circle.id, personId: meera.id, callName: 'Akka' }),
  ],
  'everybody at once': ({ ravi, meera, arjun, circle, childId }) => [
    () => createPost(ravi.call, { text: 'Hello', circleIds: [circle.id] }),
    () => createPost(meera.call, { text: 'Hello', circleIds: [circle.id] }),
    () => createPost(arjun.call, { text: 'Hello', circleIds: [circle.id] }),
    () => keepChildOut(ravi.call, childId, circle),
  ],
}

const GOES_FIRST: Record<string, (home: Home) => Promise<() => Promise<Result<unknown>>>> = {
  'taking somebody out': ({ arjun, ravi, circle }) => now(() => removeMember(arjun.call, circle, ravi.id)),
  'closing a circle': ({ arjun, circle }) =>
    now(() => closeCircle(arjun.call, circle, circle.name, { password: PASSWORD })),
  'closing a circle as an admin': async (all) => {
    const caseId = await aCase(all)
    return () => shutDown(all.admin, caseId, 'circle', 'now')
  },
  'closing an account as an admin': async (all) => {
    const caseId = await aCase(all)
    return () => shutDown(all.admin, caseId, 'account', 'now')
  },
  'hiding a story': ({ arjun, circle, sideStoryId }) =>
    now(() => send(arjun.call, 'takeOutStory', { circleId: circle.id, turnId: sideStoryId })),
  // These two never waited for long. They are here so that it stays like that.
  'a report': ({ meera, ravisPostId }) => now(() => report(meera.call, postOf(ravisPostId))),
  'taking a yes back': ({ meera, circle, childId }) => now(() => keepChildOut(meera.call, childId, circle)),
}
const now = <T>(change: T) => Promise.resolve(change)

const moment = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** An order that names what Ravi wrote. */
const aCase = async ({ admin, ravisPostId }: Home) => must(await takeOrder(admin, postOf(ravisPostId))).id

describe.each(Object.entries(GOES_FIRST))('%s', (_what, goes) => {
  it.each(Object.entries(BUSY))(
    "doesn't wait for others: %s",
    async (_which, theyDo) => {
      const all = await home()
      const change = await goes(all)
      const does = theyDo(all)
      let isOver = false
      const others = does.flatMap((one) =>
        Array.from({ length: Math.ceil(AT_ONCE / does.length) }, async () => {
          // Whoever is out hears a no at once, and doesn't ask on and on.
          while (!isOver) if (!(await one()).ok) await moment(20)
        }),
      )
      await moment(300)
      const began = performance.now()
      const changed = await change()
      const ms = performance.now() - began
      isOver = true
      await Promise.all(others)
      await outside.settle()
      expect(changed).toMatchObject({ ok: true })
      expect(ms).toBeLessThan(SOON_MS)
      // What the others do may end halfway when their account closes, but never because two wait for each other.
      expect(outside.problems.filter((problem) => problem instanceof DatabaseFailed)).toEqual([])
    },
    SLOW,
  )
})
