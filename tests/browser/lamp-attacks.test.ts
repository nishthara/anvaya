import { API_VERSION } from '@anvaya/shared'
import { expect, it, vi } from 'vitest'
import { createChild } from '../support/children'
import { ARJUN, appaIn, arjunStartsACircle, ask, must, PAATI_LOGIN } from '../support/people'
import { writes } from '../support/timelines'
import { signsIn } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

const played = playsWithTwoPhones('lamp-attacks')
const PAGE =
  'document.title + " " + document.documentElement.outerHTML + [...document.querySelectorAll("textarea, input")].map((one) => one.value).join(" ")'
const WAITS = { timeout: 60_000 }

/** A mistake of ours, made up: once the app is there, and until `window.hasBoxes`, nothing with a box can be drawn. */
const NO_BOXES = `{
  const real = document.createElement.bind(document)
  document.createElement = (name, ...more) => {
    if (name === 'div' && document.readyState === 'complete' && !window.hasBoxes) throw new Error('Made up')
    return real(name, ...more)
  }
}`

/** As another tab of the same phone would. */
const asks = (method: string, path: string, body?: object) =>
  `fetch('/api${API_VERSION}${path}', ${JSON.stringify({ method, ...(body && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) })}).then(({ status }) => status)`

it('nothing of a circle, and nothing that was typed, stays for whoever has this laptop next', async () => {
  const { origin, local, arjun } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  await writes(call, 'The mango tree', [circle])
  must(await local.browser()('signUp', { name: 'Kamala', ...PAATI_LOGIN, language: 'en-IN' }))
  await signsIn({ origin, arjun })
  await arjun.holds(1280, 800)
  await arjun.open(`${origin}/circles/${circle.id}`)
  await arjun.taps('circle.card')
  await arjun.taps('thing.change')
  await arjun.types('thing.new-words', ' and a secret')
  expect(await arjun.tab.run(asks('DELETE', '/sessions/current'))).toBe(204)

  await arjun.sees('sign-in.email')
  const seen = () => arjun.tab.run(PAGE)
  await expect.poll(seen, WAITS).not.toMatch(/mango|secret/u)
  expect(await seen()).not.toContain(circle.name)

  await arjun.types('sign-in.email', PAATI_LOGIN.email)
  await arjun.types('sign-in.password', PAATI_LOGIN.password)
  await arjun.taps('sign-in.go')
  await expect.poll(() => arjun.isThere('sign-in.email'), WAITS).toBe(false)
  await new Promise((resolve) => setTimeout(resolve, 3000))
  expect(await seen()).not.toMatch(/mango|secret/u)
  expect(await seen()).not.toContain(circle.name)
  await arjun.tab.run('history.back()')
  await new Promise((resolve) => setTimeout(resolve, 3000))
  expect(await seen()).not.toMatch(/mango|secret/u)
  expect(await seen()).not.toContain(circle.name)
  expect(await arjun.tab.run(asks('DELETE', '/sessions/current'))).toBe(204)
}, 240_000)

it('a child who is given the laptop sees nothing of the circle that is open, and no way back leads there', async () => {
  const { origin, local, arjun } = played()
  const call = local.browser()
  must(await call('signIn', { email: ARJUN.email, password: ARJUN.password }))
  const [circle] = must(await call('seeCircles', {})).items
  if (!circle) throw new Error('He has a circle')
  const child = must(await createChild(call, circle))
  await arjun.open(`${origin}/`)
  await arjun.types('sign-in.email', ARJUN.email)
  await arjun.types('sign-in.password', ARJUN.password)
  await arjun.taps('sign-in.go')
  await arjun.sees('home.ask')
  await arjun.open(`${origin}/circles/${circle.id}`)
  await arjun.taps('circle.card')
  await arjun.sees('thing.words')
  expect(await arjun.tab.run(asks('POST', '/child-sessions', { childId: child.id }))).toBeLessThan(300)

  await arjun.sees('view.leave')
  const seen = () => arjun.tab.run(PAGE)
  const isTheirs = async () => {
    await arjun.sees('view.leave')
    expect(await seen()).not.toMatch(/mango/u)
    expect(await seen()).not.toContain(circle.name)
    expect(await arjun.tab.run('document.querySelectorAll("a[href], nav, details").length')).toBe(0)
  }
  await isTheirs()
  await arjun.tab.run('history.back()')
  await new Promise((resolve) => setTimeout(resolve, 1500))
  await isTheirs()
  for (const address of [`/circles/${circle.id}`, '/me/timeline', '/admin', '/join#made-up', '/answer#made-up']) {
    await arjun.open(origin + address)
    await isTheirs()
  }

  // Their shelf stands in a box. When it can't be drawn, a child reads calm words, and a grown-up still gets out.
  await arjun.tab.ask('Page.enable')
  await arjun.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: NO_BOXES })
  await arjun.open(`${origin}/`)
  await expect.poll(() => arjun.tab.run('document.body.innerText'), WAITS).toMatch(/something went wrong/iu)
  await isTheirs()
  await arjun.tab.run('window.hasBoxes = true')
  await arjun.taps('view.leave')
  await arjun.sees('view.password')
}, 240_000)

it('the secret of a private link is in no address, no storage and no title, and stays through a reload', async () => {
  const { origin, local, other: appa } = played()
  const call = local.browser()
  must(await call('signIn', { email: ARJUN.email, password: ARJUN.password }))
  const [circle] = must(await call('seeCircles', {})).items
  if (!circle) throw new Error('He has a circle')
  const question = { kind: 'text', text: 'Where did you two meet?' } as const
  const { linkUrl } = must(
    await ask(call, { circleId: circle.id, tellerId: appaIn(circle), question, withoutJoining: true }),
  )
  const secret = new URL(linkUrl).hash.slice(1)
  expect(secret.length).toBeGreaterThan(10)
  const isKeptSecret = async () => {
    await appa.sees('answer.open')
    const all = await appa.tab.run(
      'location.href + JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + document.cookie + performance.getEntriesByType("resource").map((one) => one.name).join(" ") + ' +
        PAGE,
    )
    expect(all).not.toContain(secret)
  }
  await appa.open(linkUrl)
  await isKeptSecret()
  await appa.tab.run('location.reload()')
  await new Promise((resolve) => setTimeout(resolve, 1500))
  await isKeptSecret()
  // Somebody who opens the address by itself has nothing. The same address again would only be a reload.
  await appa.open(`${origin}/sign-up`)
  await appa.sees('sign-up.go')
  await appa.open(`${origin}/answer`)
  await new Promise((resolve) => setTimeout(resolve, 2500))
  expect(await appa.isThere('answer.open')).toBe(false)
  expect(await appa.tab.run(PAGE)).not.toMatch(/two meet|Arjun/u)
}, 120_000)
