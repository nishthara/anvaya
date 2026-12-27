import { expect, it, vi } from 'vitest'
import { playsWithTwoPhones } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

const played = playsWithTwoPhones('lamp hides admin')
/** All that a page shows, and what the browser says of it. */
const PAGE = `({ title: document.title, html: document.body.innerHTML, class: document.querySelector('main')?.className })`
const IS_GONE = 'document.body.innerText.includes("isn\'t open to you")'

it('A stranger sees at /admin exactly what they see where nothing is', async () => {
  const { origin, other } = played()
  const sees = async (path: string) => {
    await other.open(origin + path)
    await expect.poll(() => other.tab.run(IS_GONE), { timeout: 10_000 }).toBe(true)
    return other.tab.run(PAGE)
  }
  expect(await sees('/admin')).toEqual(await sees('/nowhere'))
}, 60_000)
