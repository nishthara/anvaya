import type { CircleId, Member, Named, Output, PersonId, TurnId } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import { createOlder } from './older'
import type { More, Some } from './older'
import { createPage } from './page'
import type { KeptPage, PageState } from './page'
import { safetyTroubleWith } from './report'
import type { SafetyTrouble } from './report'
import type { TakingDownPage } from './taking-down'

export interface HiddenStory {
  turnId: TurnId
  teller: Named
  toldAt: string
  /** Shown again just now. It stays in the list until that is opened anew, so that nothing moves under a finger. */
  isBack: boolean
}
export interface HiddenStoriesPage {
  /** The last one told first. It says whose it is and of when, and never what is in it. */
  stories: HiddenStory[]
  more: More
  doing: 'nothing' | 'working'
  trouble: { of: TurnId; why: SafetyTrouble } | null
}
export interface HiddenStoriesFlow extends KeptPage<HiddenStoriesPage> {
  /** Says whether it worked. */
  showAgain: (turnId: TurnId) => Promise<boolean>
  /** Those told before. Also to try again. */
  more: () => Promise<void>
}

type Listed = Output<'seeHiddenStories'>['items'][number] & { id: TurnId }

/** Stories that are hidden in a circle. Only for whoever runs it. */
export function createHiddenStories(call: Call, circleId: CircleId): HiddenStoriesFlow {
  const did = hold<Pick<HiddenStoriesPage, 'doing' | 'trouble'>>({ doing: 'nothing', trouble: null })
  const back = hold<Listed[]>([])
  async function ask(before?: string): Promise<Result<Some<Listed>>> {
    const seen = await call('seeHiddenStories', { circleId, before })
    if (!seen.ok) return seen
    const items = seen.data.items.map((one) => ({ ...one, id: one.turnId }))
    return { ok: true, data: { items, next: seen.data.next } }
  }
  // They stay where they were told.
  const older = createOlder(ask, ({ id }) => id)
  const page = createPage(async (mayStay) => {
    const begin = older.begin()
    const seen = await ask()
    if (seen.ok) await begin(seen.data, mayStay)
    return seen
  })
  const state = madeOf([page, older, did, back], (): PageState<HiddenStoriesPage> => {
    const seen = page.now()
    if (seen.show !== 'ready') return seen
    const { items, more } = older.now()
    const isBack = ({ id }: Listed) => back.now().some((one) => one.id === id)
    const stories = [
      ...items.filter((one) => !isBack(one)).map((one) => ({ ...one, isBack: false })),
      ...back.now().map((one) => ({ ...one, isBack: true })),
    ].sort((one, other) => other.toldAt.localeCompare(one.toldAt))
    return { show: 'ready', data: { stories, more, ...did.now() } }
  })
  return {
    ...{ now: state.now, watch: state.watch, close: page.close, kept: page.kept, more: older.more },
    open() {
      back.set([])
      return page.open()
    },
    async showAgain(turnId) {
      if (did.now().doing === 'working') return false
      const story = older.now().items.find(({ id }) => id === turnId)
      did.set({ doing: 'working', trouble: null })
      const shown = await call('showStoryAgain', { circleId, turnId })
      if (shown.ok && story) back.set([...back.now(), story])
      did.set({ doing: 'nothing', trouble: shown.ok ? null : { of: turnId, why: safetyTroubleWith(shown.error) } })
      return shown.ok
    },
  }
}

export interface ShowingMineFlow extends Flow<Pick<HiddenStoriesPage, 'doing' | 'trouble'>> {
  /** Says whether it worked. */
  showAgain: () => Promise<boolean>
}
/** For whoever told it and runs the circle too. There at once, without a list. */
export function createShowingMine(call: Call, turnId: TurnId, circleId: CircleId): ShowingMineFlow {
  const state = hold<Pick<HiddenStoriesPage, 'doing' | 'trouble'>>({ doing: 'nothing', trouble: null })
  return {
    now: state.now,
    watch: state.watch,
    async showAgain() {
      if (state.now().doing === 'working') return false
      state.set({ doing: 'working', trouble: null })
      const shown = await call('showStoryAgain', { circleId, turnId })
      const trouble = shown.ok ? null : { of: turnId, why: safetyTroubleWith(shown.error) }
      state.set({ doing: 'nothing', trouble })
      return shown.ok
    },
  }
}

export interface HidingIn {
  id: CircleId
  name: string
}
export interface HidingStoryFlow extends Flow<TakingDownPage> {
  /** Ask once before. Says whether it worked. */
  take: (circleId: CircleId) => Promise<boolean>
}
/**
 * Hiding a story, for whoever runs its circle. The page says already that they do, so there is nothing to wait for:
 * whatever came in later would push "Add your side" from under a finger.
 */
export function createHidingStory(call: Call, turnId: TurnId, circle: HidingIn): HidingStoryFlow {
  const places = [{ circleId: circle.id, name: circle.name, since: 'runs' as const }]
  const state = hold<TakingDownPage>({ places, doing: 'nothing', trouble: null, takenFrom: null })
  return {
    now: state.now,
    watch: state.watch,
    async take(circleId) {
      if (state.now().doing === 'working') return false
      state.set({ places, doing: 'working', trouble: null, takenFrom: null })
      const hidden = await call('takeOutStory', { circleId, turnId })
      const trouble = hidden.ok ? null : safetyTroubleWith(hidden.error)
      state.set({ places, doing: 'nothing', trouble, takenFrom: hidden.ok ? circleId : null })
      return hidden.ok
    },
  }
}

/** Whom the teller of a hidden story can contact: everybody who runs the circle, whoever hid it, as they call them. */
export const whomToContact = (members: Member[], me: PersonId): { id: PersonId; name: string }[] =>
  members
    .filter(({ id, role }) => role === 'core' && id !== me)
    .map(({ id, name, callName }) => ({ id, name: callName ?? name }))

/** Names with "or" between them, in the way of the language of the sentence they go into. */
export const oneOf = (names: readonly string[]) => (tag: string) =>
  new Intl.ListFormat(tag, { type: 'disjunction' }).format(names)
