import { z } from 'zod'
import { ClosedCircle, Closure } from '../closed-circle'
import { endpoints } from '../endpoint'
import { CircleId } from '../ids'
import { Done, listOf, member, none, Proven, signedIn } from './parts'

/** Closing a circle, and bringing it back. */
export const closing = endpoints({
  /** What closing it asks for: with something in it that they know of, its name and a proof. */
  seeClosure: {
    method: 'GET',
    path: '/circles/:circleId/closure',
    summary: 'See what closing a circle would need',
    tag: 'Circles',
    statuses: [200],
    access: member('close_circle', 'circle'),
    input: z.object({ circleId: CircleId }),
    output: Closure,
  },
  /**
   * It is gone for everybody at once, and deleted for good after some days. Until then whoever ran it can bring it back.
   * When something is in it, it needs the name exactly as it is, so nobody closes the wrong one, and a fresh proof.
   * Without them the answer is then `circle_not_empty`.
   */
  closeCircle: {
    method: 'POST',
    path: '/circles/:circleId/closure',
    summary: 'Close a circle for everyone',
    tag: 'Circles',
    statuses: [204],
    access: member('close_circle', 'circle'),
    input: Proven.partial()
      .extend({ circleId: CircleId, name: z.string().max(80).optional() })
      .refine(({ name, proof }) => (name === undefined) === (proof === undefined)),
    output: Done,
  },
  /** Those they ran until somebody closed them, the last one first. */
  seeClosedCircles: {
    method: 'GET',
    path: '/me/closed-circles',
    summary: 'See which closed circles you can bring back',
    tag: 'Circles',
    statuses: [200],
    access: signedIn,
    input: none,
    output: listOf(ClosedCircle),
  },
  /**
   * For anybody who ran it when it was closed. Whoever was in it then is in it again, and finds what was there. What had
   * to end stays ended: invitations, links, letters on their way, lent voices, and each yes to a child.
   */
  bringCircleBack: {
    method: 'DELETE',
    path: '/circles/:circleId/closure',
    summary: 'Bring a closed circle back',
    tag: 'Circles',
    statuses: [204],
    access: member('bring_circle_back', 'circle'),
    input: z.object({ circleId: CircleId }),
    output: Done,
  },
})
