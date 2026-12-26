import { expect, it } from 'vitest'
import { arjunAndPaati } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('whom-to-call')

it('whom to call stands on every page, also for somebody who isn’t signed in', async () => {
  const play = played()
  const { origin, arjun, other: stranger, told } = play
  const { circle } = await arjunAndPaati(play)
  const pages = ['/', '/ask', '/post', '/letters', '/me', '/me/ways-in', '/circles', `/circles/${circle.id}`]
  for (const page of pages) {
    await arjun.open(origin + page)
    await expect.poll(() => arjun.isThere('help.need'), { message: page, timeout: 10_000 }).toBe(true)
  }
  await arjun.taps('help.need')
  await told('Arjun', 'finds whom to call on the page of the circle')

  await stranger.tab.ask('Network.clearBrowserCookies')
  for (const page of ['/sign-up', '/come-back', '/answer', '/no-such-page']) {
    await stranger.open(origin + page)
    await expect.poll(() => stranger.isThere('help.need'), { message: page, timeout: 10_000 }).toBe(true)
  }
}, 180_000)
