import { expect, it, vi } from 'vitest'
import { arjunAndPaati } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

// Only grey shows pictures on its cards so far.
vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-grey'
})

const played = playsWithTwoPhones('picture-on-the-card')
const WAITS = { timeout: 10_000 }

/** Real pictures, made by the browser itself, and chosen as from the phone. */
const CHOOSES = `(async () => {
  const chosen = new DataTransfer()
  for (const colour of ['#9a4', '#49a', '#a49']) {
    const canvas = Object.assign(document.createElement('canvas'), { width: 400, height: 300 })
    const paint = canvas.getContext('2d')
    paint.fillStyle = colour
    paint.fillRect(0, 0, 400, 300)
    const picture = await new Promise((done) => canvas.toBlob(done, 'image/jpeg'))
    chosen.items.add(new File([picture], colour.slice(1) + '.jpg', { type: 'image/jpeg' }))
  }
  const field = document.querySelector('[data-step="post.choose-picture"]')
  field.files = chosen.files
  field.dispatchEvent(new Event('change', { bubbles: true }))
})()`
/** How wide the picture is by itself, once it has loaded. Null while there is none. */
const WIDTH = `document.querySelector('[data-step="circle.picture"]')?.naturalWidth ?? null`
const HEIGHT = `document.querySelector('[data-step="circle.card"]').getBoundingClientRect().height`
/** How many different pictures were asked for. In development, React opens each of them twice. */
const ASKED = `new Set(performance.getEntriesByType('resource').map(({ name }) => name).filter((name) => /\\/media\\/[\\w-]+$/.test(name))).size`
const IS_BELOW = `document.querySelector('.card-picture')?.getBoundingClientRect().top > innerHeight`
const SAVES = `Object.defineProperty(navigator, 'connection', { value: { saveData: true } })`

it("Arjun shares photos, and Kamala sees the first on the circle's page without opening anything", async () => {
  const all = played()
  const { origin, arjun, other: kamala, told } = all
  const { circle } = await arjunAndPaati(all)
  const opens = async () => {
    await kamala.open(`${origin}/circles/${circle.id}`)
    await kamala.sees('circle.card')
  }

  await arjun.open(`${origin}/post?circle=${circle.id}`)
  await arjun.taps('post.way-picture')
  await arjun.tab.run(CHOOSES)
  await arjun.sees('post.file')
  await arjun.types('post.words', 'The first mangoes')
  await arjun.taps('post.send')
  if (await arjun.isThere('post.agree')) await arjun.taps('post.agree')
  await arjun.sees('post.done')

  // Nothing is asked for while the card is further down than she can see.
  await kamala.holds(390, 500)
  await kamala.open(`${origin}/circles/${circle.id}`)
  await expect.poll(() => kamala.tab.run(IS_BELOW), WAITS).toBe(true)
  await new Promise((done) => setTimeout(done, 1000))
  expect(await kamala.tab.run(ASKED)).toBe(0)
  await kamala.holds(390, 844)
  await kamala.sees('circle.card')
  await expect.poll(() => kamala.tab.run(WIDTH), WAITS).toBe(400)
  const card = await kamala.says('circle.card')
  expect(card).toContain('+2')
  expect(card).toContain('3 pictures')
  expect(await kamala.tab.run('location.pathname')).toBe(`/circles/${circle.id}`)
  expect(await kamala.tab.run(ASKED)).toBe(1)
  expect(await kamala.tab.run(`document.querySelector('.card-picture').getAttribute('aria-hidden')`)).toBe('true')
  const height = await kamala.tab.run(HEIGHT)
  await told('Kamala', 'sees the first photo on the card')

  // It can't be fetched: the words stay, nothing is said to be wrong, and nothing has moved.
  await kamala.tab.ask('Network.enable')
  await kamala.tab.ask('Network.setBlockedURLs', { urls: ['*/media/*'] })
  await opens()
  await expect.poll(() => kamala.tab.run(ASKED), WAITS).toBeGreaterThan(0)
  expect(await kamala.tab.run(WIDTH)).toBeNull()
  expect(await kamala.says('circle.card')).toContain('3 pictures')
  expect(await kamala.tab.run(HEIGHT)).toBe(height)
  await told('Kamala', 'has the words when it cannot come')
  await kamala.tab.ask('Network.setBlockedURLs', { urls: [] })

  await kamala.tab.ask('Page.enable')
  await kamala.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: SAVES })
  await opens()
  expect(await kamala.says('circle.card')).toContain('3 pictures')
  expect(await kamala.tab.run(`document.querySelector('.card-picture')`)).toBeNull()
  expect(await kamala.tab.run(ASKED)).toBe(0)
  await told('Kamala', 'saves data, and has the words')
}, 120_000)
