import { z } from 'zod'
import { ChildCircle, Newcomer, Parent, ParentRequest, WhoseChild } from '../child'
import { endpoints } from '../endpoint'
import { ChildId, CircleId, NewcomerId, PersonId, WhoseChildId } from '../ids'
import { Done, listOf, member, MOST_CIRCLES, none, signedIn } from './parts'

const OneChild = z.object({ childId: ChildId })
const lookAfter = member('look_after', 'child')

/** Who looks after a child, and in which circles the child is allowed. */
export const parents = endpoints({
  /** A child is in no circle until every parent has said yes to it. */
  seeChildCircles: {
    method: 'GET',
    path: '/children/:childId/circles',
    summary: 'See in which circles a child is allowed, and whose yes is missing',
    tag: 'Children',
    statuses: [200],
    access: lookAfter,
    input: OneChild,
    output: listOf(ChildCircle),
  },

  /**
   * One's own yes, for a circle that one is in, or that the other parent has said yes to. It is for everybody who is there
   * now. Whoever comes later is one of `seeNewcomers`.
   */
  allowChild: {
    method: 'PUT',
    path: '/children/:childId/circles/:circleId',
    summary: 'Say yes to a child being in a circle',
    tag: 'Children',
    statuses: [204],
    access: lookAfter,
    input: OneChild.extend({ circleId: CircleId }),
    output: Done,
  },

  /** For their home, and beside the circles of a child. Nobody but a parent has any. */
  seeNewcomers: {
    method: 'GET',
    path: '/me/newcomers',
    summary: 'See who is new in the circles of your children, and can’t see them yet',
    tag: 'Children',
    statuses: [200],
    access: signedIn,
    input: none,
    output: listOf(Newcomer),
  },

  /** For a parent who is in that circle. It opens once every such parent has said yes. */
  letNewcomerSee: {
    method: 'PUT',
    path: '/children/:childId/newcomers/:newcomerId',
    summary: 'Let somebody new in a circle see a child there',
    tag: 'Children',
    statuses: [204],
    access: lookAfter,
    input: OneChild.extend({ newcomerId: NewcomerId }),
    output: Done,
  },

  /** "Not now". Nobody else hears of it, and a yes is still possible. */
  keepFromNewcomer: {
    method: 'DELETE',
    path: '/children/:childId/newcomers/:newcomerId',
    summary: 'Don’t let somebody new in a circle see a child there for now',
    tag: 'Children',
    statuses: [204],
    access: lookAfter,
    input: OneChild.extend({ newcomerId: NewcomerId }),
    output: Done,
  },

  /** One no is enough. What was made for the child goes from that circle at once, and stays its author's own. */
  keepChildOut: {
    method: 'DELETE',
    path: '/children/:childId/circles/:circleId',
    summary: 'Take a child out of a circle',
    tag: 'Children',
    statuses: [204],
    access: lookAfter,
    input: OneChild.extend({ circleId: CircleId }),
    output: Done,
  },

  /**
   * Whoever is asked reads the nickname, so say that before. Both parents must have said yes to that circle. Somebody with
   * an account who is in it, and was never a parent of the child. At most 5 for each circle: `too_many_tries`.
   * A parent who looks after the child alone goes this way. The server never asks about "alone", so nobody can read it.
   */
  askWhoseChild: {
    method: 'PUT',
    path: '/children/:childId/circles/:circleId/questions/:personId',
    summary: 'Ask somebody in a circle to say that this is really your child',
    tag: 'Children',
    statuses: [204],
    access: lookAfter,
    input: OneChild.extend({ circleId: CircleId, personId: PersonId }),
    output: Done,
  },

  seeWhoseChild: {
    method: 'GET',
    path: '/me/parent-questions',
    summary: 'See of which child you are asked whose it is',
    tag: 'Children',
    statuses: [200],
    access: signedIn,
    input: none,
    output: listOf(WhoseChild),
  },

  /** Once. Nobody hears of a no but the two admins, and the answer to it is the same. */
  answerWhoseChild: {
    method: 'PUT',
    path: '/me/parent-questions/:questionId',
    summary: 'Say whether whoever asks is a parent or guardian of that child',
    tag: 'Children',
    statuses: [204],
    access: signedIn,
    input: z.object({ questionId: WhoseChildId, isTheirs: z.boolean() }),
    output: Done,
  },

  /** Two at most, with whoever was asked. */
  seeParents: {
    method: 'GET',
    path: '/children/:childId/parents',
    summary: 'See who looks after a child',
    tag: 'Children',
    statuses: [200],
    access: lookAfter,
    input: OneChild,
    output: listOf(Parent),
  },

  /** Only somebody with an account, from a circle that both are in. */
  askParent: {
    method: 'PUT',
    path: '/children/:childId/parents/:personId',
    summary: 'Ask somebody to look after a child with you',
    tag: 'Children',
    statuses: [204],
    access: lookAfter,
    input: OneChild.extend({ personId: PersonId }),
    output: Done,
  },

  /** Only until they have said yes. After that nobody can put them out. */
  takeBackAsking: {
    method: 'DELETE',
    path: '/children/:childId/parents/:personId',
    summary: 'Stop asking somebody to look after a child with you',
    tag: 'Children',
    statuses: [204],
    access: lookAfter,
    input: OneChild.extend({ personId: PersonId }),
    output: Done,
  },

  seeParentRequests: {
    method: 'GET',
    path: '/me/parent-requests',
    summary: 'See who asks you to look after a child with them',
    tag: 'Children',
    statuses: [200],
    access: signedIn,
    input: none,
    output: listOf(ParentRequest),
  },

  /** With the circles that they say yes to as well. The child goes from every other, but for one that is closed for now. */
  becomeParent: {
    method: 'PUT',
    path: '/children/:childId/parents/me',
    summary: 'Say yes to looking after a child',
    tag: 'Children',
    statuses: [204],
    access: signedIn,
    input: OneChild.extend({ iAmTheirGuardian: z.literal(true), circleIds: z.array(CircleId).max(MOST_CIRCLES) }),
    output: Done,
  },

  /** A no to being asked, or the end of a yes. Nobody else can say it for them. */
  stepBack: {
    method: 'DELETE',
    path: '/children/:childId/parents/me',
    summary: 'Say no to looking after a child, or stop',
    tag: 'Children',
    statuses: [204],
    access: signedIn,
    input: OneChild,
    output: Done,
  },
})
