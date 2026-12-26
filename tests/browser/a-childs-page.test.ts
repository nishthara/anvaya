import { expect, it } from 'vitest'
import { createChild, letsIn, removeChild } from '../support/children'
import { arjunStartsACircle, must } from '../support/people'
import { createPost } from '../support/timelines'
import { fitsLargeLetters } from './support/family'
import { signsIn } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('childs-page')

/** What the page asks for, and with `BROKEN` in the address, nothing about newcomers comes. */
const LISTENS = `(() => {
  const real = window.fetch
  window.asked = []
  window.fetch = async (...what) => {
    const url = what[0] instanceof Request ? what[0].url : String(what[0])
    window.asked.push(new URL(url, location.origin).pathname)
    if (sessionStorage.getItem('broken') && url.includes('newcomers')) throw new TypeError('No connection')
    return real(...what)
  }
})()`

/** In this order from top to bottom, on a phone. */
const ORDER = [
  'child.change',
  'child.hand-over',
  'child.place',
  'child.share',
  'child.ask',
  'child.shelf',
  'child.shared',
]

it('everything about a child is on one page, in one order, and what costs more comes when it is opened', async () => {
  const { origin, local, arjun, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  const child = must(await createChild(call, circle))
  must(await letsIn(call, child.id, circle))
  const about = { text: 'Her first tooth', mediaIds: [], happened: null, circleIds: [], forChildId: child.id }
  must(await createPost(call, about))
  await signsIn({ origin, arjun })
  const words = () => arjun.tab.run('document.body.innerText')
  const asked = async () => JSON.stringify(await arjun.tab.run('window.asked'))

  await arjun.tab.ask('Page.enable')
  await arjun.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: LISTENS })
  await arjun.holds(360, 640)
  await arjun.open(`${origin}/children/${child.id}`)
  await arjun.sees('child.change')
  await told('Arjun', 'opens the page of his child')
  const steps = `[...document.querySelectorAll('[data-step]')].map((one) => one.dataset.step)`
  const found = (await arjun.tab.run(steps)) as string[]
  expect(found.filter((step) => ORDER.includes(step))).toEqual(ORDER)
  expect(found.indexOf('child.remove')).toBeGreaterThan(found.indexOf('child.shared'))
  // Nobody else has an account there, so nothing speaks of another parent.
  expect(await words()).not.toContain('Who looks after them')
  expect(await asked()).not.toMatch(/children\/[^/"]+\/posts/u)

  await arjun.taps('child.shelf')
  await expect.poll(words).toContain('Open a story that was told aloud')
  expect(await arjun.isThere('child.post')).toBe(false)
  await arjun.taps('child.shared')
  expect(await arjun.says('child.post')).toContain('Her first tooth')
  await told('Arjun', 'opens the shelf, and what he shared')
  await fitsLargeLetters(arjun)

  // One part that doesn't come takes nothing else with it.
  await arjun.tab.run(`sessionStorage.setItem('broken', 'yes')`)
  await arjun.open(`${origin}/children/${child.id}`)
  await arjun.sees('child.again')
  expect(await arjun.isThere('child.hand-over')).toBe(true)
  expect(await arjun.isThere('child.place')).toBe(true)
  await told('Arjun', 'reads that a part did not come')
  await arjun.taps('child.shelf')
  await arjun.taps('child.change')
  await arjun.types('child.name', ' the second')
  const kept = `document.querySelector('[data-step="child.name"]')?.value + document.querySelectorAll('details[open]').length`
  expect(await arjun.tab.run(kept)).toBe('Kuttima the second1')
  await arjun.taps('child.again')
  await arjun.sees('child.again')
  expect(await arjun.tab.run(kept)).toBe('Kuttima the second1')
  await arjun.tab.run(`sessionStorage.removeItem('broken')`)
  await arjun.taps('child.again')
  await expect.poll(() => arjun.isThere('child.again')).toBe(false)
  await expect.poll(words).not.toContain('One moment')
  expect(await arjun.tab.run(kept)).toBe('Kuttima the second1')

  // He stepped back on another phone, or it was removed there. Then nothing of the child stays.
  must(await removeChild(call, child.id))
  await arjun.sees('calm.gone')
  expect(await words()).not.toContain('Kuttima')
}, 180_000)
