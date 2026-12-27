import { expect, it, vi } from 'vitest'
import { arjunStartsACircle } from '../support/people'
import type { Tab } from './support/chrome'
import { movesIn, watchesMoves } from './support/moves'
import { signsIn } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

// The other designs come once this one is locked.
vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-grey'
})

const played = playsWithTwoPhones('nothing-moves')

/** Each answer comes on its own, the first one that was asked for last. */
const ONE_BY_ONE = `(() => {
  const real = window.fetch
  let n = 0
  window.fetch = async (...asked) => {
    const wait = Math.max(0, 1500 - 250 * n++)
    const answer = await real(...asked)
    await new Promise((done) => setTimeout(done, wait))
    return answer
  }
})()`
const IS_THERE = `window.isQuiet?.() && performance.now() > 1500 && document.querySelector('#root button, #root summary') !== null`

async function comesOneByOne(tab: Tab): Promise<void> {
  await tab.ask('Page.enable')
  await tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: ONE_BY_ONE })
  await watchesMoves(tab)
}

it('nothing that Arjun could tap moves while a page comes', async () => {
  const { origin, local, arjun } = played()
  const { circle } = await arjunStartsACircle(local)
  const appa = circle.members.find(({ callName }) => callName === 'Appa')?.id ?? ''
  await signsIn({ origin, arjun })
  await comesOneByOne(arjun.tab)
  const pages = [`/circles/${circle.id}/care`, `/post?circle=${circle.id}&person=${appa}`, '/come-back']
  const moved: unknown[] = []
  for (const page of pages) {
    await arjun.open(origin + page)
    await expect.poll(() => arjun.tab.run(IS_THERE), { timeout: 20_000 }).toBe(true)
    moved.push(...(await movesIn(arjun.tab)))
  }
  expect(moved).toEqual([])
}, 120_000)
