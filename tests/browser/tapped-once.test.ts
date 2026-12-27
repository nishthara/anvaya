import { expect, it } from 'vitest'
import { linkTokenIn } from '../support/browser'
import { createChild, seeChildren } from '../support/children'
import { joins } from '../support/invitations'
import { askParent } from '../support/parents'
import { appaIn, must, PAATI_LOGIN } from '../support/people'
import { arjunAndPaati, signsInWith } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('tapped-once')
const APPA_LOGIN = { email: 'appa@example.com', password: 'filter-coffee-68' }

it('Arjun renames his circle, lets children in again, and lets Paati run it and no longer', async () => {
  const play = played()
  const { arjun, other: paati, told } = play
  const { call, circle } = await arjunAndPaati(play)
  const seen = async () => must(await call('seeCircle', { circleId: circle.id }))
  const runs = async () => (await seen()).members.find(({ callName }) => callName === 'Paati')?.role
  must(await call('changeCircle', { circleId: circle.id, withoutChildren: true }))

  await arjun.taps('circle.open')
  await arjun.taps('care.open')
  await arjun.sees('care.name')
  await arjun.tab.run(`document.querySelector('[data-step="care.name"]').select()`)
  await arjun.types('care.name', 'Everybody at the banyan tree')
  await arjun.taps('care.save-name')
  await arjun.sees('care.renamed')
  await told('Arjun', 'has renamed the circle')
  expect((await seen()).name).toBe('Everybody at the banyan tree')
  await arjun.taps('care.is-without-children')
  await arjun.sees('care.without-children')
  expect((await seen()).withoutChildren).toBe(false)

  await arjun.taps('care.let-run')
  await arjun.taps('care.yes-let-run')
  await arjun.sees('care.stop-running')
  await expect.poll(runs).toBe('core')
  await arjun.taps('care.stop-running')
  await told('Arjun', 'reads what it means that she no longer runs it')
  await arjun.taps('care.yes-stop-running')
  await arjun.sees('care.let-run')
  await expect.poll(runs).toBe('member')

  // Asked to look after Kuttima too, she says no, and nothing of the child is hers.
  const child = must(await createChild(call, circle))
  const kamala = (await seen()).members.find(({ callName }) => callName === 'Paati')
  if (!kamala) throw new Error('Paati is not here')
  must(await askParent(call, child.id, kamala))
  await paati.open(`${play.origin}/`)
  await paati.taps('parent.no')
  await expect.poll(() => paati.isThere('parent.request')).toBe(false)
  await told('Kamala', 'has said no')
  const paatiCall = play.local.browser()
  must(await paatiCall('signIn', PAATI_LOGIN))
  expect(must(await seeChildren(paatiCall)).items).toEqual([])
}, 120_000)

it('Arjun says that this is not Appa, and deletes a tale that he had asked for', async () => {
  const { origin, local, arjun, other: appa, told } = played()
  const call = local.browser()
  must(await call('signUp', { name: 'Arjun', email: 'dad@example.com', password: 'murukku-1996', language: 'en-IN' }))
  const circle = must(
    await call('startCircle', { name: 'Tales', teller: { name: 'Raman', callName: 'Appa', language: 'ta-IN' } }),
  )
  const who = { kind: 'already_here', personId: appaIn(circle) } as const
  const { linkUrl } = must(await call('invite', { circleId: circle.id, who }))
  must(await joins(local.browser(), linkTokenIn(linkUrl ?? ''), APPA_LOGIN))
  for (const { tab } of [arjun, appa]) await tab.ask('Network.clearBrowserCookies')
  await signsInWith(arjun, origin, 'dad@example.com', 'murukku-1996')

  await arjun.taps('circle.open')
  await arjun.taps('aloud.open')
  await arjun.taps('aloud.not-them')
  await expect.poll(() => arjun.isThere('aloud.is-them')).toBe(false)
  const { members } = must(await call('seeCircle', { circleId: circle.id }))
  expect(members.find(({ callName }) => callName === 'Appa')?.confirmed).toBe('no')

  await arjun.taps('aloud.tale')
  await arjun.taps('aloud.standard')
  await arjun.taps('aloud.ask')
  await arjun.taps('aloud.delete')
  await expect.poll(() => arjun.isThere('aloud.reading')).toBe(false)
  await told('Arjun', 'has deleted the tale')
}, 120_000)
