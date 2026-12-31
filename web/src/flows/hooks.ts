import type { ChildId, CircleId, MediaId, MemoryId, SafetyThing, TakenDownId, ThreadId, TurnId } from '@anvaya/shared'
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Call } from '../api/client'
import { startRecording } from '../recording/microphone'
import { createPhoneDrafts, isOnPhone } from '../recording/phone-drafts'
import { createPutFile } from '../recording/put-file'
import { makeSmallPicture } from '../recording/small-picture'
import { asSample } from '../recording/sample'
import { createAdmin } from './admin'
import { createAloud } from './aloud'
import { createAnswer } from './answer'
import { createAsk } from './ask'
import { askToShareOf } from './ask-to-share'
import type { AskNeeds } from './ask-state'
import { watchFront, type Joining } from '../changes/true-page'
import { backend, call, childsPhone, keptTyping, truePage, whoIsHere } from './backend'
import { createBlocking } from './blocking'
import { createCare } from './care'
import { createCircleSettings } from './circle-settings'
import { createCloseAccount } from './close-account'
import { createChildPosts } from './child-posts'
import { createChildPhones } from './child-phones'
import { createChildView } from './child-view'
import { createChangingMemory } from './changing-memory'
import { createChildCircles } from './child-circles'
import { createChild, createChildren } from './children'
import { createCircle } from './circle'
import { createDeleteCircle, createDeletedCircles } from './delete-circle'
import { createDispute } from './dispute'
import { createFaces } from './faces'
import { createEverythingNew } from './everything-new'
import { createFile } from './file'
import { createGathering } from './gathering'
import { createHandOver } from './hand-over'
import type { Flow } from './held'
import { createHome } from './home'
import { createInvite } from './invite'
import { createJoin } from './join'
import { createLettersOut } from './letters-out'
import { createListen } from './listen'
import { createMyPicture } from './my-picture'
import { createMyVoice } from './my-voice'
import { createNewMemory } from './new-memory'
import { createForgotten, createNewPassword } from './new-password'
import { PAGE_WORDS } from './page-aloud'
import { PAGE_ADDRESSES } from './page-addresses'
import { browserPasskeys } from './passkeys'
import type { Sound } from './player'
import { createMyTag } from './my-tag'
import { createNewHere } from './new-here'
import { createParentRequests } from './parent-requests'
import { createWhoseChild } from './whose-child'
import { createPosting } from './posting'
import { createPuttingIn, type CanBePutIn } from './putting-in'
import type { PostingNeeds } from './posting-flow'
import { createPreview } from './preview'
import { createProfile } from './profile'
import type { ProfileFlow } from './profile'
import { createPrivateLink } from './stop-link'
import { createOurWords, createStoryWords } from './kept-words'
import { createRecovery } from './recovery'
import { createReport, createReports } from './report'
import { createSayTo } from './say-to'
import { createShelf } from './shelf'
import { createShow, type Watching } from './show'
import { createSide } from './side'
import { createSomebodyNew } from './somebody-new'
import { createSignIn } from './sign-in'
import { createSignUp } from './sign-up'
import { createSounds } from './sounds'
import { createStartCircle } from './start-circle'
import { createTell } from './tell'
import { allUnsentOf } from './tell-kept'
import { createHiddenStories, createHidingStory, createShowingMine, type HidingIn } from './hidden-stories'
import { createAskingBack, createTakenDown, createTakingDown, type CanBeTakenDown } from './taking-down'
import { theirsAlone, type Screen } from './theirs'
import { createStoriesAloud } from './story-aloud'
import { createSuggestedIn } from './suggested-in'
import { createThing } from './thing'
import type { ThingFlow, Which } from './thing'
import { createWaysIn } from './ways-in'

/** An answer from Appa shows by itself, without a notification. */
export const NEWS_EVERY_MS = 10_000

export const phone = {
  put: createPutFile(),
  listen: startRecording,
  sound: (): Sound => new Audio(),
}

let isWatched = false
/** Only once somebody opens something, because only then there is a page. */
function keepTrue(kept: Joining | undefined): () => void {
  if (!isWatched) {
    watchFront(truePage)
    watchFront({
      inFront(is) {
        if (is) whoIsHere.look()
      },
    })
  }
  isWatched = true
  return kept ? truePage.join(kept) : () => undefined
}

