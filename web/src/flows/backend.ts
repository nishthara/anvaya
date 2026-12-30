import { createClient } from '../api/client'
import type { Call, ClientOptions } from '../api/client'
import { createTruePage } from '../changes/true-page'
import { forgetOnPhone } from '../recording/phone-drafts'
import { createChildsPhone } from './childs-phone'
import { createKeptTyping } from './kept-typing'
import { createOpenTabs } from './open-tabs'
import { createOverheard } from './overheard'
import { allUnsentOf } from './tell-kept'
import { createUnsent } from './unsent'
import { createWhoIsHere } from './who-is-here'

const BASE_URL = '/api'

export const overheard = createOverheard()
/** For whatever belongs to one person alone. */
export const whoIsHere = createWhoIsHere(overheard)
/** Whether a child holds this phone. */
export const childsPhone = createChildsPhone({
  getItem: (name) => localStorage.getItem(name),
  setItem: (name, value) => {
    localStorage.setItem(name, value)
  },
  removeItem: (name) => {
    localStorage.removeItem(name)
  },
})
const unsent = createUnsent({
  ...{ here: whoIsHere, overheard, tabs: createOpenTabs() },
  forget: (whose) => forgetOnPhone(allUnsentOf(whose)),
})
export const plainBackend: Call = createClient({ baseUrl: BASE_URL })
/** For every flow. The language of the screens hears in it who is here. */
export const backend = (secrets: Pick<ClientOptions, 'linkToken' | 'invitationToken'> = {}): Call =>
  unsent.listenIn(
    whoIsHere.listenIn(childsPhone.listenIn(overheard.listenIn(createClient({ baseUrl: BASE_URL, ...secrets })))),
  )
/** For what needs no secret of a link. */
export const call = backend()
/** One for the whole page, however many flows are open. */
export const truePage = createTruePage({ call, overheard, childsPhone })
overheard.watchSeen(truePage.seen)
/** From the beginning, or it wouldn't know whose it is. */
export const keptTyping = createKeptTyping({ address: () => window.location.pathname, overheard })
