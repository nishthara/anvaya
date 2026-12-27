import { expect, it } from 'vitest'
import { linkTokenIn } from '../support/browser'
import { createChild } from '../support/children'
import { joins } from '../support/invitations'
import { allowChild, askParent, askWhoseChild, becomeParent, saysOfAll } from '../support/parents'
import { arjunStartsACircle, must } from '../support/people'
import { fitsLargeLetters } from './support/family'
import { signsIn } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('a-later-yes')
const PATIENT = { timeout: 30_000 }

it('Arjun waits for Meera’s yes, and reads that it is done without leaving the page', async () => {
  const { origin, local, arjun, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  const joined = async (name: string) => {
    const who = { kind: 'new' as const, name, callName: name, language: 'en-IN' as const }
    const { linkUrl } = must(await call('invite', { circleId: circle.id, who }))
    const browser = local.browser()
    must(await joins(browser, linkTokenIn(linkUrl ?? ''), { email: `${name}@example.com`, password: 'coffee-1968' }))
    return browser
  }
  const [meera, kavya] = [await joined('Meera'), await joined('Kavya')]
  const child = must(await createChild(call, circle))
  must(await allowChild(call, child.id, circle))
  must(await askParent(call, child.id, must(await meera('seeProfile', {}))))
  must(await becomeParent(meera, child.id, [circle]))
  must(await askWhoseChild(call, child.id, circle, must(await kavya('seeProfile', {}))))
  await saysOfAll(kavya, true)
  await joined('Suresh')
  const text = async () => String(await arjun.tab.run('document.querySelector("main").innerText'))
  const buttonsAt = () =>
    arjun.tab.run(`[...document.querySelectorAll('main a, main button')].map((one) => one.getBoundingClientRect().top)`)

  await signsIn({ origin, arjun })
  await arjun.taps('somebody-new.yes')
  await expect.poll(text, PATIENT).toContain('It still waits for a yes from Meera')
  await fitsLargeLetters(arjun)
  await told('Arjun', 'waits for Meera')
  const before = await buttonsAt()
  const newcomer = must(await meera('seeNewcomers', {})).items[0]
  must(await meera('letNewcomerSee', { childId: child.id, newcomerId: newcomer?.id ?? '' }))
  await expect.poll(text, PATIENT).toContain('Suresh sees Kuttima now.')
  expect(await text()).not.toContain('still waits')
  expect(await buttonsAt()).toEqual(before)
  await told('Arjun', 'reads that Suresh sees Kuttima now')
}, 120_000)
