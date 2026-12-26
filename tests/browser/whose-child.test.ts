import { beforeAll, expect, it } from 'vitest'
import { linkTokenIn } from '../support/browser'
import { createChild, seeChildren } from '../support/children'
import { joins } from '../support/invitations'
import { allowChild, askParent, askWhoseChild, becomeParent } from '../support/parents'
import { must, PAATI_LOGIN } from '../support/people'
import { arjunAndPaati, fitsLargeLetters, signsInWith } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'
import type { Played } from './support/two-phones'

const LAKSHMI = { name: 'Lakshmi', email: 'lakshmi@example.com', password: 'jasmine-1996', language: 'en-IN' } as const
const played = playsWithTwoPhones('whose-child', { admin: LAKSHMI })
let family: Awaited<ReturnType<typeof arjunAndPaati>>
beforeAll(async () => {
  family = await arjunAndPaati(played())
}, 90_000)

const wordsOf =
  ({ tab }: Played['arjun']) =>
  () =>
    tab.run('document.body.innerText')
const looksOf = ({ tab }: Played['arjun'], step: string) =>
  tab.run(
    `(({ className, disabled }, { backgroundColor, color, border }) => [className, disabled, backgroundColor, color, border].join())(
      ...((button) => [button, getComputedStyle(button)])(document.querySelector('[data-step="${step}"]')))`,
  )
const LOOKS = { timeout: 10_000 }

/** Arjun says that he is a parent, and chooses Paati to confirm it. */
async function arjunAsksPaati({ origin, arjun, told }: Played, name: string): Promise<string> {
  await arjun.open(`${origin}/circles/${family.circle.id}`)
  await arjun.taps('circle.my-children')
  await arjun.taps('children.new')
  await arjun.types('child.name', name)
  await arjun.taps('child.guardian')
  await arjun.taps('child.make')
  await arjun.sees('whose.alone')
  const before = String(await wordsOf(arjun)())
  expect(before).toContain(`Who looks after ${name}?`)
  expect(before).toContain('Nobody is told which one you choose.')
  expect(before).not.toContain('People there see the nickname')
  await told('Arjun', `is asked who looks after ${name}`)
  await fitsLargeLetters(arjun)
  await arjun.taps('whose.alone')
  await arjun.sees('whose.who')
  expect(await wordsOf(arjun)()).toContain(`They read the nickname ${name}`)
  await arjun.taps('whose.who')
  await arjun.sees('whose.yes-ask')
  await told('Arjun', 'chooses who can confirm it')
  await arjun.taps('whose.yes-ask')
  expect(await arjun.says('whose.asked')).toContain('has been asked')
  await told('Arjun', 'has asked Paati')
  const child = must(await seeChildren(family.call)).items.find((one) => one.name === name)
  if (!child) throw new Error('No child was made')
  return child.id
}

it('a child is seen by others once somebody in the circle has said whose it is', async () => {
  const play = played()
  const { origin, arjun, other: paati, told } = play
  const childId = await arjunAsksPaati(play, 'Kuttima')

  // To Paati alone nothing goes for Kuttima yet, and the page says why.
  const { id: paatiId } = must(await family.paati('seeProfile', {}))
  await arjun.open(`${origin}/ask?person=${paatiId}&circle=${family.circle.id}&child=${childId}`)
  await arjun.taps('ask.write')
  await arjun.types('ask.question', 'Which swing was it?')
  await arjun.taps('ask.send')
  await arjun.sees('child.whose')
  expect(await wordsOf(arjun)()).toContain('once two people have said whose child this is')
  expect(await arjun.isThere('ask.allow-child')).toBe(false)
  await told('Arjun', 'reads why nothing can be asked for Kuttima yet')
  await paati.open(`${origin}/`)
  await paati.sees('whose.question')
  const asked = String(await wordsOf(paati)())
  expect(asked).toMatch(/Is .+ a parent or guardian of Kuttima\?/)
  expect(asked).toContain("You can't change your answer later.")
  // Whoever says yes may still not see the child, and neither answer looks like the right one.
  expect(asked).toContain('With your yes, others in Raman family may see the nickname Kuttima.')
  expect(await looksOf(paati, 'whose.yes')).toBe(await looksOf(paati, 'whose.not'))
  await told('Kamala', 'is asked at home')
  await fitsLargeLetters(paati)
  await paati.taps('whose.yes')
  expect(await paati.says('whose.thanks')).toContain('Thank you for telling us.')
  expect(await paati.isThere('whose.question')).toBe(false)

  await arjun.open(`${origin}/children/${childId}`)
  expect(await arjun.says('child.place')).toContain('People there see the nickname Kuttima')
  expect(await arjun.isThere('whose.asked')).toBe(false)
  await told('Arjun', 'sees that others see Kuttima now')
}, 240_000)

