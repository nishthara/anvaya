import type {
  Circle,
  Gathering,
  GatheringId,
  Member,
  Named,
  PersonId,
  Profile,
  Thread,
  ThreadCard,
  ThreadId,
} from '@anvaya/shared'
import type { Turn, TurnId, WaitingFor } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { createHeard } from './heard'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import { wordsOf } from './listen'
import type { Words } from './listen'
import type { Kept } from './looking'
import { createPage, quietWithout, troubleWith } from './page'
import type { PageState } from './page'
import { createPlayer, voiceOf } from './player'
import type { PlayerState, Sound } from './player'
import { together } from './together'
import { whomToTell } from './say-to'
import { asSaidIn, createAsOpened, withTheirs } from './their-words'
import { createTitling } from './titling'
import type { Titled, Titling } from './titling'
import { stopTurn } from './waiting'
import type { Stopped, StopTrouble } from './waiting'

/** One question or story in a gathering, with what the person looking may do with it. */
export interface Part {
  thread: Thread
  /** Null for a side, which nobody asked for. */
  question: Turn | null
  story: Turn | null
  replies: Turn[]
  words: Words
  /** Everybody in the circle can hear its story. Never true for whoever asked: nothing tells them when it was taken out. */
  isHeardByAll: boolean
  /** Nobody has told this one yet, and somebody still may. */
  isWaiting: boolean
  /** They were asked and haven't told it. Still welcome when somebody else was asked instead: `useTell(thread.id)`. */
  mayTell: boolean
  /** Only whoever asked can say "Yes, that's them". Before it nobody else hears the story. */
  mayConfirm: boolean
  /** Whoever asked can ask somebody else instead, but only while `isKnown(question)`: `useAsk({ insteadOf: thread.id })`. */
  mayHandOver: boolean
  /** A side can become a story of its own, for whoever told it and whoever asked. */
  mayLeave: boolean
  /** What they told themselves, a story or a reply. They may delete it: `deleteTurn`. */
  mine: TurnId[]
  /** The one person whom they can say something about it: `useSayTo(thread.id)`. Name them, and keep it away from adding a side. */
  maySayTo: Named | null
}

type Doing =
  | { is: 'nothing' | 'working' }
  | { is: 'refused'; why: StopTrouble }
  /** A question that was stopped before it opened. When it was the one of this page, nothing else is left here. */
  | { is: 'stopped'; how: Stopped }
  /** Something of their own. With `isAll`, it was all of this page: show nothing else, and lead them away. */
  | { is: 'deleted'; isAll: boolean }

export interface GatheringPage {
  me: Profile
  members: Member[]
  /** For asking further in it: `useAsk({ gatheringId, circleId })`. */
  gatheringId: GatheringId
  circleId: Thread['circleId']
  /** Null, and `members` empty, when only that couldn't be loaded. */
  circleName: string | null
  /** The question with its story, then the sides and further questions, in the order they were begun. */
  parts: Part[]
  waitingFor: WaitingFor[]
  /** Their own story that somebody waits for. Say it above everything else. */
  waitsForMe: WaitingFor | null
  mayAddSide: boolean
  mayAskFurther: boolean
  startedFrom: ThreadCard | null
  ledTo: ThreadCard[]
  /** `what` is the id of a turn. */
  sound: PlayerState
  doing: Doing
  /** The last title they gave, and how it went. */
  titled: Titled | null
}

export interface GatheringFlow extends Flow<PageState<GatheringPage>>, Pick<Titling, 'entitle'> {
  open: () => Promise<void>
  close: () => void
  play: (turnId: TurnId) => Promise<void>
  quiet: () => void
  confirm: (turnId: TurnId) => Promise<void>
  /** Makes a side a story of its own. What was added to it goes along. */
  leave: (threadId: ThreadId) => Promise<void>
  /** Their own question, while it has an `opensAt`: before anybody else learns of it. */
  stopQuestion: (turnId: TurnId) => Promise<void>
  /** One of `mine`, for everybody. Ask before, with `deleteMine`. */
  deleteTurn: (turnId: TurnId) => Promise<void>
  kept: Kept
}

