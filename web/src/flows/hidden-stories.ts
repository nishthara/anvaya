import type { CircleId, Member, Named, Output, PersonId, TurnId } from '@anvaya/shared'
import type { Call } from '../api/client'
import { hold, madeOf } from './held'
import { createPage } from './page'
import type { KeptPage, PageState } from './page'
import { safetyTroubleWith } from './report'
import type { SafetyTrouble } from './report'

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
  doing: 'nothing' | 'working'
  trouble: { of: TurnId; why: SafetyTrouble } | null
}
export interface HiddenStoriesFlow extends KeptPage<HiddenStoriesPage> {
  /** Says whether it worked. */
  showAgain: (turnId: TurnId) => Promise<boolean>
}

/** Stories that are hidden in a circle. Only for whoever runs it. */
export function createHiddenStories(call: Call, circleId: CircleId): HiddenStoriesFlow {
  const did = hold<Omit<HiddenStoriesPage, 'stories'>>({ doing: 'nothing', trouble: null })
  const back = hold<Output<'seeHiddenStories'>['items']>([])
  const page = createPage(() => call('seeHiddenStories', { circleId }))
  const state = madeOf([page, did, back], (): PageState<HiddenStoriesPage> => {
    const seen = page.now()
    if (seen.show !== 'ready') return seen
    const isBack = ({ turnId }: { turnId: TurnId }) => back.now().some((one) => one.turnId === turnId)
    const stories = [
      ...seen.data.items.filter((one) => !isBack(one)).map((one) => ({ ...one, isBack: false })),
      ...back.now().map((one) => ({ ...one, isBack: true })),
    ].sort((one, other) => other.toldAt.localeCompare(one.toldAt))
    return { show: 'ready', data: { stories, ...did.now() } }
  })
  return {
    ...{ now: state.now, watch: state.watch, close: page.close, kept: page.kept },
    open() {
      back.set([])
      return page.open()
    },
    async showAgain(turnId) {
      if (did.now().doing === 'working') return false
      const seen = page.now()
      const story = seen.show === 'ready' ? seen.data.items.find((one) => one.turnId === turnId) : undefined
      did.set({ doing: 'working', trouble: null })
      const shown = await call('showStoryAgain', { circleId, turnId })
      if (shown.ok && story) back.set([...back.now(), story])
      did.set({ doing: 'nothing', trouble: shown.ok ? null : { of: turnId, why: safetyTroubleWith(shown.error) } })
      return shown.ok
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
