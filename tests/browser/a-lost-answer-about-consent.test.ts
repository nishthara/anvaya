import { expect, it } from 'vitest'
import { arjunStartsACircle, must } from '../support/people'
import { signsIn } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('lost-consent')

/** While `window.loses` is true, what is sent arrives, and its answer never comes back. */
const LOSES = `
  const real = window.fetch
  window.fetch = async (...asked) => {
    const answer = await real(...asked)
    const { method } = asked[1] ?? {}
    if (window.loses && method && method !== 'GET') throw new TypeError('The answer got lost')
    return answer
  }`

it('When the answer to his yes to AI gets lost, Arjun isn’t told that nothing has changed', async () => {
  const { origin, local, arjun, told } = played()
  const { arjun: call } = await arjunStartsACircle(local)
  await arjun.tab.ask('Page.enable')
  await arjun.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: LOSES })
  await signsIn({ origin, arjun })
  await arjun.taps('me.open')
  await arjun.sees('me.ai-yes')
  await arjun.tab.run('window.loses = true')
  await arjun.taps('me.ai-yes')
  const reads = () => arjun.tab.run('document.body.innerText')
  await expect.poll(reads).toContain('No connection.')
  await told('Arjun', 'reads that there is no connection')
  // His yes has arrived all the same.
  const answers = must(await call('seeConsents', {})).items.map(({ granted }) => granted)
  expect(answers).toEqual([true])
  expect(await reads()).not.toContain('Nothing has changed')
  expect(await reads()).toContain('Please try again once you are online.')
}, 120_000)

it('When the answer about lending his voice gets lost, Arjun reads only that his recording is still here', async () => {
  const { arjun, told } = played()
  await arjun.tab.run('window.loses = false')
  await arjun.taps('voice.open')
  await arjun.taps('voice.record')
  await arjun.sees('voice.stop')
  await new Promise((resolve) => setTimeout(resolve, 4500))
  await arjun.taps('voice.stop')
  await arjun.sees('voice.play-back')
  await arjun.taps('voice.circle')
  await arjun.taps('voice.agree')
  await arjun.tab.run('window.loses = true')
  await arjun.taps('voice.lend')
  const reads = () => arjun.tab.run('document.body.innerText')
  await expect.poll(reads).toContain('No connection.')
  await told('Arjun', 'reads that his recording is still here')
  expect(await reads()).not.toContain('Nothing has changed')
  expect(await reads()).toContain('Your recording is still here.')
}, 120_000)
