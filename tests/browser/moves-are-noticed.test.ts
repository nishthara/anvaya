import { beforeAll, expect, it } from 'vitest'
import { startsChrome } from './support/chrome'
import type { Tab } from './support/chrome'
import { mayStillMove, movesIn, watchesMoves } from './support/moves'
import type { Moved } from './support/moves'
import { holdsPhone } from './support/steps'
import type { Person } from './support/steps'

const start = startsChrome()
let tab: Tab
let arjun: Person

beforeAll(async () => {
  tab = await start()
  arjun = await holdsPhone(tab)
  await watchesMoves(tab)
}, 60_000)

/** What stands above the button gets this much higher when \`grows\` is called. */
const opens = async (script = '') => {
  const page = `<!doctype html><meta name="viewport" content="width=device-width"><p id="above">Above</p>
    <button data-step="one">One</button><a data-step="two" href="#two">Two</a><div style="height: 3000px"></div>
    <script>const grows = (by) => { above.style.height = above.offsetHeight + by + 'px' }; ${script}</script>`
  await arjun.open(`data:text/html,${encodeURIComponent(page)}`)
  await arjun.sees('one')
  await rests()
}
const rests = () => new Promise((resolve) => setTimeout(resolve, 900))
const what = async () => (await movesIn(tab)).map(({ what: step, down }) => [step, down])

it('something to tap that moves by itself is noticed, also when they are on another page by now', async () => {
  await opens()
  await tab.run('void setTimeout(() => grows(40), 100)')
  await rests()
  await opens()
  expect(await what()).toEqual([['one', 40]])
  expect(await what()).toEqual([])
})

it('nothing is said about what a tap brings, also when its answer comes later', async () => {
  await opens(`document.querySelector('button').onclick = async () => {
    grows(40); await fetch('data:text/plain,slow'); grows(40) }`)
  // As tests do that slow the answers, long after the page is watched.
  await tab.run(`{ const real = window.fetch
    window.fetch = async (...asked) => { await new Promise((done) => setTimeout(done, 1500)); return real(...asked) } }`)
  await arjun.taps('one')
  await new Promise((resolve) => setTimeout(resolve, 2300))
  expect(await tab.run('above.offsetHeight')).toBeGreaterThan(80)
  expect(await what()).toEqual([])
})

it('nor about scrolling, larger letters, another size of the phone, or a pixel or two', async () => {
  await opens()
  await tab.run('window.scrollTo(0, 60)')
  await rests()
  await arjun.needsLetters(24)
  await arjun.needsLetters(16)
  await arjun.holds(360, 640)
  await arjun.holds(390, 844)
  await rests()
  await tab.run('grows(2)')
  await rests()
  expect(await what()).toEqual([])
})

it('what may still move for now is let through only on its page, and only when nothing else changed with it', async () => {
  await opens()
  await tab.run(`{ const shelf = Object.assign(document.createElement('a'), { textContent: 'For the shelf', href: '#', className: 'big' })
    shelf.dataset.step = 'shelf.choose'; shelf.style.display = 'block'; above.after(shelf) }`)
  await rests()
  const [moved] = await movesIn(tab)
  if (!moved) throw new Error('Nothing was noticed')
  const on = (page: string, more: Partial<Moved> = {}) => mayStillMove({ ...moved, page, ...more })
  expect(on('/threads/:id')).toBe(true)
  expect(on('/circles/:id')).toBe(false)
  expect(on('/threads/:id', { changed: [...moved.changed, '+p.soft "Something else"'] })).toBe(false)
  expect(on('/threads/:id', { changed: ['-a.big[shelf.choose] "For the shelf"'] })).toBe(false)
  expect(on('/threads/:id', { changed: [] })).toBe(false)
  expect(on('/circles/:id', { changed: ['~"Raman Subramaniam"', '~"Write a letter to Raman Subramaniam"'] })).toBe(true)
  expect(on('/circles/:id', { changed: ['~"Raman Subramaniam"'] })).toBe(false)
  const waits = ['+section.card[gathering.waits] "Arjun is waiting for you"', '+p.small "Everybody can hear this"']
  expect(on('/threads/:id', { what: 'gathering.add-side', changed: waits })).toBe(true)
  expect(on('/threads/:id', { what: 'mine.delete', changed: waits })).toBe(false)
  expect(on('/threads/:id', { what: 'gathering.add-side', changed: waits.slice(1) })).toBe(false)
})

it('nobody has touched a page that has just come, so what its own first answers push down is noticed', async () => {
  // In its first frames it asks for something, as a page does whose parts come one after the other.
  await opens(`requestAnimationFrame(() => requestAnimationFrame(async () => {
    await fetch('data:text/plain,soon'); setTimeout(() => grows(40), 100) }))`)
  expect(await what()).toEqual([['one', 40]])
})
