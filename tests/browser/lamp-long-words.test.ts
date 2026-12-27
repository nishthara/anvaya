import { beforeAll, expect, it, vi } from 'vitest'
import { must } from '../support/people'
import { paatiAtHome } from './support/paati'
import { playsWithTwoPhones } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

// Tamil has the longest words. This offers it also as long as no person has checked them.
vi.stubEnv('UNCHECKED_LANGUAGES', 'yes')
const played = playsWithTwoPhones('long-words lamp')

/** The words of a button that don't fit into it, and whatever reaches beyond the page. */
const LAID_OUT = `(() => {
  const placeOf = (one) => {
    const words = document.createRange()
    words.selectNodeContents(one)
    return words.getBoundingClientRect()
  }
  const outside = [...document.querySelectorAll('.ways button')].filter((button) => {
    const [room, words] = [button.getBoundingClientRect(), placeOf(button)]
    return words.left < room.left || words.right > room.right
  })
  const beyond = [...document.querySelectorAll('main :is(h1, h2, p, b, span, button, label, summary)')].filter(
    (one) =>
      one.checkVisibility() &&
      !one.closest('.unseen') &&
      [...one.childNodes].some((own) => own.nodeType === 3 && placeOf(own).right > 360),
  )
  return { outside: outside.map((one) => one.innerText), beyond: beyond.map((one) => one.innerText) }
})()`

/** The words of a title, of a big button or beneath a face that go on in the next line. */
const BROKEN = `[...document.querySelectorAll('h1, .shout, .big, .people .soft')].flatMap((one) => {
  const all = document.createTreeWalker(one, NodeFilter.SHOW_TEXT)
  const broken = []
  while (all.nextNode())
    for (const word of all.currentNode.data.matchAll(/\\S+/gu)) {
      const place = document.createRange()
      place.setStart(all.currentNode, word.index)
      place.setEnd(all.currentNode, word.index + word[0].length)
      if (new Set([...place.getClientRects()].map(({ top }) => Math.round(top))).size > 1) broken.push(word[0])
    }
  return broken
})`

let circle: string
let letter: string
beforeAll(async () => {
  const { origin, other } = played()
  const { arjun, circle: home, her } = await paatiAtHome(played())
  circle = home.id
  const written = await arjun('sendLetter', {
    ...{ circleId: circle, to: { personId: her.id, name: 'Paati' }, sendId: crypto.randomUUID() },
    ...{ text: 'The mango tree has its first fruit', sendAs: 'now', mediaIds: [] },
  } as never)
  letter = must(written).id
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
      expect(await other.tab.run(LAID_OUT)).toEqual({ outside: [], beyond: [] })
    }
    await told('Kamala', `finds her buttons at ${path.slice(1)}`)
  },
  60_000,
)

it('with usual and with large letters, no page is wider than a narrow phone in Tamil', async () => {
  const { origin, other, told } = played()
  await other.holds(360, 640)
  for (const [path, step] of [
    ['/', 'home.ask'],
    [`/circles/${circle}`, 'circle.person'],
    ['/me', 'picture'],
    [`/letters/${letter}`, 'thing.translate'],
    ['/just-me', 'help.need'],
    ['/new', 'help.need'],
    ['/children', 'help.need'],
    ['/me/reports', 'help.need'],
    ['/me/blocked', 'help.need'],
    ['/me/taken-out', 'help.need'],
    ['/me/deleted-circles', 'help.need'],
    ['/sign-up', 'help.need'],
  ] as const) {
    await other.open(origin + path)
    await other.sees(step)
    for (const letters of [16, 32]) {
      await other.needsLetters(letters)
      await new Promise((resolve) => setTimeout(resolve, 1000))
      expect(await other.tab.run('document.documentElement.scrollWidth'), path).toBe(360)
      expect(await other.tab.run(LAID_OUT), path).toEqual({ outside: [], beyond: [] })
      if (letters === 16) expect(await other.tab.run(BROKEN), path).toEqual([])
      const page = path.split('/').slice(1).join(' ').replace(circle, '').replace(letter, '')
      await told('Kamala', `reads ${page} in letters of ${String(letters)}`)
    }
  }
}, 180_000)
