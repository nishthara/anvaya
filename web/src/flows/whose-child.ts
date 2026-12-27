import type { WhoseChild, WhoseChildId } from '@anvaya/shared'
import type { Call } from '../api/client'
import { hold, madeOf } from './held'
import { createPage, troubleWith } from './page'
import type { KeptPage, PageState, PageTrouble } from './page'
import { noSecondTap, restsWhenMoved } from './second-tap'
import type { Resting } from './second-tap'

interface Did {
  isWorking: boolean
  trouble: PageTrouble | null
  /** They have just answered. Thank them the same way after a yes and a no: nobody but the admins hears of a no. */
  isAnswered: boolean
}
export interface WhoseChildPage extends Did, Resting {
  questions: WhoseChild[]
}

export interface WhoseChildFlow extends KeptPage<WhoseChildPage> {
  /** Say before that it can't be changed afterwards, and that a no is told to nobody they know. */
  answer: (questionId: WhoseChildId, isTheirs: boolean) => Promise<boolean>
}

/** Somebody in their circle says that a child is theirs, and asks them to say so too. */
export function createWhoseChild(call: Call): WhoseChildFlow {
  const said = hold<Did>({ isWorking: false, trouble: null, isAnswered: false })
  // A new one rings. Only while nobody could be reached does it have to ask again by itself.
  const page = createPage(
    () => call('seeWhoseChild', {}),
    () => undefined,
  )
  const rests = restsWhenMoved(page, ({ items }) => items.map(({ id }) => id))
  const isOff = () => said.now().isWorking || rests.now()
  const state = madeOf([rests, page, said], (): PageState<WhoseChildPage> => {
    const seen = page.now()
    return seen.show === 'ready'
      ? { show: 'ready', data: { questions: seen.data.items, ...said.now(), isResting: rests.now() } }
      : seen
  })

  return {
    now: state.now,
    watch: state.watch,
    open: page.open,
    close: page.close,
    kept: page.kept,
    async answer(questionId, isTheirs) {
      if (page.now().show !== 'ready' || isOff()) return false
      said.set({ isWorking: true, trouble: null, isAnswered: false })
      const done = await call('answerWhoseChild', { questionId, isTheirs })
      if (done.ok || done.error === 'not_found') await page.open()
      const now = { trouble: done.ok ? null : troubleWith(done.error), isAnswered: done.ok }
      said.set({ isWorking: true, ...now })
      const seen = page.now()
      // An answer can't be changed afterwards.
      await noSecondTap(seen.show === 'ready' && seen.data.items.length > 0)
      said.set({ isWorking: false, ...now })
      return done.ok
    },
  }
}
