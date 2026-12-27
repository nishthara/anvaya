import { expect, it, vi } from 'vitest'
import { createChild } from '../support/children'
import { appaIn, arjunStartsACircle, ask, must } from '../support/people'
import { writes } from '../support/timelines'
import { signsIn, talks } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'
import type { Played } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

const played = playsWithTwoPhones('needs-help')

const NUMBERS = `[...document.querySelectorAll('[data-step="help.need"] a[href^="tel:"]')].filter((one) => one.checkVisibility()).length`
/** It opens where it is, and the numbers are there. Opened a second time it closes. */
async function opensHelp({ taps, tab }: Played['arjun'], page: string) {
  const address = await tab.run('location.href')
  expect(await tab.run(NUMBERS), page).toBe(0)
  await tab.run(`document.querySelector('[data-step="help.need"]').scrollIntoView({ block: 'center' })`)
  await taps('help.need')
  await expect.poll(() => tab.run(NUMBERS), { message: page }).toBeGreaterThan(1)
  expect(await tab.run('location.href'), page).toBe(address)
}

it('"Need help?" is on every page, and nobody has to have an account', async () => {
  const { origin, local, arjun, other, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  const post = await writes(call, 'The mango tree', [circle])
  const child = must(await createChild(call, circle))

  for (const page of ['/', '/sign-up', '/answer', '/join', '/reset-password', '/nothing-here']) {
    await other.open(`${origin}/nothing-at-all`)
    await other.open(origin + page)
    await other.sees('help.need')
    await opensHelp(other, page)
  }

  await signsIn({ origin, arjun })
  const circles = `/circles/${circle.id}`
  for (const page of [
    ...['/', '/ask', '/post', '/circles', '/letters', '/children', `/children/${child.id}`, `/posts/${post}`],
    ...['/me', '/me/memory', '/me/voice', '/me/ways-in', '/me/reports', '/me/blocked', '/just-me', '/new'],
    ...[circles, `${circles}/invite`, `${circles}/aloud`, `${circles}/who`],
  ]) {
    await arjun.open(origin + page)
    await expect.poll(() => arjun.isThere('help.need'), { message: page, timeout: 15_000 }).toBe(true)
  }
  await told('Arjun', 'finds it at the end of the last page')
}, 240_000)

it('whoever opens it loses nothing that they were telling or typing', async () => {
  const { origin, local, arjun, other: appa, told } = played()
  const call = local.browser()
  must(await call('signIn', { email: 'arjun@example.com', password: 'murukku-1996' }))
  const [circle] = must(await call('seeCircles', {})).items
  if (!circle) throw new Error('He has a circle')
  const question = { kind: 'text', text: 'Where did you two meet?' } as const
  const asked = await ask(call, { circleId: circle.id, tellerId: appaIn(circle), question, withoutJoining: true })
  await appa.open(must(asked).linkUrl)
  await appa.taps('answer.open')
  await appa.taps('answer.record')
  await appa.sees('answer.stop')
  await talks()
  await opensHelp(appa, 'while he is telling')
  await told('Appa', 'looks at the numbers while he is telling')
  await appa.taps('answer.stop')
  await appa.sees('answer.play-back')
  expect(await appa.tab.run(NUMBERS)).toBeGreaterThan(1)

  await arjun.open(`${origin}/post?circle=${circle.id}`)
  await arjun.taps('post.way-write')
  await arjun.types('post.words', 'The bus to Madurai')
  await opensHelp(arjun, 'while he is typing')
  expect(await arjun.reads('post.words')).toBe('The bus to Madurai')
}, 120_000)
