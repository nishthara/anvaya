import type { ChildId, Named, Newcomer, NewcomerId } from '@anvaya/shared'
import type { Call } from '../api/client'
import { hold, madeOf } from './held'
import { createPage, troubleWith } from './page'
import type { KeptPage, PageState, PageTrouble, Refused } from './page'

/** `look_again`: they have left, or came back since, or can see the child by now. What is shown now is how it is. */
export type NewHereTrouble = 'look_again' | PageTrouble
interface Did {
  isWorking: boolean
  trouble: NewHereTrouble | null
  /** What they said last, and about whom. After a yes, `waitsFor` are the parents whose yes is still missing. */
  did: { is: 'yes' | 'later'; about: Newcomer; waitsFor: Named[] } | null
}
export interface NewHerePage extends Did {
  /** "Ravi is new in Raman family. Ravi can't see Kuttima here yet." */
  asks: Newcomer[]
  /**
   * Who doesn't see the child yet, and nobody has to be asked just now. `isLater`: they said "not now", and can still say
   * yes. `saidYes`: it waits for `waitsFor`. `isUnconfirmed`: first ask whether it is really them. Without a `person`, they
   * aren't in that circle, and `waitsFor` decide.
   */
  others: Newcomer[]
}
export interface NewHereFlow extends KeptPage<NewHerePage> {
  letSee: (id: NewcomerId) => Promise<boolean>
  /** Nobody hears of it. */
  notNow: (id: NewcomerId) => Promise<boolean>
}

export const isToAsk = ({ person, saidYes, isLater, isUnconfirmed }: Newcomer) =>
  person !== null && !saidYes && !isLater && !isUnconfirmed

const whyNot = (error: Refused): NewHereTrouble => (error === 'not_found' ? 'look_again' : troubleWith(error))

/** Who came into a circle after a parent's yes to it. With a child, only about that one. */
export function createNewHere(call: Call, childId?: ChildId): NewHereFlow {
  const said = hold<Did>({ isWorking: false, trouble: null, did: null })
  const page = createPage(() => call('seeNewcomers', {}))
  const state = madeOf([page, said], (): PageState<NewHerePage> => {
    const seen = page.now()
    if (seen.show !== 'ready') return seen
    const all = seen.data.items.filter(({ child }) => childId === undefined || child.id === childId)
    const others = all.filter((one) => !isToAsk(one))
    return { show: 'ready', data: { asks: all.filter(isToAsk), others, ...said.now() } }
  })

  const find = (id: NewcomerId): Newcomer | undefined => {
    const seen = page.now()
    return seen.show === 'ready' ? seen.data.items.find((one) => one.id === id) : undefined
  }

  const waitsFor = (id: NewcomerId): Named[] => find(id)?.waitsFor ?? []

  async function answer(id: NewcomerId, is: 'yes' | 'later'): Promise<boolean> {
    const one = find(id)
    if (!one?.person || said.now().isWorking) return false
    said.set({ isWorking: true, trouble: null, did: null })
    const which = { childId: one.child.id, newcomerId: id }
    const done = await (is === 'yes' ? call('letNewcomerSee', which) : call('keepFromNewcomer', which))
    if (done.ok || done.error === 'not_found') await page.open()
    const did = done.ok ? { is, about: one, waitsFor: waitsFor(id) } : null
    said.set({ isWorking: false, trouble: done.ok ? null : whyNot(done.error), did })
    return done.ok
  }

  return {
    now: state.now,
    watch: state.watch,
    open: page.open,
    close: page.close,
    kept: page.kept,
    letSee: (id) => answer(id, 'yes'),
    notNow: (id) => answer(id, 'later'),
  }
}
