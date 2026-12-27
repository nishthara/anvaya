import { expect, it } from 'vitest'
import { linkTokenIn } from '../support/browser'
import { asks } from '../support/gatherings'
import { joins } from '../support/invitations'
import { arjunStartsACircle, must } from '../support/people'
import { signsIn } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('joins-on-care')

/** Whether the yes took a tap when the page first knew that Appa has joined, and half a second and more later. */
const TAKES_A_TAP = `window.tookATap = new Promise((said) => {
  const takes = () => document.querySelector('[data-step="care.yes-take-out"]').ariaDisabled !== 'true'
  const look = () => {
    if (!document.querySelector('[data-step="care.let-run"]')) return requestAnimationFrame(look)
    const atFirst = takes()
    setTimeout(() => said([atFirst, takes()].join()), 900)
  }
  look()
}); 0`

it('when Appa joins while Arjun is asked whether to take him out, a finger on "No" is never a yes', async () => {
  const { origin, local, arjun } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  const personId = circle.members.find(({ joined }) => !joined)?.id
  if (!personId) throw new Error('Appa has joined already')
  const { linkUrl } = must(await call('invite', { circleId: circle.id, who: { kind: 'already_here', personId } }))
  await signsIn({ origin, arjun })
  await arjun.open(`${origin}/circles/${circle.id}/care`)
  await arjun.taps('care.take-out')
  await arjun.sees('care.yes-take-out')
  expect(await arjun.isThere('care.let-run')).toBe(false)
  await arjun.tab.run(TAKES_A_TAP)
  const appa = { email: 'appa@example.com', password: 'filter-coffee-7' }
  const appaCall = local.browser()
  must(await joins(appaCall, linkTokenIn(linkUrl ?? ''), appa))
  // Joining alone rings nowhere, but a question does, and then the page looks again.
  must(await asks(appaCall, circle, must(await call('seeProfile', {})), 'Did you get home safely?'))
  await arjun.sees('care.let-run')
  expect(await arjun.tab.run('window.tookATap')).toBe('false,true')
}, 120_000)
