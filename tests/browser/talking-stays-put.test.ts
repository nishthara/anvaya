import { expect, it, vi } from 'vitest'
import { createChild } from '../support/children'
import { askParent } from '../support/parents'
import { must } from '../support/people'
import { movesIn, watchesMoves } from './support/moves'
import { paatiAtHome } from './support/paati'
import { playsWithTwoPhones } from './support/two-phones'

// Only this design shows home and what is asked at once.
vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-grey'
})

const played = playsWithTwoPhones('talking-stays-put')

/** Whether there is a helper is answered only when the test says so, long after everything else. */
const HELPER_LAST = `{
  const real = window.fetch
  const said = new Promise((resolve) => { window.helperAnswers = resolve })
  window.fetch = async (...asked) => {
    if (new URL(asked[0].url ?? asked[0], location.href).pathname.endsWith('/helper')) await said
    return real(...asked)
  }
}`
const PLACES = `[...document.querySelectorAll('[data-step="parent.request"], [data-step="circle.open"], [data-step="talking.open"]')]
  .filter((one) => one.checkVisibility({ visibilityProperty: true })).map((one) => one.dataset.step)`

it('the way to talk to Anvaya comes last, and moves nothing on home or beside the yes to AI', async () => {
  const play = played()
  const { origin, other: phone, told } = play
  const { arjun, paati, circle, her } = await paatiAtHome(play)
  await watchesMoves(phone.tab)
  await phone.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: HELPER_LAST })
  // The next frames show whether anything went to another place.
  const settles = () => new Promise((resolve) => setTimeout(resolve, 1000))

  // Before her yes, one line on her own page says that she could.
  await phone.open(`${origin}/me`)
  await phone.sees('children.open')
  await settles()
  expect(await phone.isThere('talking.with-a-yes')).toBe(false)
  const before = (await movesIn(phone.tab)).length
  await phone.tab.run('window.helperAnswers()')
  await phone.sees('talking.with-a-yes')
  await settles()
  expect((await movesIn(phone.tab)).slice(before)).toEqual([])

  must(await paati('setConsent', { kind: 'ai_processing', granted: true }))
  await phone.open(`${origin}/`)
  await phone.sees('circle.open')
  // She is asked to look after a child while home is open, and only then it is known that there is a helper.
  must(await askParent(arjun, must(await createChild(arjun, circle)).id, her))
  await expect.poll(() => phone.isThere('parent.request'), { timeout: 30_000 }).toBe(true)
  expect(await phone.isThere('talking.open')).toBe(false)
  const beforeItCame = (await movesIn(phone.tab)).length
  await phone.tab.run('window.helperAnswers()')
  await phone.sees('talking.open')
  await settles()
  expect(await phone.tab.run(PLACES)).toEqual(['circle.open', 'talking.open', 'parent.request'])
  expect((await movesIn(phone.tab)).slice(beforeItCame)).toEqual([])
  await told('Kamala', 'has both')
}, 180_000)
