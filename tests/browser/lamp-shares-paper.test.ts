import { expect, it, vi } from 'vitest'
import { arjunAndPaati } from './support/family'
import { photographs } from './support/paper'
import { playsWithTwoPhones } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

/** As the live app is set. */
const played = playsWithTwoPhones('lamp shares paper', { settings: { AI_PAGES: 'off' } })

it('while nobody types out pages, no button offers it, and the page goes as a picture', async () => {
  const play = played()
  const { origin, arjun, told } = play
  await arjunAndPaati(play)
  await arjun.open(`${origin}/`)
  await arjun.taps('circle.open')
  await arjun.taps('post.open')
  await arjun.taps('post.way-page')
  await arjun.tab.run(photographs(['Two cups of rice,', 'one cup of dal.']))
  await arjun.sees('post.file')
  await told('Arjun', 'has chosen a page')
  expect(await arjun.isThere('post.read')).toBe(false)
  expect(await arjun.tab.run('document.body.innerText')).not.toContain('AI does it')

  await arjun.taps('post.send')
  await arjun.seesOneOf('post.done', 'post.agree')
  if (await arjun.isThere('post.agree')) await arjun.taps('post.agree')
  await arjun.sees('post.done')

  // What is spoken is still written down for whoever asks.
  await arjun.open(`${origin}/`)
  await arjun.taps('circle.open')
  await arjun.taps('post.open')
  await arjun.taps('post.record')
  await arjun.sees('post.stop')
  await new Promise((resolve) => setTimeout(resolve, 1500))
  await arjun.taps('post.stop')
  await arjun.sees('post.read')
}, 120_000)
