import { expect, it } from 'vitest'
import { ARJUN, arjunStartsACircle, must } from '../support/people'
import { signsIn } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('no-waits')

const SOON = { timeout: 10_000 }

/** The answer to what is sent comes back only once the test calls `window.letGo(isLost)`. */
const HELD = `
  const real = window.fetch
  window.fetch = async (...asked) => {
    const answer = await real(...asked)
    if (!window.holds || (asked[1]?.method ?? 'GET') === 'GET') return answer
    const isLost = await new Promise((letGo) => { window.letGo = letGo })
    if (isLost) throw new TypeError('The answer got lost')
    return answer
  }`

it('Arjun says yes to AI and no right after it, and the no counts', async () => {
  const { origin, local, arjun, told } = played()
  const { arjun: call } = await arjunStartsACircle(local)
  const answers = async () => must(await call('seeConsents', {})).items.map(({ granted }) => granted)
  // The page shows a no already while his yes is on its way.
  must(await call('setConsent', { kind: 'ai_processing', granted: false }))
  await arjun.tab.ask('Page.enable')
  await arjun.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: HELD })
  await signsIn({ origin, arjun })
  await arjun.taps('me.open')
  await arjun.sees('me.ai-yes')
  await arjun.tab.run('window.holds = true')
  await arjun.taps('me.ai-yes')
  await expect.poll(answers, SOON).toEqual([true])
  await arjun.taps('me.ai-no')
  await told('Arjun', 'has said no')
  // Nothing after it is held any more.
  await expect.poll(() => arjun.tab.run('Boolean(window.letGo)'), SOON).toBe(true)
  await arjun.tab.run('window.holds = false; window.letGo(false)')
  await expect.poll(answers, SOON).toEqual([false])
}, 120_000)

it('A no goes also when the page shows one, because the answer to his yes got lost', async () => {
  const { origin, local, arjun, told } = played()
  const call = local.browser()
  must(await call('signIn', { email: ARJUN.email, password: ARJUN.password }))
  const answers = async () => must(await call('seeConsents', {})).items.map(({ granted }) => granted)
  const pressed = () => arjun.tab.run(`document.querySelector('[data-step="me.ai-no"]').ariaPressed`)
  await arjun.open(`${origin}/me`)
  await arjun.sees('me.ai-no')
  expect(await pressed()).toBe('true')
  await arjun.tab.run('window.holds = true')
  await arjun.taps('me.ai-yes')
  await expect.poll(answers, SOON).toEqual([true])
  await expect.poll(() => arjun.tab.run('Boolean(window.letGo)'), SOON).toBe(true)
  await arjun.tab.run('window.holds = false; window.letGo(true)')
  await expect.poll(() => arjun.tab.run('document.body.innerText'), SOON).toContain('No connection.')
  expect(await pressed()).toBe('true')
  await told('Arjun', 'still reads a no')
  await arjun.taps('me.ai-no')
  await expect.poll(answers, SOON).toEqual([false])
}, 120_000)

it('Neither answer can be chosen while he signs out, and both can when that has not worked', async () => {
  const { origin, arjun } = played()
  const areOff = () =>
    arjun.tab.run(
      `['yes', 'no'].map((one) => document.querySelector('[data-step="me.ai-' + one + '"]').disabled).join()`,
    )
  await arjun.open(`${origin}/me`)
  await arjun.sees('me.ai-no')
  expect(await areOff()).toBe('false,false')
  await arjun.tab.run('window.holds = true')
  await arjun.taps('me.sign-out')
  await expect.poll(areOff, SOON).toBe('true,true')
  await expect.poll(() => arjun.tab.run('Boolean(window.letGo)'), SOON).toBe(true)
  await arjun.tab.run('window.holds = false; window.letGo(true)')
  await expect.poll(areOff, SOON).toBe('false,false')
}, 120_000)
