import type { ChildId, CircleId, Happened, PersonId } from '@anvaya/shared'
import type { Call } from '../api/client'
import type { PutFile } from '../recording/outbox'
import type { Flow } from './held'
import type { Sound } from './player'
import type { PostingState, Readable } from './posting-state'
import type { Listen } from './recorder'
import type { When } from './sharing'
import type { ToWhom } from './whom'

export interface PostingFlow extends Flow<PostingState> {
  open: () => Promise<void>
  close: () => void
  /** Chooses a circle, or no longer. */
  choose: (circleId: CircleId) => void
  /** Nobody else gets it, or no longer. A circle leaves this out, and this leaves out every circle. */
  keepForMe: () => void
  /** Everybody there, or one person there, whom `chooseReader` says. */
  sendTo: (to: ToWhom['to']) => void
  chooseReader: (personId: PersonId) => void
  /** Whether `reader` is really them. Also afterwards, while their letter waits for it. Nobody is told what they say. */
  isThem: (yes: boolean) => Promise<void>
  write: (words: string) => void
  record: () => Promise<void>
  stop: () => Promise<void>
  playBack: () => void
  quiet: () => void
  recordAgain: () => void
  /** `page` is something handwritten, that AI may type out. */
  add: (files: Iterable<File>, kind: 'picture' | 'page') => void
  remove: (key: string) => void
  /** One of `children`, or nobody. */
  chooseChild: (childId: ChildId | null) => void
  /** At `child_not_allowed`: their own yes to those circles, and then it goes. */
  allowChild: () => Promise<void>
  happenedIn: (happened: Happened | null) => void
  when: (when: When) => void
  /** Has AI write down the recording, or type out the pages. The words come into `words`. */
  read: (what: Readable) => Promise<void>
  allowAi: () => Promise<void>
  send: () => Promise<void>
  agree: () => Promise<void>
  /** At `signed_out`, once they are in again. It goes only when nothing else was chosen since. */
  signedIn: () => Promise<void>
  /** Afterwards, by its id: something that waits, before anybody else sees it. */
  stopSharing: (id: string) => Promise<void>
}

/** Where they came from. Nothing else is chosen for them. */
export interface Start {
  circleId?: string | undefined
  childId?: string | undefined
  personId?: string | undefined
  /** They came from their own time. */
  onlyMe?: boolean
}

export interface PostingNeeds {
  call: Call
  put: PutFile
  listen: Listen
  sound: () => Sound
  /** `childId`: they came from the page of this child. `personId`: they came from this person in that circle. */
  start?: Start
}
