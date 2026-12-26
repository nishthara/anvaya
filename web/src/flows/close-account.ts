import type { CircleAtHome, PersonId } from '@anvaya/shared'
import type { Call } from '../api/client'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import { createPage, troubleWith } from './page'
import type { PageState, PageTrouble, Refused } from './page'
import type { Passkeys } from './passkeys'
import { prove } from './proof'
import { together } from './together'

export type CloseAccountTrouble =
  /** The password or passkey didn't show that it's them. */
  | 'wrong'
  | 'no_passkey'
  | 'nobody_else_runs'
  | 'too_many_tries'
  /** The answer got lost, so it may be closed. Trying again tells. */
  | 'not_known'
  | PageTrouble

export interface CloseAccountPage {
  /** For `password`, ask for it. For `passkey` there is nothing to type: the phone asks them. */
  provesBy: 'password' | 'passkey'
  /** Circles with others in them that nobody would run any more. While there are any, name them and ask for nothing. */
  nobodyElseRuns: string[]
  isWorking: boolean
  trouble: CloseAccountTrouble | null
}
/** `closed`: nobody is signed in any more. */
export type CloseAccountState = PageState<CloseAccountPage> | { show: 'closed' }

export interface CloseAccountFlow extends Flow<CloseAccountState> {
  open: () => Promise<void>
  close: () => void
  /** For good. Say all of `closeAccount` before. */
  closeAccount: (password?: string) => Promise<void>
}

const TROUBLE: Partial<Record<Refused | 'no_passkey', CloseAccountTrouble>> = {
  wrong_credentials: 'wrong',
  no_passkey: 'no_passkey',
  last_core_member: 'nobody_else_runs',
  too_many_tries: 'too_many_tries',
}
const whyNot = (error: Refused | 'no_passkey'): CloseAccountTrouble =>
  TROUBLE[error] ?? (error === 'no_passkey' ? 'failed' : troubleWith(error))

/** One that they are alone in goes with the account. */
const wouldBeLeft = (me: PersonId, { members }: CircleAtHome): boolean =>
  members.length > 1 && members.every(({ id, role }) => (role === 'core') === (id === me))

export function createCloseAccount(call: Call, passkeys: Passkeys): CloseAccountFlow {
  const page = createPage(async () => {
    const all = await together(call('seeProfile', {}), call('seeCircles', {}), call('seeWaysIn', {}))
    if (!all.ok) return all
    const [{ id }, { items }, { hasPassword }] = all.data
    const nobodyElseRuns = items.filter((circle) => wouldBeLeft(id, circle)).map(({ name }) => name)
    return { ok: true, data: { provesBy: hasPassword ? 'password' : 'passkey', nobodyElseRuns } as const }
  })
  const did = hold({ isWorking: false, trouble: null as CloseAccountTrouble | null, isClosed: false })
  const state = madeOf([page, did], (): CloseAccountState => {
    const { isClosed, ...now } = did.now()
    if (isClosed) return { show: 'closed' }
    const seen = page.now()
    return seen.show === 'ready' ? { show: 'ready', data: { ...seen.data, ...now } } : seen
  })
  /** It was sent, and nothing has come back since. */
  let wasLost = false
  const refused = (trouble: CloseAccountTrouble) => {
    did.set({ isWorking: false, trouble, isClosed: false })
  }

  /** Null once it is closed. */
  async function asks(password: string | null): Promise<CloseAccountTrouble | null> {
    const proof = await prove({ call, passkeys }, 'close_account', password)
    const done = proof.ok ? await call('closeAccount', { proof: proof.data }) : proof
    if (done.ok) return null
    // They were signed in when it was sent, and closing signs everybody out.
    if (wasLost && done.error === 'sign_in_required') return null
    wasLost = done.error === 'offline' && (wasLost || proof.ok)
    return wasLost ? 'not_known' : whyNot(done.error)
  }

  return {
    ...{ now: state.now, watch: state.watch, close: page.close },
    async open() {
      if (!did.now().isClosed) await page.open()
    },
    async closeAccount(password = '') {
      const seen = page.now()
      if (seen.show !== 'ready' || did.now().isWorking) return
      if (seen.data.nobodyElseRuns.length > 0) {
        refused('nobody_else_runs')
        return
      }
      did.set({ isWorking: true, trouble: null, isClosed: false })
      const why = await asks(seen.data.provesBy === 'password' ? password : null)
      if (why === null) {
        page.close()
        did.set({ isWorking: false, trouble: null, isClosed: true })
        return
      }
      refused(why)
      // Somebody else may have stopped running one meanwhile.
      if (why === 'nobody_else_runs') await page.open()
    },
  }
}
