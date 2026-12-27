import type { Circle, CircleId, NewTag, PersonId, RequestInput } from '@anvaya/shared'
import type { Call } from '../api/client'
import { hold } from './held'
import type { Flow } from './held'
import { newcomerTrouble, readEmail, readNewcomer } from './newcomer'
import type { Newcomer, NewcomerTrouble } from './newcomer'
import { troubleWith } from './page'
import type { PageTrouble } from './page'

export interface NotJoined {
  personId: PersonId
  /** What whoever invites calls them, such as "Appa". */
  name: string
}

export type InviteState =
  | { show: 'loading' }
  | { show: PageTrouble }
  | {
      show: 'form'
      circle: Circle
      /** They have a place here already, and no account. */
      notJoined: NotJoined[]
      /** Emails are sent here, so ask for one. Otherwise never show a field for it. */
      byEmail: boolean
      sending: boolean
      trouble: NewcomerTrouble | null
    }
  /**
   * Both are shown only now. Without `linkUrl`, an email carries the invitation to `email`: show the address, so that a
   * typing mistake is seen while it can still be taken back.
   */
  | {
      show: 'invited'
      circle: Circle
      byEmail: boolean
      name: string
      linkUrl: string | null
      email: string | null
    }

export interface InviteFlow extends Flow<InviteState> {
  open: () => Promise<void>
  /**
   * Somebody new to the circle. `tag`: who they are there. Only they see that, and only their own yes makes it theirs.
   * `email`: as typed. When it is empty, there is a link to pass on.
   */
  invite: (who: Newcomer, tag?: NewTag, email?: string) => Promise<void>
  /** Everything they told already stays theirs. */
  inviteToTheirPlace: (who: NotJoined, tag?: NewTag, email?: string) => Promise<void>
  /** Whom they choose instead has nothing to do with what went wrong before. */
  another: () => void
}

export function createInvite({ call, circleId }: { call: Call; circleId: CircleId }): InviteFlow {
  const state = hold<InviteState>({ show: 'loading' })

  function showForm(circle: Circle, byEmail: boolean): void {
    const notJoined = circle.members
      .filter(({ joined }) => !joined)
      .map(({ id: personId, name, callName }) => ({ personId, name: callName ?? name }))
    state.set({ show: 'form', circle, notJoined, byEmail, sending: false, trouble: null })
  }

  async function send(name: string, who: RequestInput<'invite'>['who'] | null, typed?: string): Promise<void> {
    const before = state.now()
    if (before.show !== 'form' || before.sending) return
    const { circle, byEmail } = before
    const email = readEmail(typed)
    if (!who || email === null) {
      state.set({ ...before, trouble: who ? 'email' : 'name' })
      return
    }
    state.set({ ...before, sending: true, trouble: null })
    const invited = await call('invite', { circleId, who, ...(email && { email }) })
    state.set(
      invited.ok
        ? { ...{ show: 'invited', circle, byEmail, name }, linkUrl: invited.data.linkUrl, email: email ?? null }
        : { ...before, sending: false, trouble: newcomerTrouble(invited.error) },
    )
  }

  return {
    now: state.now,
    watch: state.watch,
    async open() {
      const { show } = state.now()
      if (show === 'form' || show === 'invited') return
      state.set({ show: 'loading' })
      // Both before the form, or the field would push away what a finger is on.
      const [circle, limits] = await Promise.all([call('seeCircle', { circleId }), call('seeLimits', {})])
      if (circle.ok) showForm(circle.data, limits.ok && limits.data.newPasswordByEmail === true)
      else state.set({ show: troubleWith(circle.error) })
    },
    invite(typed, tag, email) {
      const newcomer = readNewcomer(typed)
      if (!newcomer) return send('', null)
      return send(newcomer.callName, { kind: 'new', ...newcomer, ...(tag && { tag }) }, email)
    },
    inviteToTheirPlace: ({ personId, name }, tag, email) =>
      send(name, { kind: 'already_here', personId, ...(tag && { tag }) }, email),
    another() {
      const before = state.now()
      if (before.show === 'invited' || (before.show === 'form' && !before.sending))
        showForm(before.circle, before.byEmail)
    },
  }
}
