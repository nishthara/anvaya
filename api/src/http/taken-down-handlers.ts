import type { TakenDownDoor } from '../core/taken-down'
import { allow, DONE, orMissing, whole } from './results'
import type { Handlers } from './types'

/** "Not right for my child", taking things out, and what its author can do then. */
export function createTakenDownHandlers(takenDown: TakenDownDoor) {
  return {
    takeDown: async ({ circleId, what }, { caller }) => {
      allow(await takenDown.takeDown({ by: caller.personId, circleId, what }), 'taken')
      return DONE
    },
    takeOutPost: async ({ circleId, postId: id }, { caller }) => {
      allow(await takenDown.takeOut({ by: caller.personId, circleId, what: { kind: 'post', id } }), 'taken')
      return DONE
    },
    takeOutMemory: async ({ circleId, memoryId: id }, { caller }) => {
      allow(await takenDown.takeOut({ by: caller.personId, circleId, what: { kind: 'memory', id } }), 'taken')
      return DONE
    },
    seeTakenDown: async (_input, { caller }) => whole(await takenDown.of(caller.personId)),
    openTakenDown: async ({ takenDownId }, { caller }) =>
      orMissing(await takenDown.openAgain(caller.personId, takenDownId)),
    letItBack: async ({ takenDownId }, { caller }) => {
      allow(await takenDown.letItBack(caller.personId, takenDownId), 'back')
      return DONE
    },
    askForItBack: async ({ takenDownId }, { caller }) => {
      allow(await takenDown.ask(caller.personId, takenDownId), 'asked')
      return DONE
    },
    askAdminsAboutIt: async ({ takenDownId }, { caller }) => {
      allow(await takenDown.askAdmins(caller.personId, takenDownId), 'asked')
      return DONE
    },
  } satisfies Handlers
}
