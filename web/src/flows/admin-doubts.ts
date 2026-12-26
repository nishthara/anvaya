import type { Doubt } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import type { AdminFlow, AdminState, Cases, OneDoubt } from './admin-state'
import { troubleOf } from './admin-state'

interface DoubtingNeeds {
  call: Call
  state: { now: () => AdminState; set: (state: AdminState) => void }
  visit: () => number
  load: (more?: Partial<Pick<Cases, 'did' | 'trouble'>>) => Promise<void>
}

/** What an admin does when somebody said that a child isn't the child of whoever says so. */
export function createDoubting({
  call,
  state,
  visit,
  load,
}: DoubtingNeeds): Pick<AdminFlow, 'chooseDoubt' | 'askWhose' | 'decide'> {
  /** Null when it was refused, and then the page says why. */
  async function askAbout<T>(ask: (one: Doubt) => Promise<Result<T>>): Promise<T | null> {
    const before = state.now()
    if (before.show !== 'doubt' || before.isWorking) return null
    const mine = visit()
    state.set({ ...before, isWorking: true, trouble: null })
    const answer = await ask(before.one)
    if (mine !== visit()) return null
    if (answer.ok) return answer.data
    // Somebody has said something since, it is gone, or their time is. The list says which.
    if (answer.error === 'look_again' || answer.error === 'not_found') await load({ trouble: 'look_again' })
    else state.set({ ...before, isWorking: false, trouble: troubleOf(answer.error) })
    return null
  }

  return {
    chooseDoubt(doubtId) {
      const now = state.now()
      const one = now.show === 'cases' && !now.isWorking ? now.doubts.find(({ id }) => id === doubtId) : undefined
      const fresh: Omit<OneDoubt, 'one'> = { show: 'doubt', whose: null, isWorking: false, trouble: null }
      if (one) state.set({ ...fresh, one })
    },
    async askWhose(because) {
      const answer = await askAbout(({ id }) => call('askWhoseDoubt', { doubtId: id, because }))
      const now = state.now()
      if (answer && now.show === 'doubt') state.set({ ...now, isWorking: false, whose: answer.people })
    },
    async decide(decision, reason) {
      const done = await askAbout(({ id, version }) =>
        call('decideDoubt', { doubtId: id, decision, version, ...(reason && { reason }) }),
      )
      if (done) await load({ did: decision === 'open' ? 'child_shown' : 'child_hidden' })
    },
  }
}
