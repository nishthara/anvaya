import { expect, it } from 'vitest'
import { must } from '../support/people'
import { sendReply, under } from '../support/replies'
import { writes } from '../support/timelines'
import { arjunAndPaati } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('replies that take long')

const NEVER_ANSWERS = `(() => {
  const real = window.fetch
  window.fetch = (what, how) => String(what.url ?? what).includes('/replies')
    ? new Promise((done, fail) => {
        window.answers = () => done(real(what, how))
        window.fails = () => fail(new TypeError('Failed to fetch'))
      })
    : real(what, how)
})()`
const canBeTapped = (step: string) => `(() => {
  const { left, top, width, height } = document.querySelector('[data-step="${step}"]').getBoundingClientRect()
  const there = document.elementFromPoint(left + width / 2, Math.min(top + height / 2, innerHeight / 2))
  return there?.closest('[data-step="${step}"]') instanceof Element
})()`

/** Without going there, as `isThere` would. */
const IS_REPLY_THERE = `document.querySelector('[data-step="replies.one"]') !== null`
const IS_TROUBLE_THERE = `document.querySelector('[data-step="replies.of"]') !== null`
const STORY = Array.from({ length: 30 }, (_, line) => `Line ${String(line)} about the old house.`).join('\n\n')

it('while the replies don’t come, help and the way back can be tapped, and soon the whole page', async () => {
  const play = played()
  const { origin, arjun } = play
  const { call, circle } = await arjunAndPaati(play)
  const post = await writes(call, STORY, [circle])
  must(await sendReply(call, circle, under('post', post), { text: 'I climbed that tree' }))
  await arjun.tab.ask('Page.enable')
  await arjun.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: NEVER_ANSWERS })
  const at = `${origin}/posts/${post}?in=${circle.id}&added`

  await arjun.open(at)
  await arjun.sees('replies.coming')
  for (const step of ['help.need', 'go.back']) {
    expect([step, await arjun.tab.run(canBeTapped(step))]).toEqual([step, true])
  }
  expect(await arjun.tab.run(canBeTapped('thing.words'))).toBe(false)
  await expect.poll(() => arjun.isThere('replies.coming'), { timeout: 8000 }).toBe(false)
  expect(await arjun.tab.run(canBeTapped('thing.words'))).toBe(true)
  // They are reading by now, so nothing moves when the answer comes after all.
  await arjun.tab.run('window.answers()')
  await expect.poll(() => arjun.tab.run(IS_REPLY_THERE)).toBe(true)
  expect(await arjun.tab.run('scrollY')).toBe(0)

  // Nor when there was no answer at first, and one comes later by itself.
  await arjun.open(at)
  await arjun.sees('replies.coming')
  await expect.poll(() => arjun.tab.run('typeof window.fails')).toBe('function')
  await arjun.tab.run('window.fails()')
  await expect.poll(() => arjun.tab.run(IS_TROUBLE_THERE)).toBe(true)
  await new Promise((over) => setTimeout(over, 3500))
  await expect
    .poll(
      async () => {
        await arjun.tab.run('window.answers()')
        return arjun.tab.run(IS_REPLY_THERE)
      },
      { timeout: 30_000 },
    )
    .toBe(true)
  expect(await arjun.tab.run('scrollY')).toBe(0)

  // Whoever taps there doesn't have to wait.
  await arjun.open(at)
  await arjun.taps('replies.coming')
  expect(await arjun.isThere('replies.coming')).toBe(false)
  await arjun.tab.run('window.answers()')
  await expect.poll(() => arjun.tab.run(IS_REPLY_THERE)).toBe(true)
  expect(await arjun.tab.run('scrollY')).toBe(0)
}, 120_000)
