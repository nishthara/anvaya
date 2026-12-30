import { expect, it, vi } from 'vitest'
import { arjunAndPaati } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

vi.stubEnv('UNCHECKED_LANGUAGES', 'yes')
const played = playsWithTwoPhones('languages on a phone held sideways')

/** Where the open list and the bar meet, the list is on top. */
const ON_TOP = `(() => {
  const [list, bar] = ['.globe > .card', '.bar'].map((one) => document.querySelector(one).getBoundingClientRect())
  if (list.bottom <= bar.top) return 'They do not meet: ' + list.bottom + ' and ' + bar.top
  return document.elementFromPoint(list.left + list.width / 2, bar.top + 4)?.closest('.globe > .card, .bar')?.className
})()`

it('the list of languages lies over the bar, so each of them can be tapped', async () => {
  const play = played()
  const { origin, arjun } = play
  await arjunAndPaati(play)
  await arjun.holds(640, 320)
  await arjun.open(origin)
  await arjun.sees('home.share')
  await arjun.taps('language.open')
  await arjun.sees('language.choose')
  await arjun.tab.run('window.scrollTo(0, 0)')
  expect(await arjun.tab.run(ON_TOP)).toBe('card')
}, 60_000)
