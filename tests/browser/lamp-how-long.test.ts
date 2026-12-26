import { expect, it, vi } from 'vitest'
import { createChild, seePhones } from '../support/children'
import { ARJUN, arjunStartsACircle, must } from '../support/people'
import { signsIn } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

const played = playsWithTwoPhones('how-long')

const CHOSEN = `[...document.querySelectorAll('[data-step="view.limit"][aria-pressed="true"]')].map((one) => one.innerText).join()`
const CAN_GIVE = `!document.querySelector('[data-step="view.open"]').disabled`

it('Arjun chooses for how long his child gets the phone, and ends it from his other one', async () => {
  const { origin, local, arjun, other: laptop, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  const child = must(await createChild(call, circle))
  await signsIn({ origin, arjun })
  await signsIn({ origin, arjun: laptop })

  await arjun.open(`${origin}/children/${child.id}`)
  await arjun.taps('child.hand-over')
  await arjun.sees('view.limit')
  expect(await arjun.tab.run(CHOSEN)).toBe('')
  expect(await arjun.tab.run(CAN_GIVE)).toBe(false)
  await told('Arjun', 'is asked for how long')
  await arjun.holds(360, 640)
  await arjun.needsLetters(32)
  expect(await arjun.tab.run('document.documentElement.scrollWidth')).toBe(360)
  await told('Arjun', 'needs very large letters')
  await arjun.needsLetters(16)
  await arjun.holds(390, 844)
  await arjun.taps('view.limit')
  expect(await arjun.tab.run(CHOSEN)).toBe('10 minutes')
  await told('Arjun', 'chooses ten minutes')
  await arjun.taps('view.open')
  await arjun.sees('view.leave')
  expect(await arjun.tab.run('document.body.innerText')).not.toMatch(/minute|\d/iu)

  await laptop.open(`${origin}/children/${child.id}`)
  expect(await laptop.says('child.phones')).toMatch(/Until \d/u)
  // Pictures of the other phone are only taken for the others.
  await told('Kamala', 'on the laptop, says who has the phone')
  await laptop.holds(360, 640)
  await laptop.needsLetters(32)
  expect(await laptop.tab.run('document.documentElement.scrollWidth')).toBe(360)
  await laptop.needsLetters(16)
  await laptop.holds(1280, 800)
  await told('Kamala', 'on the laptop, is a wide one')
  await laptop.taps('child.end-view')
  await laptop.sees('child.view-ended')
  expect(await laptop.isThere('child.phones')).toBe(false)
  await told('Kamala', 'on the laptop, has ended it')
  expect(must(await seePhones(call, child.id)).openOn).toEqual([])

  await expect.poll(() => arjun.isThere('view.night'), { timeout: 30_000 }).toBe(true)
  expect(await arjun.tab.run('document.querySelectorAll("button, a[href]").length')).toBe(1)
  await told('Arjun', 'finds his child saying good night')
  await arjun.taps('view.leave')
  await arjun.types('view.password', ARJUN.password)
  await arjun.taps('view.yes-leave')

  // The next time it begins with what he chose.
  await arjun.taps('child.hand-over')
  await expect.poll(() => arjun.tab.run(CHOSEN)).toBe('10 minutes')
  expect(await arjun.tab.run(CAN_GIVE)).toBe(true)
}, 240_000)
