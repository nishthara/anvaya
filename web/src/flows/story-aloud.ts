import type { CircleId, Language, Member, PersonId, Reading, ReadingId, Turn, TurnId } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { createReadingPlayer, isTheirs } from './aloud'
import type { AloudItem } from './aloud'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import type { Words } from './listen'
import type { Kept } from './looking'
import { createPage, quietWithout, troubleWith } from './page'
import type { PageState, PageTrouble, Refused } from './page'
import type { PlayerState, Sound } from './player'
import { restsWhenMoved } from './second-tap'
import { together } from './together'

/**
 * `not_this_one`: AI may not read it, such as when its teller said no to AI. Nobody else may learn that this is why.
 * `needs_my_yes`: only for the teller, who hasn't said yes to AI. Show them the way to where they can.
 */
export type StoryAloudTrouble = PageTrouble | 'not_this_one' | 'needs_my_yes'

export type StoryAloudDoing =
  | { is: 'nothing' }
  /** `turnId` is the story it is about, also when a reading of it is deleted. Null when that was gone already. */
  | { is: 'working'; turnId: TurnId | null }
  /** `inStandard`: they wanted their own voice, and it isn't lent here any more. */
  | { is: 'asked'; turnId: TurnId; inStandard: boolean }
  | { is: 'refused'; turnId: TurnId | null; why: StoryAloudTrouble }

export interface StoriesAloudPage {
  /** Of stories only. Always say that AI made it, and whose voice it copies. */
  readings: AloudItem[]
  /** Whether the person looking has lent their own voice to this circle. */
  hasLent: boolean
  doing: StoryAloudDoing
  /** A line may just have moved under a finger. Only turn the buttons off: what else changes would move too. */
  isResting: boolean
  /** `what` is the id of a reading. */
  sound: PlayerState
}

/** A story as it can be read: in the language of whoever told it. */
export interface ReadableStory {
  turnId: TurnId
  language: Language
  /** Whoever is looking told it. Nobody else can have it read in the teller's voice. */
  isMine: boolean
}

/**
 * `coming`: a recording whose words are still being written down, so keep a place for the button. `never`: it has no
 * words. Then offer nothing, unless they saw the button while the words were still coming.
 */
export type SoonReadable = { is: 'ready'; story: ReadableStory } | { is: 'coming' } | { is: 'never' }

interface Told {
  story: Turn | null
  words: Words
}

function wordsAre({ text }: Turn, words: Words): SoonReadable['is'] {
  if (text !== null) return text.trim() === '' ? 'never' : 'ready'
  if (words.is === 'waiting') return 'coming'
  return words.is === 'ready' && words.lines.length > 0 ? 'ready' : 'never'
}

/** Null when there is nothing to say of it: not open yet, or its teller isn't in the circle any more. */
export function soonReadableOf({ story, words }: Told, members: Member[], me: PersonId): SoonReadable | null {
  if (!story || (story.check && story.check.status !== 'fine')) return null
  const teller = members.find(({ id }) => id === story.author.personId)
  if (!teller) return null
  const is = wordsAre(story, words)
  return is === 'ready'
    ? { is, story: { turnId: story.id, language: teller.language, isMine: teller.id === me } }
    : { is }
}

/** Null when it can't be read now: no words, not open yet, or its teller isn't in the circle any more. */
export function readableOf(told: Told, members: Member[], me: PersonId): ReadableStory | null {
  const soon = soonReadableOf(told, members, me)
  return soon?.is === 'ready' ? soon.story : null
}

export interface StoriesAloudFlow extends Flow<PageState<StoriesAloudPage>> {
  open: () => Promise<void>
  close: () => void
  /** Costs money, so only after a tap. Whoever asks for the same gets the one there is. */
  ask: (story: ReadableStory, voice: 'standard' | 'own') => Promise<void>
  play: (readingId: ReadingId) => Promise<void>
  quiet: () => void
  remove: (readingId: ReadingId) => Promise<void>
  kept: Kept
}

interface Needs {
  call: Call
  circleId: CircleId
  sound: () => Sound
}

const whyNot = (error: Refused): StoryAloudTrouble =>
  error === 'invalid_request' ? 'not_this_one' : troubleWith(error)

const READ_SOON_MS = 3000
const MOST_READINGS = 50

