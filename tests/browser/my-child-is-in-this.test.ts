import { beforeAll, expect, it } from 'vitest'
import { must } from '../support/people'
import { allowChild, BUJJI } from '../support/parents'
import { askForItBack, onlyDown } from '../support/taken-down'
import { writes } from '../support/timelines'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('my-child')
let family: Awaited<ReturnType<typeof arjunAndPaati>>
beforeAll(async () => {
  family = await arjunAndPaati(played())
  const { id: personId } = must(await family.paati('seeProfile', {}))
  must(await family.call('changeMember', { circleId: family.circle.id, personId, role: 'core' }))
  const child = must(await family.paati('createChild', { circleId: family.circle.id, ...BUJJI } as never))
  must(await allowChild(family.paati, (child as { id: string }).id, family.circle))
}, 90_000)

it('Paati takes out what a child is in, Arjun asks, and only a yes lets it back', async () => {
  const { origin, arjun, other: paati, told } = played()
  const { call, circle } = family
  const id = await writes(call, 'Which bus she takes to school', [circle])
  await paati.open(`${origin}/circles/${circle.id}`)
  await paati.taps('circle.card')
  await paati.sees('taking.child')
  // Paati runs the circle too, and needs only one of the two.
  expect(await paati.isThere('taking.runs')).toBe(false)
  expect(await paati.isThere('report.open')).toBe(true)
  await told('Kamala', 'finds both ways beside it')
  await paati.taps('taking.child')
  expect(await paati.says('taking.sure')).toContain('Not who, and nothing about a child')
  await told('Kamala', 'is told what it does')
  await fitsLargeLetters(paati)
  await paati.taps('taking.yes')
  await paati.sees('taking.done')
  await told('Kamala', 'has taken it out')

  await arjun.open(`${origin}/posts/${id}`)
  const said = await arjun.says('out.line')
  expect(said).toContain('Somebody here would rather not have this in the circle.')
  expect(said).toContain('You can share it there once they have said yes.')
  expect(said).not.toMatch(/child|parent|Paati|Kamala/iu)
  await told('Arjun', 'reads that it is out')
  await fitsLargeLetters(arjun)
  await arjun.taps('out.ask')
  await arjun.sees('out.asked')
  expect(await arjun.isThere('out.ask')).toBe(false)
  await arjun.taps('out.ask-admins')
  await arjun.sees('out.yes-ask-admins')
  await told('Arjun', 'is told what an admin sees')

  await paati.open(`${origin}/me`)
  await paati.taps('taken.open')
  await paati.sees('taken.asked')
  expect(await paati.says('taken.thing')).not.toContain('bus')
  await told('Kamala', 'sees that somebody asks')
  await fitsLargeLetters(paati)
  await paati.taps('taken.allow')
  // It stays where it was until the list is opened again, so nothing else comes under the finger.
  const isOver = `document.querySelector('[data-step="taken.allow"]')?.disabled && document.querySelectorAll('[data-step="taken.asked"]').length`
  await expect.poll(() => paati.tab.run(isOver), { timeout: 10_000 }).toBe(1)
  await expect.poll(async () => (await onlyDown(call, { kind: 'post', id })).mayReturn, { timeout: 10_000 }).toBe(true)
  await paati.open(`${origin}/me/taken-out`)
  await expect.poll(() => paati.tab.run('document.body.innerText'), { timeout: 10_000 }).toContain('nothing out')
  await arjun.open(`${origin}/posts/${id}`)
  await arjun.sees('out.may-return')
}, 120_000)

it('offers nothing on one’s own, and asks an admin only after a yes', async () => {
  const { origin, arjun, other: paati } = played()
  const { call, paati: paatis, circle } = family
  const id = await writes(call, 'The rain came early', [circle])
  await arjun.open(`${origin}/posts/${id}?in=${circle.id}`)
  await arjun.sees('thing.words')
  expect(await arjun.isThere('taking.runs')).toBe(false)
  must(await paatis('takeDown', { circleId: circle.id, what: { kind: 'post', id } } as never))
  must(await askForItBack(call, (await onlyDown(call, { kind: 'post', id })).id))
  await arjun.open(`${origin}/posts/${id}`)
  await arjun.taps('out.ask-admins')
  await arjun.taps('out.yes-ask-admins')
  expect(await arjun.says('out.admins')).toBe('Somebody will look at it.')
  await paati.open(`${origin}/posts/${id}?in=${circle.id}`)
  await expect
    .poll(() => paati.tab.run('document.body.innerText.includes("isn\'t open to you")'), { timeout: 10_000 })
    .toBe(true)
}, 120_000)