interface GatheringNeeds {
  call: Call
  /** Any of its threads. */
  threadId: ThreadId
  sound: () => Sound
}

const WORDS_EVERY_MS = 3000
const LOOK_EVERY_MS = 10_000

const isOpen = ({ check }: Turn) => !check || check.status === 'fine'
const isHeard = (story: Turn | null) =>
  story !== null && story.speakerConfirmed && isOpen(story) && !story.isHiddenHere && !story.takenDown

/**
 * Whether anybody but whoever asked it can know of a question. Nobody does before it opens, while it is checked or
 * closed or out of the circle, or once it was kept back because of its child. Then nobody is waited for either.
 */
export const isKnown = (question: Turn) =>
  isOpen(question) && question.opensAt === undefined && !question.isKeptBack && !question.takenDown

function partsOf({ threads: given, waitingFor }: Gathering, me: PersonId, asOpened: (turn: Turn) => Turn): Part[] {
  const threads = given.map(asSaidIn)
  const all = threads.flatMap(({ turns }) => turns)
  const began = threads.some(({ sideOf, askedBy }) => !sideOf && askedBy.personId === me)
  return threads.map((thread) => {
    const { turns, id } = thread
    const story = turns.find(({ kind }) => kind === 'story') ?? null
    const isWaiting = waitingFor.some(({ threadId }) => threadId === id)
    const asked = turns.find(({ kind }) => kind === 'question')
    const question = asked ? asOpened(withTheirs(asked, all)) : null
    return {
      ...{ thread, story, isWaiting, question, maySayTo: whomToTell(thread, me) },
      replies: turns.filter(({ kind }) => kind === 'reply').map(asOpened),
      isHeardByAll: isHeard(story) && thread.askedBy.personId !== me,
      words: story ? wordsOf(story) : { is: 'not_allowed' },
      mine: turns.filter(({ kind, author }) => kind !== 'question' && author.personId === me).map((one) => one.id),
      ...rightsIn(thread, story, isWaiting, { me, began }),
      ...(question && !isKnown(question) && { mayHandOver: false }),
    }
  })
}

type Rights = Pick<Part, 'mayTell' | 'mayConfirm' | 'mayHandOver' | 'mayLeave'>
/** Only for comfort: the backend decides. `began`: whether they asked the first question of all this. */
function rightsIn(
  { askedBy, teller, sideOf }: Thread,
  story: Turn | null,
  isWaiting: boolean,
  { me, began }: { me: PersonId; began: boolean },
): Rights {
  const [isAsker, isTeller, isSide] = [askedBy.personId === me, teller.personId === me, sideOf !== undefined]
  return {
    mayTell: !story && !isSide && isTeller,
    mayConfirm: story !== null && !story.speakerConfirmed && isAsker,
    mayHandOver: isWaiting && isAsker,
    mayLeave: isSide && (began || isTeller),
  }
}

function pageOf(
  gathering: Gathering,
  me: Profile,
  circle: Circle | null,
  asOpened: (turn: Turn) => Turn,
): Omit<GatheringPage, 'sound' | 'doing' | 'titled'> {
  const { id: gatheringId, circleId, waitingFor, startedFrom, ledTo } = gathering
  const parts = partsOf(gathering, me.id, asOpened)
  const [members, circleName] = [circle?.members ?? [], circle?.name ?? null]
  return {
    ...{ me, members, gatheringId, circleId, circleName, parts, waitingFor, startedFrom, ledTo },
    waitsForMe: waitingFor.find(({ teller }) => teller.personId === me.id) ?? null,
    // Only for comfort, as in each part.
    mayAddSide: parts.some(({ story }) => isHeard(story)),
    mayAskFurther: parts.some(({ thread }) => !thread.sideOf && thread.askedBy.personId === me.id),
  }
}

const partWith = (parts: Part[], turnId: string) =>
  parts.find(({ thread }) => thread.turns.some(({ id }) => id === turnId))