/**
 * Makes a flow once, opens it with the screen, and closes it with the screen. What it was made with never changes, so
 * give the screen a `key` when it shows another thread, circle or link.
 */
function useMade<S, F extends Screen<S>>(make: () => F & Flow<S>): [S, F] {
  const [flow] = useState(make)
  const state = useSyncExternalStore(flow.watch, flow.now)
  useEffect(() => {
    const leave = keepTrue(flow.kept)
    void flow.open?.()
    return () => {
      leave()
      flow.close?.()
    }
  }, [flow])
  return [state, flow]
}

/** Nearly every flow. When somebody else is here, it begins anew, so what somebody began to say stays theirs alone. */
export const useFlow = <S, F extends Screen<S>>(make: (call: Call) => F & Flow<S>): [S, F] =>
  useMade<S, F>(() => theirsAlone<S, F>({ call, here: whoIsHere, make }))
/** Only for coming in, and for whoever has a private link. These may go on when somebody else is here. */
const useAnybodys = useMade

/**
 * Changes when somebody else is here. With it as the `key` of a page, what they typed into its fields goes too. Not
 * for the pages of `isAnybodys`, or somebody would come in there and see the empty page again.
 */
export const useWhoIsHere = () => useSyncExternalStore(whoIsHere.watch, whoIsHere.now)
const ANYBODYS = new Set(['/sign-up', '/join', '/come-back', '/reset-password', '/answer'])
export const isAnybodys = (pathname: string) => ANYBODYS.has(pathname)

/**
 * `useState` for what somebody types or chooses on a page that others' things are on. Such a page is covered after a
 * minute without a connection, and then this is still there when it comes back. Never for a password, or for a yes.
 */
export function useKept<T>(name: string, start: T): [T, (value: T) => void] {
  const [value, setValue] = useState(() => keptTyping.of(name, start))
  const keep = (next: T) => {
    keptTyping.keep(name, next)
    setValue(next)
  }
  return [value, keep]
}

export const useSignIn = () => useAnybodys(() => createSignIn(call, browserPasskeys))
export const useSignUp = () => useAnybodys(() => createSignUp(call, browserPasskeys))
export const useForgotten = () => useAnybodys(() => createForgotten(call))
/** "I have a recovery code", for whoever is signed out. */
export const useRecovery = () => useAnybodys(() => createRecovery(call, browserPasskeys))
export const useCloseAccount = () => useFlow((call) => createCloseAccount(call, browserPasskeys))
/** With `useSecret()`. Give the screen the secret as its `key`. */
export const useNewPassword = (secret: string | null) => useAnybodys(() => createNewPassword(call, secret))
export const useLettersOut = () => useFlow((call) => createLettersOut(call))
export const useProfile = () => useFlow((call) => createProfile(call, (whose) => isOnPhone(allUnsentOf(whose))))
/** The picture beside their name. With the profile of the same page. */
export const useMyPicture = (profile: ProfileFlow) =>
  useFlow((call) => createMyPicture({ call, put: phone.put, makeSmall: makeSmallPicture, profile }))
export const useWaysIn = () => useFlow((call) => createWaysIn(call, browserPasskeys))
/** "Something is wrong here". Give the screen a `key` with the id. */
export const useReport = (what: SafetyThing) => useFlow((call) => createReport(call, what))
export const useReports = () => useFlow((call) => createReports(call))
export const useBlocking = () => useFlow((call) => createBlocking(call))
export const useDispute = (what: SafetyThing) => useFlow((call) => createDispute(call, what))
/** "Not right for my child". `circleIds`: where the page shows it. Give the screen a `key` with the id. */
export const useTakingDown = (what: CanBeTakenDown, circleIds: readonly CircleId[]) =>
  useFlow((call) => createTakingDown(call, what, circleIds))
export const useTakenDown = () => useFlow((call) => createTakenDown(call))
export const useHidingStory = (id: TurnId, circle: HidingIn) => useFlow((call) => createHidingStory(call, id, circle))
export const useShowingMine = (id: TurnId, circleId: CircleId) =>
  useFlow((call) => createShowingMine(call, id, circleId))
