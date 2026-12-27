import { linkTokenIn } from '../../support/browser'
import { joins } from '../../support/invitations'
import { arjunStartsACircle, must, PAATI, PAATI_LOGIN } from '../../support/people'
import { signsInWith } from './family'
import type { Played } from './two-phones'

/** Arjun and Paati in one circle, and only Paati with a phone. What Arjun does is done at once, and nobody sees it. */
export async function paatiAtHome({ origin, local, other }: Played) {
  const { arjun, circle } = await arjunStartsACircle(local)
  const { linkUrl } = must(await arjun('invite', { circleId: circle.id, who: { kind: 'new', ...PAATI } }))
  const paati = local.browser()
  must(await joins(paati, linkTokenIn(linkUrl ?? ''), PAATI_LOGIN))
  await signsInWith(other, origin, PAATI_LOGIN.email, PAATI_LOGIN.password)
  return { arjun, paati, circle, her: must(await paati('seeProfile', {})) }
}
