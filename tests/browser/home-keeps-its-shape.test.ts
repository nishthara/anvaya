import { expect, it, vi } from 'vitest'
import { deletePost, writes } from '../support/timelines'
import { must } from '../support/people'
import { fitsLargeLetters } from './support/family'
import { paatiAtHome } from './support/paati'
import { playsWithTwoPhones } from './support/two-phones'

// Only this design keeps home as it was when it was opened.
vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-grey'
})

const played = playsWithTwoPhones('keeps-its-shape')
const PATIENT = { timeout: 30_000 }

it('what is new waits until she asks for it, and nothing on home moves by itself', async () => {
  const play = played()
  const { origin, other: phone, told } = play
  const { arjun, circle } = await paatiAtHome(play)
  const run = (code: string) => phone.tab.run(code)
  const ringAt = () =>
    run(`(({ left, top }) => [left, top + scrollY].join())(
      document.querySelector('[data-step="circle.open"]').getBoundingClientRect())`)
  await phone.open(`${origin}/`)
  await phone.sees('circle.open')
  const before = await ringAt()

  const post = await writes(arjun, 'Rain in Chennai today', [circle])
  const isTold = async () => (await phone.isThere('home.show-new')) || (await phone.isThere('home.new-post'))
  await expect.poll(isTold, PATIENT).toBe(true)
  expect(await ringAt()).toBe(before)
  expect(await phone.isThere('home.new-post')).toBe(false)
  expect(await run('document.body.innerText')).not.toContain('Nothing new right now.')
  expect(await phone.says('home.show-new')).toMatch(/Something new has come\.\s+Show it/)
  expect(await run(`document.querySelector('[data-step="home.show-new"]').offsetHeight`)).toBeGreaterThanOrEqual(44)
  expect(await run(`document.querySelector('[data-step="home.show-new"]').closest('[role="status"]') !== null`)).toBe(
    true,
  )
  await told('Kamala', 'is told that something new has come')
  await fitsLargeLetters(phone)

  // It lets a finger through at first, one that was on its way to something below it.
  const takesTaps = `getComputedStyle(document.querySelector('[data-step="home.show-new"]')).pointerEvents`
  await expect.poll(() => run(takesTaps)).toBe('auto')
  await run('window.scrollTo(0, 200)')
  await phone.taps('home.show-new')
  await phone.sees('home.new-post')
  expect(await phone.isThere('home.show-new')).toBe(false)
  expect(await run('[scrollY, document.activeElement.localName].join()')).toBe('0,h1')
  await told('Kamala', 'has it at the top')

  // Arjun takes it away. It can't be read any more, and its place stays, so nothing moves up under her finger.
  const after = await ringAt()
  must(await deletePost(arjun, post))
  await expect.poll(() => phone.isThere('home.new-post'), PATIENT).toBe(false)
  expect(await ringAt()).toBe(after)
  expect(await phone.isThere('home.show-new')).toBe(false)

  // Whoever opens home anew has everything in its place at once.
  await writes(arjun, 'The rain has stopped', [circle])
  await expect.poll(() => phone.isThere('home.show-new'), PATIENT).toBe(true)
  await phone.open(`${origin}/`)
  await phone.sees('home.new-post')
  expect(await phone.isThere('home.show-new')).toBe(false)
})
