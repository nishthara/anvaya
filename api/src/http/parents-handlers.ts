import type { Children } from '../core/children'
import type { Tags } from '../core/tags'
import { allow, DONE, orRefused, whole } from './results'
import type { Handlers } from './types'

type ParentsEndpoint =
  | 'seeChildCircles'
  | 'allowChild'
  | 'keepChildOut'
  | 'seeNewcomers'
  | 'letNewcomerSee'
  | 'keepFromNewcomer'
  | 'seeParents'
  | 'askParent'
  | 'takeBackAsking'
  | 'seeParentRequests'
  | 'becomeParent'
  | 'stepBack'
  | 'askWhoseChild'
  | 'seeWhoseChild'
  | 'answerWhoseChild'
type TagsEndpoint = 'seeMyTag' | 'setMyTag' | 'removeMyTag' | 'takeOutTag' | 'seeCircleChildren'

/** Who looks after a child, and where that child may be. And who somebody is in one circle. */
export function createParentsHandlers(
  { circles, newcomers, parents, whose }: Pick<Children, 'circles' | 'newcomers' | 'parents' | 'whose'>,
  tags: Tags,
): Pick<Handlers, ParentsEndpoint | TagsEndpoint> {
  return {
    seeChildCircles: async ({ childId }, { caller }) => whole(await circles.of(caller.personId, childId)),
    allowChild: async (input, { caller }) => {
      allow(await circles.allow(caller.personId, input), 'allowed')
      return DONE
    },
    keepChildOut: async (input, { caller }) => {
      allow(await circles.keepOut(caller.personId, input), 'kept_out')
      return DONE
    },
    seeNewcomers: async (_input, { caller }) => whole(await newcomers.of(caller.personId)),
    letNewcomerSee: async (input, { caller }) => {
      allow(await newcomers.letSee(caller.personId, input), 'answered')
      return DONE
    },
    keepFromNewcomer: async (input, { caller }) => {
      allow(await newcomers.keepFrom(caller.personId, input), 'answered')
      return DONE
    },
    seeCircleChildren: async ({ circleId }, { caller }) => whole(await circles.childrenIn(caller.personId, circleId)),

    seeParents: async ({ childId }, { caller }) => whole(await parents.of(caller.personId, childId)),
    askParent: async (input, { caller }) => {
      allow(await parents.ask(caller.personId, input), 'asked')
      return DONE
    },
    takeBackAsking: async (input, { caller }) => {
      allow(await parents.takeBackAsking(caller.personId, input), 'taken_back')
      return DONE
    },
    seeParentRequests: async (_input, { caller }) => whole(await parents.requestsFor(caller.personId)),
    becomeParent: async (input, { caller }) => {
      allow(await parents.become(caller.personId, input), 'agreed')
      return DONE
    },
    stepBack: async (input, { caller }) => {
      allow(await parents.stepBack(caller.personId, input), 'stepped_back')
      return DONE
    },

    askWhoseChild: async (input, { caller }) => {
      allow(await whose.ask(caller.personId, input), 'asked')
      return DONE
    },
    seeWhoseChild: async (_input, { caller }) => whole(await whose.askedOf(caller.personId)),
    answerWhoseChild: async (input, { caller }) => {
      allow(await whose.answer(caller.personId, input), 'answered')
      return DONE
    },

    seeMyTag: ({ circleId }, { caller }) => tags.see(caller.personId, circleId),
    setMyTag: async (input, { caller }) => orRefused(await tags.set(caller.personId, input)),
    removeMyTag: async ({ circleId }, { caller }) => {
      await tags.remove(caller.personId, circleId)
      return DONE
    },
    takeOutTag: async (input, { caller }) => {
      allow(await tags.takeOut(caller.personId, input), 'taken_out')
      return DONE
    },
  }
}
