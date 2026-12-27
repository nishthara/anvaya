import { expect, it, vi } from 'vitest'
import { createChild } from '../support/children'
import { startAlone } from '../support/circles'
import { askParent, BUJJI } from '../support/parents'
import { must } from '../support/people'
import { movesIn, watchesMoves } from './support/moves'
import { paatiAtHome } from './support/paati'
import { playsWithTwoPhones } from './support/two-phones'

// The other designs come once this one is locked.
vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-grey'
})

const played = playsWithTwoPhones('children-stay-put')

/** This answer comes long after all the others. */
const SLOW = `{
  const real = window.fetch
  window.fetch = async (...asked) => {
    const { pathname } = new URL(asked[0].url ?? asked[0], location.href)
    const answer = await real(...asked)
    if (pathname.endsWith('/me/parent-requests')) await new Promise((resolve) => setTimeout(resolve, 1500))
    return answer
  }
}`

it('nothing on the page about children moves when somebody is asked to look after one', async () => {
  const play = played()
  const { origin, other: phone, told } = play
  const { arjun, paati, circle, her } = await paatiAtHome(play)
  // In a circle of her own she can add a child herself.
  must(await startAlone(paati, 'Our temple walk'))
  const asks = async (about?: object) => {
    must(await askParent(arjun, must(await createChild(arjun, circle, about)).id, her))
  }
  const places = () =>
    phone.tab.run(
      `[...document.querySelectorAll('[data-step="parent.request"], [data-step="children.new"]')].map((one) => one.dataset.step)`,
    )
  await asks()
  await phone.tab.ask('Page.enable')
  await phone.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: SLOW })
  await watchesMoves(phone.tab)
  await phone.open(`${origin}/children`)
  await phone.sees('children.new')
  // Both at once. A finger that finds the page finds it as it stays.
  expect(await places()).toEqual(['parent.request', 'children.new'])

  // Another one while she looks at the page.
  await asks(BUJJI)
  await expect.poll(places, { timeout: 30_000 }).toEqual(['parent.request', 'children.new', 'parent.request'])
  expect(await movesIn(phone.tab)).toEqual([])
  await told('Kamala', 'is asked while the page is open')
})

type Tab = ReturnType<typeof played>['other']['tab']
const offline = (tab: Tab, offline: boolean) =>
  tab.ask('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
/** Long enough for everything of others to be covered. */
async function losesConnection(tab: Tab) {
  await tab.ask('Network.enable')
  await offline(tab, true)
  await new Promise((resolve) => setTimeout(resolve, 75_000))
}
const isTicked = (tab: Tab, step: string) => tab.run(`document.querySelector('[data-step="${step}"]')?.checked`)

it('what she types for a new child is still there after more than a minute without a connection', async () => {
  const { origin, other: phone, told } = played()
  const { tab } = phone
  const isAllThere = async () => {
    expect(await phone.isThere('child.name')).toBe(true)
    expect(await phone.reads('child.name')).toBe('Kuttima')
    expect(await phone.reads('child.age')).toBe('4-6')
    expect(await isTicked(tab, 'child.guardian')).toBe(true)
  }
  await phone.open(`${origin}/children`)
  await phone.taps('children.new')
  await phone.types('child.name', 'Kuttima')
  await tab.run(`(() => {
    const step = document.querySelector('[data-step="child.age"]')
    const field = step.matches('select') ? step : step.querySelector('select')
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(field, '4-6')
    field.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)
  await phone.taps('child.guardian')
  await isAllThere()
  await losesConnection(tab)
  await isAllThere()
  await told('Kamala', 'has no connection while she adds a child')
  await offline(tab, false)
  await new Promise((resolve) => setTimeout(resolve, 15_000))
  await isAllThere()
}, 180_000)

it('what she ticks before she says yes is still there after more than a minute without a connection', async () => {
  const { origin, other: phone, told } = played()
  const { tab } = phone
  await phone.open(`${origin}/children`)
  await phone.taps('parent.guardian')
  expect(await isTicked(tab, 'parent.guardian')).toBe(true)
  await losesConnection(tab)
  expect(await phone.isThere('parent.request')).toBe(false)
  await offline(tab, false)
  await expect.poll(() => phone.isThere('parent.request'), { timeout: 90_000, interval: 500 }).toBe(true)
  expect(await isTicked(tab, 'parent.guardian')).toBe(true)
  await told('Kamala', 'finds what she ticked still there')
}, 240_000)
