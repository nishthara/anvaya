import type { Member, Named } from '@anvaya/shared'
import { pictureIn } from '../../../web/src/flows'
import { whoJoined } from './face'

/** Somebody of a circle, for `Face`. */
export const seenAs = (members: Member[], { personId }: Named) => ({
  who: whoJoined(members, personId),
  picture: pictureIn(members, personId),
})
