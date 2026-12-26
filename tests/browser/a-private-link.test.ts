import { expect, it } from 'vitest'
import { arjunAsksAppa } from '../support/people'
import { signsIn } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('private-link')

it('Arjun stops the link he gave Appa, and it opens nothing any more', async () => {
  const { origin, local, arjun, other: appa, told } = played()
  const { thread, linkUrl } = await arjunAsksAppa(local)
  await appa.open(linkUrl)
  await appa.sees('answer.open')

  await signsIn({ origin, arjun })
  await arjun.open(`${origin}/threads/${thread.id}`)
  await arjun.taps('link.stop')
  await told('Arjun', 'is asked whether to stop the link')
  await arjun.taps('link.yes-stop')
  expect(await arjun.says('link.stopped')).toBe('Done. The link no longer works.')

  await appa.open(`${origin}/`)
  await appa.sees('sign-in.go')
  await appa.open(linkUrl)
  await expect.poll(() => appa.tab.run('document.body.innerText'), { timeout: 10_000 }).toMatch(/this link/i)
  expect(await appa.isThere('answer.open')).toBe(false)
  await told('Appa', 'cannot open it')
}, 120_000)
