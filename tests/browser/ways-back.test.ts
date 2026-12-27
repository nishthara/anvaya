import type { Circle } from '@anvaya/shared'
import { expect, it } from 'vitest'
import type { Call } from '../../web/src/api/client'
import { linkTokenIn } from '../support/browser'
import { createChild } from '../support/children'
import { joins } from '../support/invitations'
import { createMemory } from '../support/memories'
import { confirms } from '../support/parents'
import { appaIn, arjunStartsACircle, ask, must, PAATI, PAATI_LOGIN, QUESTION } from '../support/people'
import { createPost } from '../support/timelines'
import { fitsLargeLetters, signsInWith } from './support/family'
import { signsIn } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('ways-back')

const card = (words: string) =>
  `[...document.querySelectorAll('[data-step="circle.card"]')].find((one) => one.textContent.includes('${words}'))`
/** How far it is from being in sight. */
const isInSight = (words: string) => `(() => {
  const { top, bottom } = ${card(words)}?.getBoundingClientRect() ?? { top: -1, bottom: 0 }
  return top >= 0 && bottom <= window.innerHeight
})()`

async function hasMuch(call: Call, { id }: Pick<Circle, 'id'>) {
  must(await createPost(call, { circleIds: [id], text: 'The oldest of all, about the banyan tree' }))
  must(await createMemory(call, { circleIds: [id], title: 'The old house' }))
  for (let day = 1; day <= 22; day += 1) must(await createPost(call, { circleIds: [id], text: `Day ${String(day)}` }))
}

it('Arjun comes back to where he was, in his timeline and in a circle', async () => {
  const { origin, local, arjun, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  await hasMuch(call, circle)
  must(await ask(call, { circleId: circle.id, tellerId: appaIn(circle), question: QUESTION, withoutJoining: true }))
  const where = () => arjun.tab.run('location.pathname')
  const goesBack = async () => {
    await expect.poll(() => arjun.tab.run(`document.querySelector('.top a[aria-label="Back"]') !== null`)).toBe(true)
    await arjun.tab.run(`document.querySelector('.top a[aria-label="Back"]').click()`)
  }
  const opens = async (words: string) => {
    await expect.poll(() => arjun.tab.run(`${card(words)} !== undefined`), { timeout: 10_000 }).toBe(true)
    await arjun.tab.run(`${card(words)}.click()`)
  }

  await signsIn({ origin, arjun })
  await arjun.taps('me.open')
  await arjun.taps('timeline.open')
  // A question, a post and a memory: each leads back here, and not into the circle.
  await opens('What trouble')
  await arjun.sees('gathering.waiting-for')
  await goesBack()
  await expect.poll(where).toBe('/me/timeline')
  await arjun.sees('circle.card')
  await arjun.taps('circle.older')
  await opens('The old house')
  await expect.poll(where).toMatch(/^\/memories\//u)
  await goesBack()
  await expect.poll(() => arjun.tab.run(isInSight('The old house')), { timeout: 10_000 }).toBe(true)
  expect(await where()).toBe('/me/timeline')
  await opens('banyan')
  await arjun.sees('thing.words')
  await goesBack()
  // Far down, where he was, though that card wasn't among the first.
  await expect.poll(() => arjun.tab.run(isInSight('banyan')), { timeout: 10_000 }).toBe(true)
  await told('Arjun', 'is back at the same card of his timeline')

  await goesBack()
  await expect.poll(where).toBe('/me')
  await goesBack()
  await arjun.taps('circle.open')
  await arjun.taps('circle.older')
  await opens('banyan')
  await arjun.sees('thing.words')
  await goesBack()
  await expect.poll(() => arjun.tab.run(isInSight('banyan')), { timeout: 10_000 }).toBe(true)
  expect(await where()).toBe(`/circles/${circle.id}`)

  await arjun.taps('circle.my-children')
  await expect.poll(where).toBe('/children')
  await goesBack()
  await expect.poll(where).toBe(`/circles/${circle.id}`)
  await arjun.taps('aloud.open')
  await arjun.taps('voice.open')
  await expect.poll(where).toBe('/me/voice')
  await goesBack()
  await expect.poll(where).toBe(`/circles/${circle.id}/aloud`)
}, 180_000)

it('Arjun gives his phone to Kuttima in three taps, and Paati has no way to her page', async () => {
  const { origin, local, arjun, other, told } = played()
  const call = local.browser()
  must(await call('signUp', { name: 'Arjun', email: 'dad@example.com', password: 'murukku-1996', language: 'en-IN' }))
  const circle = must(await call('startCircle', { name: 'Raman family' }))
  const { linkUrl } = must(await call('invite', { circleId: circle.id, who: { kind: 'new', ...PAATI } }))
  const paati = local.browser()
  must(await joins(paati, linkTokenIn(linkUrl ?? ''), PAATI_LOGIN))
  const child = must(await createChild(call, circle))
  await confirms(call, child.id, circle, paati)
  await arjun.tab.ask('Network.clearBrowserCookies')
  await signsInWith(arjun, origin, 'dad@example.com', 'murukku-1996')
  await signsInWith(other, origin, PAATI_LOGIN.email, PAATI_LOGIN.password)

  await arjun.taps('circle.open')
  await arjun.sees('circle.child')
  await told('Arjun', 'sees Kuttima in the circle')
  await fitsLargeLetters(arjun)
  await arjun.taps('circle.child')
  await arjun.sees('child.hand-over')
  expect(await arjun.tab.run('location.pathname')).toBe(`/children/${child.id}`)
  await arjun.tab.run(`document.querySelector('.top a[aria-label="Back"]').click()`)
  await expect.poll(() => arjun.tab.run('location.pathname')).toBe(`/circles/${circle.id}`)
  // By way of "My children" the circle isn't lost either.
  await arjun.taps('circle.my-children')
  await arjun.taps('children.child')
  await arjun.sees('child.hand-over')
  await arjun.tab.run(`document.querySelector('.top a[aria-label="Back"]').click()`)
  await arjun.sees('children.child')
  await arjun.tab.run(`document.querySelector('.top a[aria-label="Back"]').click()`)
  await expect.poll(() => arjun.tab.run('location.pathname')).toBe(`/circles/${circle.id}`)

  await other.taps('circle.open')
  await other.sees('circle.child')
  expect(await other.says('circle.child')).toContain('Kuttima')
  const ways = `document.querySelectorAll('[data-step="circle.child"] a, [data-step="circle.child"] button, a[href*="${child.id}"]').length`
  expect(await other.tab.run(ways)).toBe(0)
}, 120_000)

it('whoever has an invitation that no longer works, or says no to one, finds the way into Anvaya', async () => {
  const { origin, local, other, told } = played()
  const call = local.browser()
  must(
    await call('signUp', { name: 'Meera', email: 'meera@example.com', password: 'banyan-tree-7', language: 'en-IN' }),
  )
  const circle = must(await call('startCircle', { name: 'Cousins' }))
  const { linkUrl } = must(await call('invite', { circleId: circle.id, who: { kind: 'new', ...PAATI } }))
  const link = `${origin}/join#${linkTokenIn(linkUrl ?? '')}`
  await other.tab.ask('Network.clearBrowserCookies')
  await other.open(link)
  await other.taps('join.decline')
  await other.sees('join.home')
  await told('Kamala', 'has said no, and can go on')
  await other.open('about:blank')
  await other.open(link)
  await other.taps('join.home')
  await other.sees('sign-in.email')
}, 60_000)