const waitingIn = (parts: Part[], turnId: TurnId) =>
  partWith(parts, turnId)?.thread.turns.find(({ id, opensAt }) => id === turnId && opensAt !== undefined)

export function createGathering({ call, threadId, sound }: GatheringNeeds): GatheringFlow {
  const heard = createHeard(call)
  const player = createPlayer(sound)
  const doing = hold<Doing>({ is: 'nothing' })
  const asOpened = createAsOpened()
  let isClosed = false

  const page = createPage(
    async () => {
      const all = await together(call('seeProfile', {}), call('seeGathering', { threadId }))
      if (!all.ok) return all
      const [me, gathering] = all.data
      // Nothing waits for names: without them, everybody has their own.
      const circle = await call('seeCircle', { circleId: gathering.circleId })
      void heard.look(me.id, gathering.threads)
      return { ok: true, data: pageOf(gathering, me, circle.ok ? circle.data : null, asOpened) }
    },
    ({ parts }) => (parts.some(({ words }) => words.is === 'waiting') ? WORDS_EVERY_MS : LOOK_EVERY_MS),
  )

  const titling = createTitling(call, () => lookAgain(false))

  function now(): PageState<GatheringPage> {
    const state = page.now()
    if (state.show !== 'ready') return state
    return { show: 'ready', data: { ...state.data, sound: player.now(), doing: doing.now(), titled: titling.now() } }
  }
  const state = madeOf([page, player, doing, titling], now)
  quietWithout(page, player, ({ parts }, what) => partWith(parts, what) !== undefined)

  /** Once all of this page has gone, nothing asks for it any more, so nothing else would stop its voice. */
  async function lookAgain(isAllGone: boolean): Promise<void> {
    if (isAllGone) player.forget()
    else if (!isClosed) await page.open()
  }

  async function does(what: () => Promise<Result<unknown>>): Promise<void> {
    if (doing.now().is === 'working') return
    doing.set({ is: 'working' })
    const done = await what()
    // At `not_found` it may be gone, and then the page says so.
    if (done.ok || done.error === 'not_found') await lookAgain(false)
    doing.set(done.ok ? { is: 'nothing' } : { is: 'refused', why: troubleWith(done.error) })
  }

  return {
    ...{ now: state.now, watch: state.watch, kept: page.kept, entitle: titling.entitle },
    open() {
      isClosed = false
      return page.open()
    },
    close() {
      isClosed = true
      page.close()
      player.stop()
    },
    async play(turnId) {
      const how = await player.play(turnId, voiceOf(call, turnId))
      const seen = page.now()
      if (how !== 'ended' || seen.show !== 'ready') return
      const part = partWith(seen.data.parts, turnId)
      if (part) await heard.played(seen.data.me.id, part.thread, turnId)
    },
    quiet: player.stop,
    confirm: (turnId) => does(() => call('confirmSpeaker', { turnId })),
    async stopQuestion(turnId) {
      const seen = page.now()
      const question = seen.show === 'ready' ? waitingIn(seen.data.parts, turnId) : undefined
      if (!question || doing.now().is === 'working') return
      doing.set({ is: 'working' })
      const isAll = question.threadId === threadId
      // Looking again would say that it is not found.
      if (isAll) page.close()
      const done = await stopTurn(call, question)
      await lookAgain(isAll && done.is === 'stopped')
      doing.set(done)
    },
    async deleteTurn(turnId) {
      const seen = page.now()
      const part = seen.show === 'ready' ? seen.data.parts.find(({ mine }) => mine.includes(turnId)) : undefined
      if (!part || doing.now().is === 'working') return
      // Nobody asked for a side, so nothing of it stays, and looking again would say that it is not found.
      const isAll = part.thread.id === threadId && !part.question && part.story?.id === turnId
      doing.set({ is: 'working' })
      if (isAll) page.close()
      const done = await call('deleteTurn', { turnId })
      await lookAgain(isAll && done.ok)
      doing.set(done.ok ? { is: 'deleted', isAll } : { is: 'refused', why: troubleWith(done.error) })
    },
    leave: (side) => does(() => call('leaveGathering', { threadId: side })),
  }
}
