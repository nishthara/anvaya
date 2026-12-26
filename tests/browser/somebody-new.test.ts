import { expect, it } from 'vitest'
import { linkTokenIn } from '../support/browser'
import { createChild } from '../support/children'
import { addMember } from '../support/circles'
import { joins } from '../support/invitations'
import { askWhoseChild, saysOfAll } from '../support/parents'
import { appaIn, arjunStartsACircle, must } from '../support/people'
import { fitsLargeLetters } from './support/family'
import { signsIn } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('somebody-new')
/** For a busy machine. It waits only until it is there. */
const SLOWLY = { timeout: 10_000 }

it('Arjun is asked once about whoever took Appa’s place, and can let him see the child later', async () => {
  const { origin, local, arjun, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  const joined = async (who: object, name: string) => {
    const { linkUrl } = must(await call('invite', { circleId: circle.id, who } as never))
    const browser = local.browser()
    const account = { email: `${name}@example.com`, password: 'coffee-1968' }
    must(await joins(browser, linkTokenIn(linkUrl ?? ''), account))
    return browser
  }
  const kavya = await joined({ kind: 'new', name: 'Kavya', callName: 'Kavya', language: 'en-IN' }, 'kavya')
  const child = must(await createChild(call, circle))
  const appa = await joined({ kind: 'already_here', personId: appaIn(circle) }, 'appa')
  const seesChild = async () => must(await appa('seeCircleChildren', { circleId: circle.id })).items.length === 1
  const text = async () => String(await arjun.tab.run('document.querySelector("main").innerText'))

  await signsIn({ origin, arjun })
  await arjun.sees('somebody-new.card')
  expect(await arjun.says('somebody-new.card')).toContain('is new in Raman family')
  await fitsLargeLetters(arjun)
  await told('Arjun', 'is asked at home about whoever took the place')
  await arjun.open(`${origin}/circles/${circle.id}`)
  await arjun.sees('somebody-new.only_them')
  await told('Arjun', 'is asked the same on the page of the circle')
  await arjun.taps('somebody-new.only_them')
  await expect.poll(text, SLOWLY).toContain('Thank you.')
  expect(await arjun.isThere('somebody-new.card')).toBe(false)
  expect(await seesChild()).toBe(false)
  await told('Arjun', 'has said that it is Appa, but not the child yet')

  await arjun.open(`${origin}/`)
  await arjun.sees('home.ask')
  expect(await arjun.isThere('somebody-new.card')).toBe(false)

  await arjun.open(`${origin}/children/${child.id}`)
  await arjun.sees('child.let-see')
  expect(await arjun.says('child.not-shown')).toContain('Not shown')
  await fitsLargeLetters(arjun)
  await told('Arjun', 'reads who does not see the child yet')
  await arjun.taps('child.let-see')
  // Nobody but the parents sees the child until somebody has said whose it is, so it doesn't say "now".
  await expect.poll(text, SLOWLY).toMatch(/sees Kuttima once somebody here has said whose child this is\./)
  expect(await seesChild()).toBe(false)
  expect(await arjun.isThere('child.not-shown')).toBe(false)
  await told('Arjun', 'has let him see the child')

  must(await askWhoseChild(call, child.id, circle, must(await kavya('seeProfile', {}))))
  await saysOfAll(kavya, true)
  await expect.poll(seesChild, SLOWLY).toBe(true)

  const takesThePlaceOf = async (name: string) => {
    const { id: personId } = must(await addMember(call, circle, { name, callName: name, language: 'ta-IN' }))
    const place = must(await call('invite', { circleId: circle.id, who: { kind: 'already_here', personId } } as never))
    const them = local.browser()
    const account = { email: `${name.toLowerCase()}@example.com`, password: 'jasmine-1971' }
    must(await joins(them, linkTokenIn(place.linkUrl ?? ''), account))
    return async () => must(await them('seeCircleChildren', { circleId: circle.id })).items.length
  }
  const strangerSees = await takesThePlaceOf('Meena')
  await arjun.open(`${origin}/`)
  await arjun.taps('somebody-new.not_them')
  await expect.poll(text, SLOWLY).toContain('What is private between you stays closed.')
  expect(await arjun.isThere('somebody-new.card')).toBe(false)
  expect(await strangerSees()).toBe(0)
  await fitsLargeLetters(arjun)
  await told('Arjun', 'has said that it is not Meena')

  const sureshSees = await takesThePlaceOf('Suresh')
  await arjun.open(`${origin}/`)
  await arjun.taps('somebody-new.yes')
  await expect.poll(text, SLOWLY).toMatch(/Suresh sees .+ now\./)
  expect(await arjun.isThere('somebody-new.card')).toBe(false)
  expect(await sureshSees()).toBe(1)
  await told('Arjun', 'has said that it is Suresh, who may see the child')
}, 120_000)
