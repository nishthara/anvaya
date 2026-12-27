import { beforeAll, expect, it, vi } from 'vitest'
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
let family: Awaited<ReturnType<typeof paatiAtHome>>
beforeAll(async () => {
  family = await paatiAtHome(played())
  const { tab } = played().other
  await tab.ask('Page.enable')
  await tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: SLOW })
}, 90_000)

const run = (code: string) => played().other.tab.run(code)
const ringAt = () =>
  run(`Math.round(document.querySelector('[data-step="circle.open"]').getBoundingClientRect().top + scrollY)`)
const howMany = (step: string) => run(`document.querySelectorAll('[data-step="${step}"]').length`)
const isThere = (step: string, many = 1) => expect.poll(() => howMany(step), { timeout: 30_000 }).toBe(many)
/** Of these, in the order in which they stand on the page. */
const places = (...steps: string[]) =>
  run(
    `[...document.querySelectorAll('${steps.map((step) => `[data-step="${step}"]`).join()}')].map((one) => one.dataset.step)`,
  )
async function asksWhose(name: string): Promise<void> {
  const { arjun, circle, her } = family
  must(await askWhoseChild(arjun, must(await createChild(arjun, circle, { ...BUJJI, name })).id, circle, her))
}

/** There before the page is. The answer to what is `slow` comes long after all the others. */
const SLOW = `{
  const real = window.fetch
  window.fetch = async (...asked) => {
    const { pathname } = new URL(asked[0].url ?? asked[0], location.href)
    const isSlow = pathname.endsWith(window.slow ?? '/me/parent-requests')
    if (isSlow) await new Promise((resolve) => setTimeout(resolve, 1500))
    if (window.failing && pathname.endsWith('/me/parent-requests')) throw new TypeError('No connection')
    return real(...asked).catch((why) => {
      window.isLost ||= isSlow
      throw why
    })
  }
}`

it('nothing on home moves when somebody is asked to look after a child, before it opens or meanwhile', async () => {
  const { origin, other: phone, told } = played()
  const { arjun, circle, her } = family
  const asks = async (about?: object) => {
    must(await askParent(arjun, must(await createChild(arjun, circle, about)).id, her))
  }
  await asks()

  await phone.open(`${origin}/`)
  await phone.sees('circle.open')
  // Both at once. A finger that finds the page finds it as it stays.
  expect(await howMany('parent.request')).toBe(1)
  const before = await ringAt()

  // Another one while she looks at the page.
  await asks(BUJJI)
  await isThere('parent.request', 2)
  expect(await ringAt()).toBe(before)
  // And a question about another child. It pushes the late one down as little as the ring.
  const lateAt = () =>
    run(
      `Math.round([...document.querySelectorAll('[data-step="parent.request"]')][1].getBoundingClientRect().top + scrollY)`,
    )
  const late = await lateAt()
  await asksWhose('Chinnu')
  await isThere('whose.question')
  expect(await ringAt()).toBe(before)
  expect(await lateAt()).toBe(late)
  expect(await places('parent.request', 'whose.question', 'circle.open')).toEqual([
    ...['parent.request', 'circle.open', 'parent.request', 'whose.question'],
  ])
  await told('Kamala', 'is asked while home is open')
})

it('thanks are said once, where the last answer was given', async () => {
  const { origin, other: phone } = played()
  await phone.open(`${origin}/`)
  await phone.taps('whose.yes')
  await isThere('whose.thanks')
  expect(await places('whose.thanks', 'circle.open')).toEqual(['whose.thanks', 'circle.open'])

  await asksWhose('Ammu')
  await isThere('whose.question')
  await phone.taps('whose.yes')
  await isThere('whose.question', 0)
  await expect.poll(() => howMany('whose.thanks')).toBeGreaterThan(0)
  expect(await places('whose.thanks', 'circle.open')).toEqual(['circle.open', 'whose.thanks'])
})

it('nothing on home moves when the connection is back after more than a minute', async () => {
  const { origin, other: phone } = played()
  await asksWhose('Kutti')
  await phone.open(`${origin}/`)
  await phone.sees('whose.question')
  // Home itself doesn't wait for this one.
  await run(`window.slow = '/me/parent-questions'`)
  const isOffline = (offline: boolean) =>
    phone.tab.ask('Network.emulateNetworkConditions', {
      ...{ offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 },
    })
  await phone.tab.ask('Network.enable')
  await isOffline(true)
  await expect.poll(() => run('document.body.innerText'), { timeout: 100_000 }).toContain('No connection')
  // By then this one has given up too. Home shows without it once the connection is back.
  await run('window.isLost = false')
  await expect.poll(() => run('window.isLost'), { timeout: 30_000 }).toBe(true)
  await isOffline(false)

  await expect.poll(() => howMany('circle.open'), { timeout: 90_000, interval: 50 }).toBe(1)
  const before = await ringAt()
  await isThere('whose.question')
  expect(await ringAt()).toBe(before)
}, 240_000)

it('home is there also when nobody can say whether they are asked something', async () => {
  const { origin, other: phone } = played()
  await phone.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: 'window.failing = true' })
  await phone.open(`${origin}/`)
  await phone.sees('circle.open')
  expect(await phone.isThere('parent.request')).toBe(false)
})