/** The stories of one page read aloud by AI, in the standard voice or in their teller's own. */
export function createStoriesAloud({ call, circleId, sound }: Needs): StoriesAloudFlow {
  const player = createReadingPlayer(call, sound)
  const doing = hold<StoryAloudDoing>({ is: 'nothing' })
  /** Asked for on this page. The list may be too short to reach back to one that somebody else had asked for. */
  const asked = new Set<ReadingId>()
  let isClosed = false

  async function notListed(listed: Reading[]): Promise<Reading[]> {
    const missing = [...asked].filter((id) => !listed.some((one) => one.id === id))
    const seen = await Promise.all(missing.map((readingId) => call('seeReading', { readingId })))
    return seen.flatMap((one) => (one.ok ? [one.data] : []))
  }

  const page = createPage(
    async () => {
      const all = await together(
        ...[call('seeProfile', {}), call('seeVoice', {}), call('seeReadings', { circleId, limit: MOST_READINGS })],
      )
      if (!all.ok) return all
      const [me, { voice }, { items }] = all.data
      const readings = [...items, ...(await notListed(items))]
        .filter(({ what }) => what.kind === 'story')
        .map((reading) => ({ reading, mayDelete: isTheirs(reading, me.id) }))
      const hasLent = voice?.circles.some(({ id }) => id === circleId) ?? false
      return { ok: true, data: { me: me.id, readings, hasLent } }
    },
    ({ readings }) => (readings.some(({ reading }) => reading.status === 'waiting') ? READ_SOON_MS : undefined),
  )
  // It was deleted, or its voice was taken back, so it is quiet at once.
  quietWithout(page, player, ({ readings }, what) => readings.some(({ reading }) => reading.id === what))
  const rests = restsWhenMoved(page, ({ readings }) => readings.map(({ reading }) => reading.id))
  const state = madeOf([rests, page, player, doing], (): PageState<StoriesAloudPage> => {
    const now = page.now()
    if (now.show !== 'ready') return now
    const { readings, hasLent } = now.data
    return {
      show: 'ready',
      data: { readings, hasLent, doing: doing.now(), isResting: rests.now(), sound: player.now() },
    }
  })

  function storyOf(readingId: ReadingId): TurnId | null {
    const seen = page.now()
    const one = seen.show === 'ready' ? seen.data.readings.find(({ reading }) => reading.id === readingId) : undefined
    return one?.reading.what.kind === 'story' ? one.reading.what.turnId : null
  }

  /** For the teller alone. For anybody else nothing is looked up, and nothing is said about why. */
  async function whyNotMine(error: Refused): Promise<StoryAloudTrouble> {
    const why = whyNot(error)
    if (why !== 'not_this_one') return why
    const consents = await call('seeConsents', {})
    if (!consents.ok) return why
    const saidYes = consents.data.items.some(({ kind, granted }) => kind === 'ai_processing' && granted)
    return saidYes ? why : 'needs_my_yes'
  }

  /** What is shown afterwards is what the backend has. */
  async function does<T>(
    turnId: TurnId | null,
    what: () => Promise<Result<T>>,
    done: (data: T) => StoryAloudDoing,
    why: (error: Refused) => StoryAloudTrouble | Promise<StoryAloudTrouble> = whyNot,
  ) {
    if (rests.now() || doing.now().is === 'working') return
    doing.set({ is: 'working', turnId })
    const result = await what()
    const next = result.ok ? done(result.data) : ({ is: 'refused', turnId, why: await why(result.error) } as const)
    if (result.ok && !isClosed) await page.open()
    doing.set(next)
  }

  return {
    ...{ now: state.now, watch: state.watch, quiet: player.stop, kept: page.kept },
    open() {
      isClosed = false
      return page.open()
    },
    close() {
      isClosed = true
      page.close()
      player.stop()
    },
    async ask({ turnId, language, isMine }, voice) {
      const seen = page.now()
      if (seen.show !== 'ready' || (voice === 'own' && !isMine)) return
      const voiceOf = voice === 'own' ? seen.data.me : null
      await does(
        turnId,
        () => call('askForReading', { circleId, what: { kind: 'story', turnId }, language, voiceOf }),
        ({ id, voice: made }) => {
          asked.add(id)
          return { is: 'asked', turnId, inStandard: voiceOf !== null && made.kind === 'standard' }
        },
        isMine ? whyNotMine : whyNot,
      )
    },
    play: player.playReading,
    remove: (readingId) =>
      does(
        storyOf(readingId),
        () => call('deleteReading', { readingId }),
        () => {
          asked.delete(readingId)
          return { is: 'nothing' }
        },
      ),
  }
}
