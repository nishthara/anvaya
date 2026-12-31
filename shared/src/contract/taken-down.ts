import { z } from 'zod'
import { endpoints } from '../endpoint'
import { CircleId, TakenDownId } from '../ids'
import { CanBeTakenDown, OpenedAgain, TakenDown } from '../taken-down'
import { Done, listOf, member, none, signedIn } from './parts'

const One = z.object({ takenDownId: TakenDownId })
const may = <A extends 'ask_it_back' | 'let_it_back'>(action: A) =>
  ({ who: 'member', action, thing: 'taken_down', param: 'takenDownId' }) as const

/** "Not right for my child": a parent takes something down where their child is allowed. It is no report. */
export const takenDown = endpoints({
  /**
   * Whatever is in the way, the answer is `not_found`, so it says nothing about a child or a parent. At most 5 a day:
   * `too_many_tries`.
   */
  takeDown: {
    method: 'POST',
    path: '/circles/:circleId/removals',
    summary: 'Take a post or a memory down in a circle, because it is not right for your child. Its author keeps it',
    tag: 'Children',
    statuses: [204],
    access: member('see_circle', 'circle'),
    input: z.object({ circleId: CircleId, what: CanBeTakenDown }),
    output: Done,
  },
  seeTakenDown: {
    method: 'GET',
    path: '/me/removals',
    summary: 'See what you took down in a circle',
    tag: 'Children',
    statuses: [200],
    access: signedIn,
    input: none,
    output: listOf(TakenDown),
  },
  /** Only once its author asks for it back, and only as it was. `not_found` says nothing about why. */
  openTakenDown: {
    method: 'GET',
    path: '/me/removals/:takenDownId',
    summary: 'See again what you took down, once its author asks for it back',
    tag: 'Children',
    statuses: [200],
    access: may('let_it_back'),
    input: One,
    output: OpenedAgain,
  },
  /** Shares nothing. Its author can do that again now. */
  letItBack: {
    method: 'DELETE',
    path: '/me/removals/:takenDownId',
    summary: 'Say yes to something you took down',
    tag: 'Children',
    statuses: [204],
    access: may('let_it_back'),
    input: One,
    output: Done,
  },
  /** Asked again, it changes nothing. They never hear whether anybody read it. */
  askForItBack: {
    method: 'PUT',
    path: '/removals/:takenDownId/question',
    summary: 'Ask whether something of yours may come back',
    tag: 'Children',
    statuses: [204],
    access: may('ask_it_back'),
    input: One,
    output: Done,
  },
  /** Once. An admin then sees that one thing. It is `look_again` when it isn't as it was when it was taken down. */
  askAdminsAboutIt: {
    method: 'PUT',
    path: '/removals/:takenDownId/admins',
    summary: 'Ask the admins whether something of yours may come back',
    tag: 'Children',
    statuses: [204],
    access: may('ask_it_back'),
    input: One.extend({ letsAnAdminSeeIt: z.literal(true) }),
    output: Done,
  },
})
