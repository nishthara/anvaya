import type { Circle, CircleId, Happened, Input, Member, Profile } from '@anvaya/shared'
import { FILE_TYPES } from './files-up'
import type { FileToSend } from './files-up'
import type { ForOne } from './for-child'
import { newId } from './new-id'
import type { PageTrouble } from './page'
import type { PlayerState } from './player'
import type { PostTrouble } from './post-trouble'
import type { ReadingState } from './reading'
import { isListening } from './recorder'
import type { RecorderState } from './recorder'
import type { Shared, When } from './sharing'
import { hasBeen } from './still-to-come'
import { TO_EVERYBODY } from './whom'
import type { ToWhom } from './whom'

/** In one post, letter or memory. */
export const MOST_FILES = 9

/** What AI can write down or type out. */
export type Readable = 'voice' | 'page'

export interface Picked {
  key: string
  kind: 'picture' | 'video' | 'page'
  file: File
}

export type PostingState =
  | { show: 'loading' }
  | { show: PageTrouble }
  | ({
      show: 'writing'
      me: Profile
      /** Empty for somebody who isn't in one yet. They can still keep something for themselves. */
      circles: Circle[]
      /** None means that it can't be sent yet, unless it is `onlyMe`. */
      chosen: CircleId[]
      /** Nobody else gets it. Then there is no circle, no reader and no day: ask for none, and say "keep" for "share". */
      onlyMe: boolean
      words: string
      recorder: RecorderState
      secondsAllowed: number
      files: Picked[]
      /** When it happened, as exactly as anybody knows. Only a post that goes now can say it. */
      happened: Happened | null
      when: When
      reading: ReadingState
      /** False while AI types out no pages here. Then offer it for none: a page still goes as a picture. */
      typesOutPages: boolean
      sending: boolean
      trouble: PostTrouble | null
      /** With `city_needed`. */
      cityNeeded: Member[]
      /** Letters that have gone already. The next `send` goes only to the others. */
      sentTo: CircleId[]
      sound: PlayerState
    } & ForOne &
      ToWhom)
  /** Look at `check` of each: until it is null or fine, nobody else sees it. */
  | ({
      show: 'shared'
      circles: Circle[]
      things: Shared[]
    } & Pick<ToWhom, 'reader' | 'answering' | 'notAnswered'>)

export type Writing = Extract<PostingState, { show: 'writing' }>
/** Where it can be asked whether the reader is really them. */
export type Asking = Extract<PostingState, { show: 'writing' | 'shared' }>
export const askingIn = (now: PostingState): Asking | null =>
  now.show === 'writing' || now.show === 'shared' ? now : null
export const circleOf = (now: Asking) => (now.show === 'writing' ? now.chosen[0] : now.things[0]?.circleIds[0])

/** Only what everybody gets now is a post. All else is a letter. */
export const isPost = ({ when, to }: Pick<Writing, 'when' | 'to'>) => when.is === 'now' && to === 'everybody'

/** Where files go: into one post for all circles, or into a letter for each. */
export const placeOf = (now: Writing, circleId?: CircleId) => (isPost(now) ? 'post' : (circleId ?? ''))

const voiceOf = ({ recorder }: Pick<Writing, 'recorder'>): FileToSend[] =>
  recorder.is === 'recorded'
    ? [{ kind: 'voice', file: recorder.recording.audio, contentType: recorder.recording.contentType }]
    : []
const asSent = ({ kind, file }: Picked): FileToSend => ({ kind, file, contentType: file.type })

/** The voice comes first. */
export const filesOf = (now: Pick<Writing, 'recorder' | 'files'>, withoutPages = false): FileToSend[] => [
  ...voiceOf(now),
  ...now.files.filter(({ kind }) => !withoutPages || kind !== 'page').map(asSent),
]

export const toRead = (now: Writing, what: Readable): FileToSend[] =>
  what === 'voice' ? voiceOf(now) : now.files.filter(({ kind }) => kind === 'page').map(asSent)

/** Null for a kind that we can't show. */
export function pick(file: File, wanted: 'picture' | 'page'): Picked | null {
  const isFilm = wanted === 'picture' && FILE_TYPES.video.some((type) => type === file.type)
  const kind = isFilm ? 'video' : wanted
  return FILE_TYPES[kind].some((type) => type === file.type) ? { key: newId(), kind, file } : null
}

/** What they chose comes after what is there. */
export function withFiles({ files }: Pick<Writing, 'files'>, some: Iterable<File>, wanted: 'picture' | 'page') {
  const picked = [...some].map((file) => pick(file, wanted))
  const usable = picked.filter((one) => one !== null)
  const trouble = usable.length < picked.length ? ('file_refused' as const) : null
  return { files: [...files, ...usable].slice(0, MOST_FILES), trouble }
}

/** AI was asked to read something, whatever came of it. */
export const isWithAi = ({ reading }: Pick<Writing, 'reading'>) => reading.is !== 'none' && reading.is !== 'may_we'

/** Of the chosen circles, those where nobody could open a letter to everybody. A post waits there for whoever comes. */
export const nobodyIn = ({ circles, chosen, me, when }: Writing): CircleId[] =>
  when.is === 'now'
    ? []
    : circles
        .filter(({ id, members }) => chosen.includes(id) && members.every((one) => one.id === me.id))
        .map(({ id }) => id)

/** One person is in one circle. And AI's reading goes into one thing only, so with it a letter can go to one circle. */
const isForOne = (now: Writing) => now.to === 'one' || (now.when.is !== 'now' && isWithAi(now))
export function oneIfNeeded(next: Writing): Writing {
  if (next.onlyMe) return { ...next, ...TO_EVERYBODY, chosen: [], when: { is: 'now' } }
  return isForOne(next) ? { ...next, chosen: next.chosen.slice(0, 1) } : next
}

export function chosenAfter(before: Writing, circleId: CircleId): CircleId[] {
  const { chosen } = before
  if (chosen.includes(circleId)) return chosen.filter((id) => id !== circleId)
  return isForOne(before) ? [circleId] : [...chosen, circleId]
}

/** Whom a letter is for. It never goes to everybody when somebody has yet to be chosen. */
export function readerOf({ to, reader }: Writing): Input<'sendLetter'>['to'] {
  if (to === 'everybody') return 'everyone'
  if (!reader) throw new Error('Nobody is chosen')
  return { personId: reader.personId }
}
function isSomebodyThere(now: Writing): boolean {
  const { onlyMe, chosen, to, reader } = now
  if (onlyMe) return true
  if (to === 'one') return chosen.length > 0 && (reader?.may === 'yes' || reader?.may === 'ask')
  return chosen.length > nobodyIn(now).length
}

/** Is there something to send, and somebody to send it to? */
export function isReadyToPost(now: Writing): boolean {
  const { words, recorder, files, reading, happened } = now
  // Also while the phone asks whether it may, because a recording can begin at any moment then.
  if (!isSomebodyThere(now) || isListening(recorder) || reading.is === 'sending') return false
  if (isPost(now) && !hasBeen(happened)) return false
  return words.trim() !== '' || recorder.is === 'recorded' || files.length > 0
}

/** All that somebody who presses "send" sees of it, for `createAsChosen`. */
export const whatGoes = ({ onlyMe, to, reader, chosen, when, forChild, words, recorder, files, happened }: Writing) => [
  ...[onlyMe, to, reader?.personId, chosen.join(), JSON.stringify(when), forChild, words, JSON.stringify(happened)],
  ...[recorder.is === 'recorded' ? recorder.recording : null, files.map(({ key }) => key).join()],
]
