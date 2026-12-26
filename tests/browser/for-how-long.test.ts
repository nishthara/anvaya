import { expect, it } from 'vitest'
import { createChild } from '../support/children'
import { arjunStartsACircle, must } from '../support/people'
import { fitsLargeLetters, signsInWith } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('how-long')

it('Arjun says for how long Kuttima may have his phone, and ends it from his other one', async () => {
  const { origin, local, arjun, other: tablet, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  const child = must(await createChild(call, circle))
  const page = `${origin}/children/${child.id}`
  for (const phone of [arjun, tablet]) await signsInWith(phone, origin, 'arjun@example.com', 'murukku-1996')

  await arjun.open(page)
  await arjun.taps('child.hand-over')
  await arjun.sees('view.limit')
  await told('Arjun', 'is asked for how long')
  await fitsLargeLetters(arjun)
  expect(await arjun.tab.run(`document.querySelectorAll('[data-step="view.limit"]').length`)).toBe(4)
  // Nothing is chosen for him.
  expect(await arjun.isThere('view.open')).toBe(false)
  await arjun.taps('view.limit')
  await arjun.sees('view.open')
  await told('Arjun', 'has chosen ten minutes')

  await tablet.open(page)
  await tablet.sees('child.hand-over')
  expect(await tablet.isThere('child.phones')).toBe(false)
  await arjun.taps('view.open')
  await arjun.sees('view.leave')
  await tablet.sees('child.phones')
  expect(await tablet.says('child.phones')).toContain('Until')
  await told('Kamala', 'on the other phone, sees that Kuttima has the phone')
  await tablet.taps('child.end-view')
  await tablet.sees('child.view-ended')
  await told('Kamala', 'on the other phone, has ended it')
  await arjun.sees('view.night')
  await told('Arjun', 'has a phone that says good night')

  // The next time it begins with what he chose.
  await tablet.open(page)
  await tablet.taps('child.hand-over')
  await tablet.sees('view.open')
}, 180_000)
