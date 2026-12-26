import { expect, it } from 'vitest'
import { must } from '../support/people'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('going-out')

it('Arjun takes an invitation back and lets Paati run the circle too, and she takes him out of it', async () => {
  const play = played()
  const { origin, arjun, other: paati, told } = play
  const { call, circle, paati: paatiCall } = await arjunAndPaati(play)
  const me = must(await call('seeProfile', {}))
  // Arjun is the only one who runs it, so he can't leave.
  await paati.open(`${origin}/circles/${circle.id}/care`)
  await paati.sees('care.leave')
  expect(await paati.isThere('care.person')).toBe(false)
  await told('Kamala', 'could only leave')
  const suresh = { kind: 'new' as const, name: 'Suresh', callName: 'Suresh', language: 'en-IN' as const }
  must(await call('invite', { circleId: circle.id, who: suresh }))
  await arjun.open(`${origin}/circles/${circle.id}`)
  await arjun.taps('care.open')
  await arjun.sees('care.only-one')
  expect(await arjun.isThere('care.leave')).toBe(false)
  await told('Arjun', 'looks after the circle')
  await fitsLargeLetters(arjun)
  await arjun.taps('care.take-back')
  await arjun.sees('care.taken-back')
  expect(must(await call('seeInvitations', { circleId: circle.id })).items).toEqual([])
  await arjun.taps('care.without-children')
  await told('Arjun', 'reads what a circle without children means')
  await arjun.taps('care.yes-without-children')
  await arjun.sees('care.children-out')
  await arjun.taps('care.let-run')
  await told('Arjun', 'reads what it means to let Kamala run it')
  await arjun.taps('care.yes-let-run')
  await arjun.sees('care.done')
  await arjun.sees('care.leave')

  await arjun.open(`${origin}/circles/${circle.id}`)
  await arjun.sees('care.open')
  await paati.open(`${origin}/circles/${circle.id}/care`)
  // Of Appa and Arjun, whoever stands first: Arjun started it.
  const names = () => paati.tab.run(`document.querySelector('[data-step="care.take-out"]').innerText`)
  await paati.sees('care.person')
  expect(await names()).toContain('Arjun')
  await paati.taps('care.take-out')
  await told('Kamala', 'is asked whether to take Arjun out')
  await paati.taps('care.yes-take-out')
  await paati.sees('care.done')
  const people = must(await paatiCall('seeCircle', { circleId: circle.id })).members.map(({ id }) => id)
  expect(people).not.toContain(me.id)

  // His open page empties by itself.
  await expect.poll(() => arjun.isThere('care.open'), { timeout: 15_000 }).toBe(false)
  await told('Arjun', 'sees nothing of the circle any more')
  expect(await call('seeCircle', { circleId: circle.id })).toMatchObject({ ok: false, error: 'not_found' })
}, 180_000)
