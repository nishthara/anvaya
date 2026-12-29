import { expect, it } from 'vitest'
import { writes } from '../support/timelines'
import { paatiAtHome } from './support/paati'
import { playsWithTwoPhones } from './support/two-phones'

/** Whatever may stand beside a card: a day, a month, or when something happened. */
const DAYS = ['en-IN', 'ta-IN'].flatMap((tag) => {
  const says = (options: Intl.DateTimeFormatOptions, month: number, day = 28) =>
    new Intl.DateTimeFormat(tag, options).format(new Date(2026, month, day))
  return [...Array(12).keys()].flatMap((n) => [
    says({ weekday: 'short' }, 0, n + 1),
    says({ day: 'numeric', month: 'short' }, n),
    says({ month: 'short', year: 'numeric' }, n),
    says({ day: 'numeric', month: 'short', year: 'numeric' }, n),
  ])
})
const WORDS = [...new Set(['Today', 'Yesterday', 'இன்று', 'நேற்று', ...DAYS])]

/** Those that reach under their card, or out of the page. */
const UNDER_THE_CARD = `(() => {
  const when = document.querySelector('.entry .when')
  const card = when.parentElement.querySelector('.card')
  const was = when.firstChild.data
  const bad = ${JSON.stringify(WORDS)}.filter((words) => {
    when.firstChild.data = words
    const range = document.createRange()
    range.selectNodeContents(when)
    const [said, beside] = [range.getBoundingClientRect(), card.getBoundingClientRect()]
    return said.right > innerWidth || (said.right > beside.left && said.bottom > beside.top)
  })
  when.firstChild.data = was
  return bad
})()`
/** How much of the page a card may take, in letters of this size. */
const CARD = `document.querySelector('.entry .card').getBoundingClientRect().width / parseFloat(getComputedStyle(document.documentElement).fontSize)`

const played = playsWithTwoPhones('days beside cards')
it('each day stands beside its card and never under it, in English and Tamil, also with large letters', async () => {
  const play = played()
  const { origin, other: phone, told } = play
  const { arjun, circle } = await paatiAtHome(play)
  await writes(arjun, 'Rain in Chennai today', [circle])
  await phone.open(`${origin}/circles/${circle.id}`)
  await phone.sees('circle.card')
  for (const wide of [360, 390, 430, 1280]) {
    await phone.holds(wide, 844)
    for (const letters of [16, 24, 32]) {
      await phone.needsLetters(letters)
      const how = `${String(wide)} wide, letters of ${String(letters)}`
      expect(await phone.tab.run(UNDER_THE_CARD), how).toEqual([])
      expect(await phone.tab.run('document.documentElement.scrollWidth'), how).toBe(wide)
      // The words in the card need their room, too.
      expect(await phone.tab.run(CARD), how).toBeGreaterThan(9)
    }
  }
  await phone.needsLetters(16)
  await told('Kamala', 'sees when each thing came')
}, 60_000)
