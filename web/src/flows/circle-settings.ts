import { NewName } from '@anvaya/shared'
import type { Circle, CircleId, InvitationId, Invited } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import type { Kept } from './looking'
import { createPage, troubleWith } from './page'
import type { PageState, PageTrouble } from './page'
import { noSecondTap, restsWhenMoved } from './second-tap'
import { together } from './together'

type What = 'takeBack' | 'rename' | 'withoutChildren'
export type SettingsDoing =
  { is: 'nothing' } | { is: 'working' | 'done'; what: What } | { is: 'refused'; what: What; why: PageTrouble }

export interface CircleSettings {
  circle: Circle
  /** Who was asked, and hasn't answered. */
  invitations: Invited[]
  doing: SettingsDoing
  /** A line may just have moved under a finger. Only turn the buttons off: what else changes would move too. */
  isResting: boolean
}

export interface CircleSettingsFlow extends Flow<PageState<CircleSettings>> {
  open: () => Promise<void>
  close: () => void
  kept: Kept
  /** Each says whether it worked. */
  takeBack: (invitationId: InvitationId) => Promise<boolean>
  rename: (name: string) => Promise<boolean>
  /** Before `true`, say `care.withoutChildren.text` and `shelf`: it takes away at once what is there for a child. */
  keepChildrenOut: (withoutChildren: boolean) => Promise<boolean>
}

/** The part of "Look after this circle" that only somebody who runs it can open. */
export function createCircleSettings({ call, circleId }: { call: Call; circleId: CircleId }): CircleSettingsFlow {
  const doing = hold<SettingsDoing>({ is: 'nothing' })
  const page = createPage(async () => {
    const all = await together(call('seeCircle', { circleId }), call('seeInvitations', { circleId }))
    if (!all.ok) return all
    const [circle, { items: invitations }] = all.data
    return { ok: true, data: { circle, invitations } }
  })
  const rests = restsWhenMoved(page, ({ invitations }) => invitations.map(({ id }) => id))
  const state = madeOf([rests, page, doing], (): PageState<CircleSettings> => {
    const seen = page.now()
    return seen.show === 'ready'
      ? { show: 'ready', data: { ...seen.data, doing: doing.now(), isResting: rests.now() } }
      : seen
  })

  async function does(what: What, ask: () => Promise<Result<unknown>>): Promise<boolean> {
    if (rests.now() || doing.now().is === 'working') return false
    doing.set({ is: 'working', what })
    const done = await ask()
    // At `not_found` they have answered already, or nobody lets this person change it any more.
    if (done.ok || done.error === 'not_found') await page.open()
    // The next invitation has moved up under the finger, or the button is now the opposite.
    await noSecondTap(what !== 'rename' && page.now().show === 'ready')
    doing.set(done.ok ? { is: 'done', what } : { is: 'refused', what, why: troubleWith(done.error) })
    return done.ok
  }

  return {
    ...{ now: state.now, watch: state.watch, open: page.open, close: page.close, kept: page.kept },
    takeBack: (invitationId) => does('takeBack', () => call('takeBackInvitation', { circleId, invitationId })),
    async rename(typed) {
      const name = NewName.safeParse(typed)
      const seen = page.now()
      if (!name.success || seen.show !== 'ready' || name.data === seen.data.circle.name) return false
      return does('rename', () => call('changeCircle', { circleId, name: name.data }))
    },
    keepChildrenOut: (withoutChildren) =>
      does('withoutChildren', () => call('changeCircle', { circleId, withoutChildren })),
  }
}
