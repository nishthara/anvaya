import { expect, it } from 'vitest'
import { linkTokenIn } from '../support/browser'
import { asks, says } from '../support/gatherings'
import { joins } from '../support/invitations'
import { arjunStartsACircle, must, PAATI, PAATI_LOGIN } from '../support/people'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('heard-by-all')

it('"Delete my story" stays where it is on Paati’s phone when everybody can hear it from now on', async () => {
  const { origin, local, other: paati } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  const { linkUrl } = must(await call('invite', { circleId: circle.id, who: { kind: 'new', ...PAATI } }))
  const kamala = local.browser()
  const { id } = must(await joins(kamala, linkTokenIn(linkUrl ?? ''), PAATI_LOGIN))
  const { thread } = must(await asks(call, circle, { id }, 'Where did you two meet?'))
  const story = await says(kamala, thread.id, 'At the bus stop, in the rain.')
  await paati.open(`${origin}/`)
  await paati.types('sign-in.email', PAATI_LOGIN.email)
  await paati.types('sign-in.password', PAATI_LOGIN.password)
  await paati.taps('sign-in.go')
  await paati.sees('home.ask')
  await paati.open(`${origin}/threads/${thread.id}`)
  await paati.sees('mine.delete')
  const words = () => paati.tab.run('document.body.innerText')
  expect(await words()).not.toContain('Everybody in the circle can hear')
  const place = () =>
    paati.tab.run(
      `Math.round(document.querySelector('[data-step="mine.delete"]').getBoundingClientRect().top + scrollY)`,
    )
  const before = await place()
  must(await call('confirmSpeaker', { turnId: story.id }))
  await expect.poll(words, { timeout: 20_000 }).toContain('Everybody in the circle can hear')
  expect(await place()).toBe(before)
}, 120_000)