it('a no is thanked for in the same words, the parent hears nothing, and an admin decides', async () => {
  const play = played()
  const { origin, arjun, other, told } = play
  const childId = await arjunAsksPaati(play, 'Bujji')
  await other.open(`${origin}/`)
  await other.taps('whose.not')
  expect(await other.says('whose.thanks')).toContain('Thank you for telling us.')
  await arjun.open(`${origin}/children/${childId}`)
  expect(await arjun.says('whose.asked')).toContain('has been asked')

  await play.aWeekGoesBy()
  await other.tab.ask('Network.clearBrowserCookies')
  await signsInWith(other, origin, LAKSHMI.email, LAKSHMI.password)
  await other.open(`${origin}/admin`)
  await other.types('admin.password', LAKSHMI.password)
  await other.taps('admin.enter')
  await other.sees('admin.doubt')
  expect(await wordsOf(other)()).not.toContain('Nothing waits.')
  await told('Kamala', 'sees that something waits')
  await other.taps('admin.doubt')
  await other.sees('admin.child-closed')
  expect(await wordsOf(other)()).not.toMatch(/Bujji|Arjun|Kamala/)
  await told('Kamala', 'reads that there is a doubt, and of nobody by name')
  await fitsLargeLetters(other)
  await other.taps('admin.who')
  await other.taps('admin.because')
  const said = await other.says('admin.who-said')
  expect(said).toMatch(/theirs\s+Arjun[\s\S]+sure\s+Kamala/)
  expect(said).toContain('Never tell anybody who said no.')
  await told('Kamala', 'has asked who says what')
  await other.taps('admin.child-open')
  expect(await other.says('admin.done')).toContain('Others in that circle can see the child now.')
  await other.taps('admin.doubts-before')
  await other.taps('admin.doubt')
  await expect.poll(() => other.says('admin.doubt-is'), LOOKS).toContain('can see the child now')

  const { items } = must(await family.call('seeChildCircles', { childId: childId }))
  expect(items).toMatchObject([{ parentIs: 'known' }])
  await arjun.open(`${origin}/children/${childId}`)
  await expect.poll(wordsOf(arjun), LOOKS).toContain('People there see the nickname Bujji')
}, 240_000)

it('the other parent reads that somebody was asked, and not who', async () => {
  const { origin, local, other: paati, told } = played()
  const { call, circle } = family
  const who = { kind: 'new' as const, name: 'Nila', callName: 'Nila', language: 'en-IN' as const }
  const { linkUrl } = must(await call('invite', { circleId: circle.id, who }))
  const nila = local.browser()
  const login = { email: 'nila@example.com', password: 'marigold-2004' }
  must(await joins(nila, linkTokenIn(linkUrl ?? ''), login))
  const child = must(await createChild(call, circle, { name: 'Mango', ageBand: '4-6', iAmTheirGuardian: true }))
  must(await allowChild(call, child.id, circle))
  must(await askWhoseChild(call, child.id, circle, must(await nila('seeProfile', {}))))
  must(await askParent(call, child.id, must(await family.paati('seeProfile', {}))))
  must(await becomeParent(family.paati, child.id, [circle]))
  await paati.tab.ask('Network.clearBrowserCookies')
  await signsInWith(paati, origin, PAATI_LOGIN.email, PAATI_LOGIN.password)
  await paati.open(`${origin}/children/${child.id}`)
  expect(await paati.says('whose.asked')).toContain('Somebody has been asked. Others see Mango there after a yes.')
  expect(await paati.says('whose.place')).not.toContain('Nila has')
  await told('Kamala', 'reads that somebody was asked, and not who')
}, 120_000)
