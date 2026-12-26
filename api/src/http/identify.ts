import type { Caller } from '../access/can'
import type { Guessing } from '../access/guessing'
import { addressOf } from '../access/network'
import type { Stories } from '../core/stories'
import type { Identity } from '../identity'
import { AppError } from './app-error'
import { believedHere, linkTokenFrom, sessionTokenFrom } from './session'

const LOOKS = ['GET', 'HEAD']

/** Before anything else happens, so that nothing is read, counted or changed for somebody who didn't begin it. */
function refuseSomebodyElses(request: Request, caller: Caller): void {
  const believed = believedHere(request)
  if (believed === null || LOOKS.includes(request.method) || caller.kind !== 'member') return
  if (believed !== caller.personId) throw new AppError('somebody_else_here')
}

export interface IdentifyNeeds {
  identity: Pick<Identity, 'identify'>
  stories: Pick<Stories, 'openLink'>
  guessing: Pick<Guessing, 'isOneTooMany'>
}

/**
 * Works out who sent a request. A child's view wins over everything. Then a private link wins over a session, so
 * opening one never acts as whoever is signed in.
 */
export function createIdentify({ identity, stories, guessing }: IdentifyNeeds) {
  return async (request: Request): Promise<Caller> => {
    const caller = await identity.identify(sessionTokenFrom(request))
    refuseSomebodyElses(request, caller)
    const linkToken = linkTokenFrom(request)
    if (linkToken === null || caller.kind === 'child') return caller

    const holder = await stories.openLink(linkToken)
    if (holder === 'still_working') throw new AppError(holder)
    if (holder) return caller.kind === 'member' ? { ...holder, signedInAs: caller.personId } : holder
    throw new AppError((await guessing.isOneTooMany(addressOf(request))) ? 'too_many_tries' : 'link_unusable')
  }
}
