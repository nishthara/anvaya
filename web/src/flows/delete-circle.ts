import type { CircleId, ClosedCircle, RequestInput } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import type { Kept } from './looking'
import { createPage, troubleWith } from './page'
import type { PageFlow, PageState, PageTrouble, Refused } from './page'
import type { Passkeys } from './passkeys'
import { together } from './together'

export type DeleteCircleTrouble =
  /** They typed another name. */
  | 'name'
  /** Something came into it meanwhile. Now `needs` is `name_and_proof`. */
  | 'has_something'
  /** The password or passkey didn't show that it's them. */
  | 'wrong'
  /** The phone gave none, or they said no when it asked. */
  | 'no_passkey'
  | 'too_many_tries'
  | PageTrouble

export type DeleteCircleState =
  | Exclude<PageState<never>, { show: 'ready' }>
  | {
      show: 'ask'
      name: string
      /** `yes`: they know of nothing in it, so a plain yes is enough. */
      needs: 'yes' | 'name_and_proof'
      /** For `password`, ask for it. For `passkey` there is nothing to type: the phone asks them. */
      provesBy: 'password' | 'passkey'
      /** Null when a deleted circle never goes by itself. */
      keptForDays: number | null
      isWorking: boolean
      trouble: DeleteCircleTrouble | null
    }
  /** Lead them home, and say that `useDeletedCircles` has it. */
  | { show: 'deleted'; name: string }

export interface DeleteCircleFlow extends Flow<DeleteCircleState> {
  open: () => Promise<void>
  close: () => void
  kept: Kept
  /** Say all of `deleteCircle` before. With `name_and_proof`, give what they typed. True once it is deleted. */
  remove: (typed?: { name: string; password?: string }) => Promise<boolean>
}

type Proof = NonNullable<RequestInput<'closeCircle'>['proof']>
type Answer<T> = Result<T> | { ok: false; error: 'no_passkey' }

const TROUBLE: Partial<Record<Refused | 'no_passkey', DeleteCircleTrouble>> = {
  invalid_request: 'name',
  circle_not_empty: 'has_something',
  wrong_credentials: 'wrong',
  too_many_tries: 'too_many_tries',
  no_passkey: 'no_passkey',
}
const whyNot = (error: Refused | 'no_passkey'): DeleteCircleTrouble =>
  TROUBLE[error] ?? (error === 'no_passkey' ? 'failed' : troubleWith(error))

/** For somebody who runs it. */
export function createDeleteCircle(call: Call, passkeys: Passkeys, circleId: CircleId): DeleteCircleFlow {
  const page = createPage(async () => {
    const all = await together(
      ...[call('seeCircle', { circleId }), call('seeClosure', { circleId }), call('seeWaysIn', {})],
    )
    if (!all.ok) return all
    const [{ name }, { isEmpty, keptForDays }, { hasPassword }] = all.data
    return { ok: true, data: { name, isEmpty, keptForDays, provesBy: hasPassword ? 'password' : 'passkey' } as const }
  })
  const did = hold({
    isWorking: false,
    trouble: null as DeleteCircleTrouble | null,
    hasSomething: false,
    deleted: null as string | null,
  })
  const state = madeOf([page, did], (): DeleteCircleState => {
    const { deleted, hasSomething, isWorking, trouble } = did.now()
    if (deleted !== null) return { show: 'deleted', name: deleted }
    const seen = page.now()
    if (seen.show !== 'ready') return seen
    const { isEmpty, ...about } = seen.data
    const needs = isEmpty && !hasSomething ? 'yes' : 'name_and_proof'
    return { show: 'ask', ...about, needs, isWorking, trouble }
  })

  async function prove(password: string | undefined): Promise<Answer<Proof>> {
    if (password !== undefined) return { ok: true, data: { password } }
    const started = await call('startProof', { for: 'close_circle' })
    if (!started.ok) return started
    const passkey = await passkeys.use(started.data.options).catch(() => null)
    return passkey ? { ok: true, data: { passkey } } : { ok: false, error: 'no_passkey' }
  }

  async function closeIt(typed: { name: string; password?: string } | undefined): Promise<Answer<unknown>> {
    if (!typed) return call('closeCircle', { circleId })
    const proof = await prove(typed.password)
    return proof.ok ? call('closeCircle', { circleId, name: typed.name.trim(), proof: proof.data }) : proof
  }

  return {
    now: state.now,
    watch: state.watch,
    kept: page.kept,
    close: page.close,
    async open() {
      if (did.now().deleted === null) await page.open()
    },
    async remove(typed) {
      const asked = state.now()
      if (asked.show !== 'ask' || asked.isWorking) return false
      const { name, needs } = asked
      // Before the phone asks for a passkey, or a wrong password is counted.
      if (needs === 'name_and_proof' && typed?.name.trim() !== name) {
        did.set({ ...did.now(), trouble: 'name' })
        return false
      }
      did.set({ ...did.now(), isWorking: true, trouble: null })
      const done = await closeIt(needs === 'yes' ? undefined : typed)
      if (done.ok) {
        page.close()
        did.set({ ...did.now(), isWorking: false, deleted: name })
        return true
      }
      const trouble = whyNot(done.error)
      did.set({
        ...did.now(),
        isWorking: false,
        trouble,
        hasSomething: did.now().hasSomething || trouble === 'has_something',
      })
      return false
    },
  }
}

export type BringBackTrouble = 'too_many_circles' | PageTrouble

export interface DeletedCirclesPage {
  /** Only those they ran. The day may be null, when a deleted circle never goes by itself. */
  circles: ClosedCircle[]
  /** What they last did with one of them. Once it is `back`, lead them there. */
  did: { id: CircleId; name: string; is: 'working' | 'back' | BringBackTrouble } | null
}
export type DeletedCirclesState = PageState<DeletedCirclesPage>

export interface DeletedCirclesFlow extends PageFlow<DeletedCirclesPage> {
  kept: Kept
  /** Say `deletedCircles.sure` before. */
  bringBack: (circleId: CircleId) => Promise<boolean>
}

export function createDeletedCircles(call: Call): DeletedCirclesFlow {
  const page = createPage(() => call('seeClosedCircles', {}))
  const did = hold<DeletedCirclesPage['did']>(null)
  const state = madeOf([page, did], (): DeletedCirclesState => {
    const seen = page.now()
    return seen.show === 'ready' ? { show: 'ready', data: { circles: seen.data.items, did: did.now() } } : seen
  })
  return {
    now: state.now,
    watch: state.watch,
    open: page.open,
    close: page.close,
    kept: page.kept,
    async bringBack(id) {
      const seen = page.now()
      const circle = seen.show === 'ready' ? seen.data.items.find((one) => one.id === id) : undefined
      if (!circle || did.now()?.is === 'working') return false
      const { name } = circle
      did.set({ id, name, is: 'working' })
      const done = await call('bringCircleBack', { circleId: id })
      if (done.ok || done.error === 'not_found') await page.open()
      const why = done.ok || done.error === 'too_many_circles' ? 'too_many_circles' : troubleWith(done.error)
      did.set({ id, name, is: done.ok ? 'back' : why })
      return done.ok
    },
  }
}
