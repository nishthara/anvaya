import { expect, it, vi } from 'vitest'
import { createChild } from '../support/children'
import { askParent, askWhoseChild, BUJJI } from '../support/parents'
import { must } from '../support/people'
import { paatiAtHome } from './support/paati'
import { playsWithTwoPhones } from './support/two-phones'

// Only this design shows home and what is asked at once.
vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-grey'
})

const played = playsWithTwoPhones('stays-put')

/** There before the page is. This answer comes long after all the others. */
const SLOW = `{
  const real = window.fetch
  window.fetch = async (...asked) => {
    const { pathname } = new URL(asked[0].url ?? asked[0], location.href)
    if (pathname.endsWith('/me/parent-requests')) await new Promise((resolve) => setTimeout(resolve, 1500))
    if (window.failing && pathname.endsWith('/me/parent-requests')) throw new TypeError('No connection')
    return real(...asked)
  }
}`

it('nothing on home moves when somebody is asked to look after a child, before it opens or meanwhile', async () => {
  const play = played()
  const { origin, other: phone, told } = play
  const { arjun, circle, her } = await paatiAtHome(play)
  const asks = async (about?: object) => {
    must(await askParent(arjun, must(await createChild(arjun, circle, about)).id, her))
  }
  const run = (code: string) => phone.tab.run(code)
  const ringAt = () =>
    run(`Math.round(document.querySelector('[data-step="circle.open"]').getBoundingClientRect().top + scrollY)`)
  const asked = () => run(`document.querySelectorAll('[data-step="parent.request"]').length`)
  await asks()

  await phone.tab.ask('Page.enable')
  await phone.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: SLOW })
  await phone.open(`${origin}/`)
  await phone.sees('circle.open')
  // Both at once. A finger that finds the page finds it as it stays.
  expect(await asked()).toBe(1)
  const before = await ringAt()

  // Another one while she looks at the page.
  await asks(BUJJI)
  await expect.poll(asked, { timeout: 30_000 }).toBe(2)
  expect(await ringAt()).toBe(before)
  // And a question about another child. It pushes the late one down as little as the ring.
  const lateAt = () =>
    run(
      `Math.round([...document.querySelectorAll('[data-step="parent.request"]')][1].getBoundingClientRect().top + scrollY)`,
    )
  const late = await lateAt()
  const third = must(await createChild(arjun, circle, { ...BUJJI, name: 'Chinnu' }))
  must(await askWhoseChild(arjun, third.id, circle, her))
  await expect.poll(() => phone.isThere('whose.question'), { timeout: 30_000 }).toBe(true)
  expect(await ringAt()).toBe(before)
  expect(await lateAt()).toBe(late)
  const places = `[...document.querySelectorAll('[data-step="parent.request"], [data-step="whose.question"], [data-step="circle.open"]')].map((one) => one.dataset.step)`
  expect(await run(places)).toEqual(['parent.request', 'circle.open', 'parent.request', 'whose.question'])
  await told('Kamala', 'is asked while home is open')
})

it('home is there also when nobody can say whether they are asked something', async () => {
  const { origin, other: phone } = played()
  await phone.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: 'window.failing = true' })
  await phone.open(`${origin}/`)
  await phone.sees('circle.open')
  expect(await phone.isThere('parent.request')).toBe(false)
})
