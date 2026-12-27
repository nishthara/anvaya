import { expect, it, vi } from 'vitest'
import { playsWithTwoPhones } from './support/two-phones'

// The other designs come once this one is locked.
vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-grey'
})

const played = playsWithTwoPhones('help-stays')

/** In the next page every answer waits, until `letsGo`. */
const HOLDS = `(() => {
  const real = window.fetch
  const held = new Promise((letGo) => { window.letsGo = letGo })
  window.fetch = async (...asked) => {
    const answer = await real(...asked)
    await held
    return answer
  }
})()`
const TOP = `document.querySelector('[data-step="help.need"]').getBoundingClientRect().top + window.scrollY`
const IS_OPEN = `document.querySelector('[data-step="help.need"] details').open`

it('whom to call is there before any answer, keeps its place, and stays open whatever comes in', async () => {
  const { origin, other, told } = played()
  await other.tab.ask('Page.enable')
  await other.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: HOLDS })
  await other.open(`${origin}/`)
  await other.taps('help.need')
  await expect.poll(() => other.tab.run(IS_OPEN), { timeout: 5000 }).toBe(true)
  await told('Kamala', 'opens it before any answer has come')
  const before = await other.tab.run(TOP)
  // The same element, so a tap that has begun also ends on it.
  await other.tab.run(`void (window.first = document.querySelector('[data-step="help.need"]'))`)
  await other.tab.run('window.letsGo()')
  await other.sees('sign-in.go')
  await other.sees('sign-in.forgotten')
  expect(await other.tab.run(IS_OPEN)).toBe(true)
  expect(await other.tab.run(TOP)).toBe(before)
  expect(await other.tab.run(`window.first === document.querySelector('[data-step="help.need"]')`)).toBe(true)
  expect(await other.says('help.need')).toContain('14416')
  await told('Kamala', 'still has it open, with the page below')
}, 60_000)