export const useHiddenStories = (circleId: CircleId) => useFlow((call) => createHiddenStories(call, circleId))
/** For its author, one line of `takenDown`. Give the screen a `key` with the id. */
export const useAskingBack = (id: TakenDownId) => useFlow((call) => createAskingBack(call, id))
export const useStartCircle = () => useFlow((call) => createStartCircle(call))
export const useInvite = (circleId: CircleId) => useFlow((call) => createInvite({ call, circleId }))
export const useHome = () => useFlow((call) => createHome(call, NEWS_EVERY_MS))
export const useCircle = (circleId: CircleId) =>
  useFlow((call) => createCircle({ call, circleId, everyMs: NEWS_EVERY_MS }))
export const useDeleteCircle = (circleId: CircleId) =>
  useFlow((call) => createDeleteCircle(call, browserPasskeys, circleId))
/** Who is in a circle, who runs it, and leaving it. */
export const useCare = (circleId: CircleId) => useFlow((call) => createCare({ call, circleId }))
/** Only for somebody who runs it. */
export const useCircleSettings = (circleId: CircleId) => useFlow((call) => createCircleSettings({ call, circleId }))
/** Those they ran, and can still bring back. */
export const useDeletedCircles = () => useFlow((call) => createDeletedCircles(call))
/** The children they look after, and making a profile. Nobody else sees them. */
export const useChildren = () => useFlow((call) => createChildren(call))
export const useChild = (childId: ChildId) => useFlow((call) => createChild(call, childId))
/** Where a child is allowed, and the other parent. */
export const useChildCircles = (childId: ChildId) => useFlow((call) => createChildCircles(call, childId, NEWS_EVERY_MS))
export const useWhoseChild = () => useFlow((call) => createWhoseChild(call))
/** Who is new in a circle where a child of theirs is allowed. For their home, or for one child. */
export const useNewHere = (childId?: ChildId) => useFlow((call) => createNewHere(call, childId))
/** One card for each new person, everywhere or in one circle. */
export const useSomebodyNew = (circleId?: CircleId) =>
  useFlow((call) => createSomebodyNew(call, circleId, NEWS_EVERY_MS))
export const useParentRequests = () => useFlow((call) => createParentRequests(call))
/** Who they are in one circle. */
export const useMyTag = (circleId: CircleId) => useFlow((call) => createMyTag(call, circleId))
/** For right after joining. */
export const useSuggestedIn = () => useFlow((call) => createSuggestedIn(call))
export const useChildPosts = (childId: ChildId) => useFlow((call) => createChildPosts(call, childId))
/** The stories a child finds, as their adult sees them. */
export const useShelf = (childId: ChildId) => useFlow((call) => createShelf(call, childId))
/** Stopping the link of somebody without an account. Give the screen the id as its `key`. */
export const usePrivateLink = (threadId: ThreadId) => useFlow((call) => createPrivateLink(call, threadId))
/** The written words of one story, to tap. Give the screen the id as its `key`. */
export const useStoryWords = (turnId: TurnId, circleId: CircleId) =>
  useFlow((call) => createStoryWords({ call, sound: phone.sound, circleId, turnId }))
/** Every word that a circle keeps. */
export const useOurWords = (circleId: CircleId) =>
  useFlow((call) => createOurWords({ call, sound: phone.sound, circleId }))
/** The puppets of a story. Give the screen the id as its `key`. */
export const useShow = (turnId: TurnId, as: Watching) => useFlow((call) => createShow({ call, turnId, as }))
export const usePreview = (childId: ChildId, turnId: TurnId) =>
  useFlow((call) => createPreview({ call, sound: phone.sound, childId, turnId }))
/** Whether a child holds this phone. Then show only `useChildView`, whatever the address is. */
export const useChildsPhone = () => useSyncExternalStore(childsPhone.watch, childsPhone.now)
export const useChildView = () =>
  useFlow((call) => createChildView({ call, sound: phone.sound, passkeys: browserPasskeys }))
