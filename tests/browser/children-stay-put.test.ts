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
