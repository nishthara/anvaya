import { beforeAll, expect, it, vi } from 'vitest'
import { paatiAtHome } from './support/paati'
import { playsWithTwoPhones } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

const played = playsWithTwoPhones('long-words lamp')

/** The words of a button that don't fit into it, and how far the page reaches. */
const LAID_OUT = `(() => {
  const outside = [...document.querySelectorAll('.ways button')].filter((button) => {
    const words = document.createRange()
    words.selectNodeContents(button)
    const [room, taken] = [button.getBoundingClientRect(), words.getBoundingClientRect()]
    return taken.left < room.left || taken.right > room.right
  })
  return { outside: outside.map((button) => button.innerText), wide: document.documentElement.scrollWidth }
})()`

beforeAll(async () => {
  const { origin, other } = played()
  await paatiAtHome(played())
  await other.open(`${origin}/`)
  await other.sees('home.ask')
  await other.taps('language.open')
  await other.taps('language.choose', 'தமிழ்')
  await other.sees('language.open', 'தமிழ்')
}, 90_000)

it.each([
  ['/ask', 'ask.write'],
  ['/post', 'post.way-write'],
])(
  'on a narrow phone, the Tamil words at %s stay inside their buttons',
  async (path, step) => {
    const { origin, other, told } = played()
    await other.holds(360, 640)
    for (const letters of [16, 32]) {
      await other.open(origin + path)
      await other.sees(step)
      await other.needsLetters(letters)
      expect(await other.tab.run('document.querySelector(".ways").innerText')).toMatch(/\p{Script=Tamil}/u)
      expect(await other.tab.run(LAID_OUT)).toEqual({ outside: [], wide: 360 })
    }
    await told('Kamala', `finds her buttons at ${path.slice(1)}`)
  },
  60_000,
)