export const useHandOver = (childId: ChildId) => useFlow((call) => createHandOver(call, childId))
/** Which of a parent's own phones are in this child's view, and ending that from here. */
export const useChildPhones = (childId: ChildId) => useFlow((call) => createChildPhones(call, childId, NEWS_EVERY_MS))
export const useEverythingNew = () => useFlow((call) => createEverythingNew({ call, everyMs: NEWS_EVERY_MS }))
export const useNewMemory = () => useFlow((call) => createNewMemory({ call, put: phone.put }))
export const useChangingMemory = (memoryId: MemoryId) =>
  useFlow((call) => createChangingMemory({ call, put: phone.put, memoryId }))
export const usePuttingIn = (what: CanBePutIn) => useFlow((call) => createPuttingIn(call, what))
export const useMyVoice = () => useFlow((call) => createMyVoice({ call, ...phone, asSample }))
export const useAloud = (circleId: CircleId) =>
  useFlow((call) => createAloud({ call, circleId, sound: phone.sound, everyMs: NEWS_EVERY_MS }))
/** The stories of one page read by AI. Keep it quiet while anything else plays there. */
export const useStoriesAloud = (circleId: CircleId) =>
  useFlow((call) => createStoriesAloud({ call, circleId, sound: phone.sound }))
export const useThing = (which: Which) => useFlow((call) => createThing(call, which, NEWS_EVERY_MS))
/** What has to be asked before something of their own goes to a circle, or comes back from it. */
export const useAskToShare = (flow: ThingFlow) => useFlow(() => askToShareOf(flow))
export const usePosting = (start?: PostingNeeds['start']) =>
  useFlow((call) => createPosting({ call, ...phone, ...(start && { start }) }))
/** A picture or a film. Give what shows it a `key` with its id. */
export const useFile = (mediaId: MediaId) => useFlow((call) => createFile(call, mediaId))
const faceOf = createFaces({ call, join: keepTrue, turn: whoIsHere.now })
/** Somebody's picture beside their name, however often it stands on the page. Give what shows it a `key` with its id. */
export const useFace = (mediaId: MediaId) => useFlow(() => faceOf(mediaId))
/** One for each page, so that only one voice plays at a time. */
export const useSounds = () => useFlow((call) => createSounds(call, phone.sound))
export const useAsk = (start?: AskNeeds['start']) =>
  useFlow((call) => createAsk({ call, ...phone, ...(start && { start }) }))
export const useListen = (threadId: ThreadId) => useFlow((call) => createListen({ call, threadId, sound: phone.sound }))
/** Any thread of a gathering. */
export const useGathering = (threadId: ThreadId) =>
  useFlow((call) => createGathering({ call, threadId, sound: phone.sound }))
export const useSide = (threadId: ThreadId) => useFlow((call) => createSide({ call, threadId, ...phone }))
/** Something only for whoever told a story, or for whoever asked for it. */
export const useSayTo = (threadId: ThreadId) => useFlow((call) => createSayTo({ call, threadId, ...phone }))
export const useTell = (threadId: ThreadId) =>
  useFlow((call) => createTell({ call, threadId, drafts: createPhoneDrafts(), typed: createPhoneDrafts(), ...phone }))

export const useAnswer = (secret: string) =>
  useAnybodys(() =>
    createAnswer({
      call: backend({ linkToken: secret }),
      secret,
      drafts: createPhoneDrafts(),
      pages: { words: PAGE_WORDS, addresses: PAGE_ADDRESSES },
      ...phone,
    }),
  )
export const useJoin = (secret: string) =>
  useAnybodys(() => createJoin(backend({ invitationToken: secret }), browserPasskeys))
/** For the two admins. It forgets everything when the browser puts the page away, also when somebody then goes back to it. */
export function useAdmin() {
  const [state, flow] = useFlow((call) => createAdmin(call, browserPasskeys))
  useEffect(() => {
    const comesBack = ({ persisted }: PageTransitionEvent) => {
      if (persisted) void flow.open()
    }
    window.addEventListener('pagehide', flow.close)
    window.addEventListener('pageshow', comesBack)
    return () => {
      window.removeEventListener('pagehide', flow.close)
      window.removeEventListener('pageshow', comesBack)
    }
  }, [flow])
  return [state, flow] as const
}
