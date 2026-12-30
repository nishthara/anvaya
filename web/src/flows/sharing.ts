import type {
  Check,
  ChildId,
  CircleId,
  Delivery,
  Happened,
  Input,
  Letter,
  LetterDraftId,
  LetterId,
  MediaId,
  TextFrom,
} from '@anvaya/shared'
import type { MemoryId, Post, PostId, SendId, Wait } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { asForChild } from './for-child'
import { newId } from './new-id'
import type { Stopping } from './waiting'

/**
 * Now is a post, but to one person it is a letter. On a day, or by slow post, it always is one. `hour` is from 0 to 23,
 * where whoever sends it is, so say that. In the morning when it is left out.
 */
export type When = { is: 'now' } | { is: 'day'; day: string; hour?: number } | { is: 'slow_post' }

export interface Written {
  text: string | null
  mediaIds: MediaId[]
  happened: Happened | null
  draftId: LetterDraftId | null
  /** AI wrote the words, wherever the draft is by now. */
  textFrom: TextFrom | null
  /** The same whenever this one thing is sent again. */
  sendId: SendId
  forChild: ChildId | null
}

/** Something that was shared, and how it is getting on. */
export type Shared = {
  circleIds: CircleId[]
  /** Null once others can see it. */
  check: Check | null
  /** Where nobody else can see it yet, and when it opens. Empty when it is open. */
  waits: Wait[]
  stopping: Stopping
} & (
  | { kind: 'post'; id: PostId }
  /** `landsOn` is the first day somebody gets it, where they live. */
  | {
      kind: 'letter'
      id: LetterId
      landsOn: string | null
      /** Its reader and how far it is, when it is for one person. Then never name the circle. */
      only: Delivery | null
    }
)

/** What can be shown to one more circle later. */
export type Showable = { kind: 'post'; id: PostId } | { kind: 'memory'; id: MemoryId }

const YEAR_MS = 365 * 24 * 60 * 60 * 1000
const SOONEST_MS = 60_000

export const MORNING = 9
/** That hour of that day on this phone. Null for one that is over, or more than a year away. */
export function hourOf(day: string, hour = MORNING): string | null {
  const at = new Date(`${day}T${String(hour).padStart(2, '0')}:00`)
  const wait = at.getTime() - Date.now()
  return wait > SOONEST_MS && wait < YEAR_MS ? at.toISOString() : null
}

export type SendAs = Input<'sendLetter'>['sendAs']
/** Null for a day that can't be one. */
export function sendAsOf(when: When): SendAs | null {
  if (when.is !== 'day') return when.is === 'now' ? 'now' : 'post'
  const at = hourOf(when.day, when.hour)
  return at === null ? null : { at }
}

const ofPost = ({ id, check, waits = [] }: Post, circleIds: CircleId[]): Shared => ({
  kind: 'post',
  id,
  check: check ?? null,
  circleIds,
  waits,
  stopping: { is: 'no' },
})

function ofLetter({ id, to, check, deliveries, opensAt }: Letter, circleIds: CircleId[]): Shared {
  const [first] = (deliveries ?? []).map(({ landsOn }) => landsOn).sort()
  const waits = opensAt === undefined ? [] : circleIds.map((circleId) => ({ circleId, opensAt }))
  return {
    ...{ kind: 'letter', id, check: check ?? null, circleIds, landsOn: first ?? null },
    ...{ waits, stopping: { is: 'no' }, only: to ? (deliveries?.[0] ?? null) : null },
  }
}

const made = <T>(result: Result<T>, make: (data: T) => Shared): Result<Shared> =>
  result.ok ? { ok: true, data: make(result.data) } : result

type How = Pick<Input<'sendLetter'>, 'circleId' | 'to' | 'sendAs'>

/** The only place from which a post or letter goes to circles. */
export function createSharing(call: Call) {
  return {
    async post({ draftId, textFrom, forChild, ...written }: Written, circleIds: CircleId[]): Promise<Result<Shared>> {
      const more = { ...(draftId && { draftId }), ...(textFrom && { textFrom }), ...asForChild(forChild) }
      const posted = await call('createPost', { ...written, circleIds, ...more })
      return made(posted, (post) => ofPost(post, circleIds))
    },
    async letter(written: Written, how: How): Promise<Result<Shared>> {
      const { text, mediaIds, draftId, textFrom, forChild, sendId } = written
      const more = { ...(draftId && { draftId }), ...(textFrom && { textFrom }), ...asForChild(forChild) }
      const letter = { ...how, text, mediaIds, sendId, ...more }
      return made(await call('sendLetter', letter), (sent) => ofLetter(sent, [how.circleId]))
    },
    /** Who would see it there, and when. It has to be shown before they say yes. */
    look: ({ kind, id }: Showable, circleId: CircleId) =>
      kind === 'post'
        ? call('seePostSharing', { postId: id, circleId })
        : call('seeMemorySharing', { memoryId: id, circleId }),
    /** In one more circle, with the `mark` of what they were just shown. Or null, for one less. */
    show({ kind, id }: Showable, circleId: CircleId, mark: string | null): Promise<Result<unknown>> {
      if (kind === 'post') {
        const where = { postId: id, circleId }
        return mark === null ? call('unsharePost', where) : call('sharePost', { ...where, mark })
      }
      const where = { memoryId: id, circleId }
      return mark === null ? call('unshareMemory', where) : call('shareMemory', { ...where, mark })
    },
    /** Something that waits, before anybody else sees it. */
    async stop(shared: Shared): Promise<Result<unknown>> {
      if (shared.kind === 'letter') return call('takeBackLetter', { letterId: shared.id })
      for (const { circleId } of shared.waits) {
        const done = await call('unsharePost', { postId: shared.id, circleId })
        if (!done.ok) return done
      }
      return { ok: true, data: null }
    },
    async lookAgain(shared: Shared): Promise<Shared> {
      const { circleIds } = shared
      const now =
        shared.kind === 'post'
          ? made(await call('seePost', { postId: shared.id }), (post) => ofPost(post, circleIds))
          : made(await call('seeLetter', { letterId: shared.id }), (letter) => ofLetter(letter, circleIds))
      return now.ok ? now.data : shared
    },
  }
}

export const newSendId = () => newId() as SendId

export const isBeingChecked = ({ check }: Pick<Shared, 'check'>): boolean =>
  check?.status === 'checking' || check?.status === 'waiting'
