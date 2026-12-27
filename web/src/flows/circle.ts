import type { ChildHere, Circle, CircleId, PersonId } from '@anvaya/shared'
import type { Call } from '../api/client'
import { createFinding } from './finding'
import type { Found, Search } from './finding'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import { asList } from './looking'
import type { KeptList } from './looking'
import { createNaming } from './naming'
import type { Named, Naming } from './naming'
import type { TimelineShown } from './older'
import { createPage, troubleWith } from './page'
import type { PageState, PageTrouble } from './page'
import { together } from './together'

/** Whose tag they took off last, or tried to. At `not_found` it was gone already, or they may not any more. */
interface TagOff {
  personId: PersonId
  is: 'working' | 'done' | PageTrouble
}

/** The last to arrive comes first, until they look for a day. */
export interface CirclePage extends TimelineShown, Found {
  circle: Circle
  /** Those whose every parent has said yes. They aren't members: show them with their parents, as in "with Meera". */
  children: ChildHere[]
  tagOff: TagOff | null
  /** What they changed last with `callThem` or `correct`, and how it went. */
  named: Named | null
  /** They run it, so offer `useDeleteCircle`. */
  mayDelete: boolean
}

export interface CircleFlow extends Flow<PageState<CirclePage>>, Pick<Naming, 'callThem' | 'correct'> {
  open: () => Promise<void>
  close: () => void
  more: () => Promise<void>
  /** Shows only those days, or everything in another order. */
  find: (search: Search) => Promise<void>
  /** For a core member: what somebody is called there goes for everybody, at once. Ask before. */
  takeOffTag: (personId: PersonId) => Promise<boolean>
  kept: KeptList
}

interface CircleNeeds {
  call: Call
  circleId: CircleId
  everyMs: number
}

export function createCircle({ call, circleId, everyMs }: CircleNeeds): CircleFlow {
  const finding = createFinding((asked) => call('seeCircleTimeline', { circleId, ...asked }))

  const load = (mayStay: () => boolean) =>
    finding.load(mayStay, async (days) => {
      const coming = call('seeCircleChildren', { circleId })
      const all = await together(...[call('seeProfile', {}), call('seeCircle', { circleId }), days])
      if (!all.ok) return all
      const [me, circle, first] = all.data
      const children = await coming
      return { ok: true, data: { first, rest: { me, circle, children: children.ok ? children.data.items : [] } } }
    })

  const page = createPage(load, everyMs)
  const tagOff = hold<TagOff | null>(null)
  const naming = createNaming(call, circleId, page.open)
  const state = madeOf([page, finding, tagOff, naming], (): PageState<CirclePage> => {
    const now = page.now()
    if (now.show !== 'ready') return now
    const { me, circle } = now.data
    const mayDelete = circle.members.some(({ id, role }) => id === me.id && role === 'core')
    const said = { tagOff: tagOff.now(), named: naming.now() }
    return { show: 'ready', data: { ...now.data, ...finding.now(), ...said, mayDelete } }
  })

  async function takeOffTag(personId: PersonId): Promise<boolean> {
    if (tagOff.now()?.is === 'working') return false
    tagOff.set({ personId, is: 'working' })
    const done = await call('takeOutTag', { circleId, personId })
    const is = done.ok ? 'done' : troubleWith(done.error)
    if (is === 'done' || is === 'not_found') await page.open()
    tagOff.set({ personId, is })
    return done.ok
  }

  return {
    ...{ now: state.now, watch: state.watch, close: page.close, kept: asList(page.kept), more: finding.more },
    open() {
      finding.lookAgain()
      return page.open()
    },
    find(wanted) {
      finding.lookFor(wanted)
      return page.open()
    },
    ...{ takeOffTag, callThem: naming.callThem, correct: naming.correct },
  }
}
