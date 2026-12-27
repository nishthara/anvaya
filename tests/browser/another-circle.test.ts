import { expect, it, vi } from 'vitest'
import { arjunStartsACircle, must, PAATI_LOGIN } from '../support/people'
import { signsInWith } from './support/family'
import { signsIn } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

// Only grey starts another circle so far.
vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-grey'
})

/** Counts how often the circles were read. The circle is started, and the answer gets lost on its way back. */
const LOST = `(() => {
  const real = window.fetch
  window.wasRead = 0
  window.fetch = async (...asked) => {
    const [what, how] = asked
    const { url, method } = what instanceof Request ? what : { url: String(what), method: how?.method }
    const said = await real(...asked)
    if (!/\\/circles$/.test(new URL(url, location.href).pathname)) return said
    if (method !== 'POST') window.wasRead += 1
    if (method !== 'POST' || window.wasLost) return said
    window.wasLost = true
    throw new TypeError('Failed to fetch')
  }
})()`

const played = playsWithTwoPhones('another-circle')

it('Arjun starts another circle, and finds it in his list when the answer got lost', async () => {
  const { origin, local, arjun, told } = played()
  const { arjun: call } = await arjunStartsACircle(local)
  await arjun.tab.ask('Page.enable')
  await arjun.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: LOST })
  const connects = (isOn: boolean) =>
    arjun.tab.ask('Network.emulateNetworkConditions', {
      ...{ offline: !isOn, latency: 0, downloadThroughput: -1, uploadThroughput: -1 },
    })
  await signsIn({ origin, arjun })
  await arjun.taps('go.circles')
  await arjun.taps('circles.start-another')
  await arjun.sees('circle.name')

  // One that he starts on another phone meanwhile doesn't push the form down.
  const top = () =>
    arjun.tab.run(`document.querySelector('[data-step="circle.name"]').getBoundingClientRect().top + scrollY`)
  const before = await top()
  must(await call('startCircle', { name: 'Office', sendId: crypto.randomUUID() }))
  const read = Number(await arjun.tab.run('window.wasRead'))
  // Twice, because the first may have begun before it was there.
  await expect.poll(() => arjun.tab.run('window.wasRead'), { timeout: 40_000, interval: 500 }).toBeGreaterThan(read + 1)
  await arjun.tab.run('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))')
  expect(await top()).toBe(before)
  expect(await arjun.isThere('circles.circle', 'Office')).toBe(false)
  // Home and back it is there, and he can close the form.
  await arjun.taps('go.home')
  await arjun.sees('me.open')
  await arjun.taps('go.circles')
  await arjun.sees('circles.circle', 'Office')
  await arjun.sees('circle.name')
  await arjun.taps('circle.not-now')
  await arjun.taps('circles.start-another')

  await arjun.types('circle.name', 'Cousins')
  await arjun.tab.ask('Network.enable')
  await connects(false)
  await expect.poll(() => arjun.isThere('circle.name'), { timeout: 100_000, interval: 500 }).toBe(false)
  await connects(true)
  await expect.poll(() => arjun.isThere('circle.name'), { timeout: 90_000, interval: 500 }).toBe(true)
  expect(await arjun.reads('circle.name')).toBe('Cousins')
  await told('Arjun', 'finds what he typed after a minute without a connection')

  await arjun.taps('circle.start')
  await expect.poll(() => arjun.tab.run('window.wasLost'), { timeout: 8000 }).toBe(true)
  // Whoever changes the name meanwhile can't start it twice either.
  await arjun.types('circle.name', ' of Madurai')
  await arjun.taps('circle.start')
  await arjun.sees('circle.see-circles')
  await told('Arjun', 'reads that it was started already')
  await arjun.taps('circle.see-circles')
  await arjun.sees('circles.start-another')
  expect(await arjun.isThere('circle.name')).toBe(false)
  await arjun.sees('circles.circle', 'Cousins')
  await arjun.sees('circles.circle', 'Office')
  await told('Arjun', 'sees it in his list')
  expect(
    must(await call('seeCircles', {}))
      .items.map(({ name }) => name)
      .sort(),
  ).toEqual([...['Cousins', 'Office', 'Raman family']])
}, 300_000)

it('whoever has no circle starts their first one there too', async () => {
  const { origin, local, other: kamala } = played()
  must(await local.browser()('signUp', { name: 'Kamala', ...PAATI_LOGIN, language: 'en-IN' }))
  await signsInWith(kamala, origin, PAATI_LOGIN.email, PAATI_LOGIN.password)
  await kamala.taps('go.circles')
  expect(await kamala.says('circles.start-another')).toBe('Start a circle')
  await kamala.taps('circles.start-another')
  await kamala.types('circle.name', 'Madurai')
  await kamala.taps('circle.start')
  await kamala.sees('invite.open')
}, 60_000)
