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
  /** The answer got lost, so it may be deleted. Asking again looks first. */
  | 'not_known'
  | PageTrouble

export type DeleteCircleState =
  | Exclude<PageState<never>, { show: 'ready' }>
  | {
      show: 'ask'
      name: string
      /** Never say that a circle is empty, or that something may be hidden: `yes` says nothing about either. */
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
  /** It was sent, and nothing has come back since. */
  let wasLost = false
  const page = createPage(async () => {
    // Whoever is back online would otherwise only read that it isn't there any more.
    const looked = wasLost ? await look() : null
    if (looked !== null && !looked.ok) return looked
    const all = await together(
      ...[call('seeCircle', { circleId }), call('seeClosure', { circleId }), call('seeWaysIn', {})],
    )
    if (!all.ok) return all
    const [{ name }, { needs, keptForDays }, { hasPassword }] = all.data
    return { ok: true, data: { name, needs, keptForDays, provesBy: hasPassword ? 'password' : 'passkey' } as const }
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
    const needs = hasSomething ? 'name_and_proof' : seen.data.needs
    return { show: 'ask', ...seen.data, needs, isWorking, trouble }
  })

  /** Whether it was deleted after all. Then this says so. */
  async function look(): Promise<Result<boolean>> {
    const closed = await call('seeClosedCircles', {})
    if (!closed.ok) return closed
    const found = closed.data.items.find(({ id }) => id === circleId)
    wasLost = false
    if (found) did.set({ ...did.now(), isWorking: false, trouble: null, deleted: found.name })
    return { ok: true, data: found !== undefined }
  }

  async function prove(password: string | undefined): Promise<Answer<Proof>> {
    if (password !== undefined) return { ok: true, data: { password } }
    const started = await call('startProof', { for: 'close_circle' })
    if (!started.ok) return started
    const passkey = await passkeys.use(started.data.options).catch(() => null)
    return passkey ? { ok: true, data: { passkey } } : { ok: false, error: 'no_passkey' }
  }

  async function send(input: RequestInput<'closeCircle'>): Promise<Answer<unknown>> {
    const done = await call('closeCircle', input)
    wasLost = !done.ok && done.error === 'offline'
    return done
  }

  async function closeIt(typed: { name: string; password?: string } | undefined): Promise<Answer<unknown>> {
    if (wasLost) {
      const looked = await look()
      if (!looked.ok || looked.data) return looked
    }
    if (!typed) return send({ circleId })
    const proof = await prove(typed.password)
    return proof.ok ? send({ circleId, name: typed.name.trim(), proof: proof.data }) : proof
  }

  /** Without a connection it may be deleted all the same, once an answer was lost. */
  const troubleOf = (error: Refused | 'no_passkey') => (wasLost && error === 'offline' ? 'not_known' : whyNot(error))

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
      const trouble = troubleOf(done.error)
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

export type BringBackTrouble =
  | 'too_many_circles'
  /** The answer got lost, so it may be back. Asking again tells. */
  | 'not_known'
  | Exclude<PageTrouble, 'offline'>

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
  /** Those that were asked for, and nothing has come back since. */
  const lost = new Set<CircleId>()

  /** Null once it is back. */
  async function asks(circleId: CircleId): Promise<BringBackTrouble | null> {
    const done = await call('bringCircleBack', { circleId })
    if (done.ok) return null
    if (done.error === 'too_many_circles') return done.error
    const why = troubleWith(done.error)
    if (why === 'offline') {
      lost.add(circleId)
      return 'not_known'
    }
    // It isn't among the deleted ones any more, perhaps because the first try did arrive.
    const isBack = why === 'not_found' && lost.has(circleId) && (await call('seeCircle', { circleId })).ok
    return isBack ? null : why
  }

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
      const why = await asks(id)
      if (why === null || why === 'not_found') await page.open()
      did.set({ id, name, is: why ?? 'back' })
      return why === null
    },
  }
}
