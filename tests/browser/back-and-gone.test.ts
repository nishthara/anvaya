import { expect, it } from 'vitest'
import { createMemory } from '../support/memories'
import { ARJUN, must } from '../support/people'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('back-and-gone')

it('with the code on paper Kamala is home on a new phone, and later she closes her account for good', async () => {
  const { origin, arjun: old, other: phone, told } = played()
  await old.open(`${origin}/sign-up`)
  await old.tab.addPhone()
  await old.types('sign-up.name', 'Kamala')
  await old.taps('sign-up.with-passkey')
  const code = await old.reads('recovery.code')
  await old.taps('recovery.written-down')
  await old.open(`${origin}/me`)
  await old.sees('account.close')

  await phone.open(`${origin}/`)
  await phone.tab.addPhone()
  await phone.taps('come-back.open')
  await phone.sees('come-back.code')
  await told('Kamala', 'can type her code')
  await fitsLargeLetters(phone)
  await phone.types('come-back.code', 'not-this-one')
  await phone.taps('come-back.go')
  await expect.poll(() => phone.says('come-back.trouble')).toContain("That code isn't right")
  await phone.open(`${origin}/come-back`)
  await phone.types('come-back.code', code)
  await phone.taps('come-back.go')
  await phone.sees('recovery.code')
  expect(await phone.reads('recovery.code')).not.toBe(code)
  await told('Kamala', 'gets the next code, once')
  await phone.taps('recovery.written-down')
  await phone.open(`${origin}/me`)
  await phone.sees('account.close')

  // Whoever has the old phone is signed out.
  await old.open(`${origin}/me`)
  await old.sees('come-back.open')

  await phone.taps('account.close')
  await phone.sees('account.yes-close')
  expect(await phone.isThere('account.password')).toBe(false)
  await told('Kamala', 'reads all that goes')
  await fitsLargeLetters(phone)
  await phone.taps('account.yes-close')
  await phone.sees('account.closed')
  await told('Kamala', 'has closed her account')
  await phone.open(`${origin}/me`)
  await phone.sees('come-back.open')
}, 180_000)

it('Arjun deletes a memory, and can close his account only once somebody else runs the circle', async () => {
  const play = played()
  const { origin, arjun, told } = play
  const { call, circle, paati } = await arjunAndPaati(play)
  const beach = must(await createMemory(call, { title: 'The secret beach', circleIds: [circle.id] }))
  await arjun.open(`${origin}/memories/${beach.id}`)
  await arjun.taps('thing.take-away')
  await told('Arjun', 'is asked whether to delete a memory')
  await arjun.taps('thing.yes-take-away')
  await arjun.sees('thing.gone')
  expect(await paati('seeMemory', { memoryId: beach.id })).toMatchObject({ ok: false, error: 'not_found' })

  await arjun.open(`${origin}/me/close`)
  expect(await arjun.says('account.nobody-else')).toContain(circle.name)
  expect(await arjun.isThere('account.yes-close')).toBe(false)
  await told('Arjun', 'hears that nobody else runs the circle')
  const { id: personId } = must(await paati('seeProfile', {}))
  must(await call('changeMember', { circleId: circle.id, personId, role: 'core' }))

  await arjun.open(`${origin}/me/close`)
  await arjun.types('account.password', 'not-his-password')
  await arjun.taps('account.yes-close')
  await expect.poll(() => arjun.says('account.trouble')).toContain('Nothing has been closed')
  await told('Arjun', 'hears that his password is wrong')
  must(await call('seeProfile', {}))

  await arjun.open(`${origin}/me/close`)
  await arjun.types('account.password', ARJUN.password)
  await arjun.taps('account.yes-close')
  await arjun.sees('account.closed')
  await told('Arjun', 'has closed his account')
  expect(await call('seeProfile', {})).toMatchObject({ ok: false, error: 'sign_in_required' })
  const { email, password } = ARJUN
  expect(await call('signIn', { email, password })).toMatchObject({ ok: false, error: 'wrong_credentials' })
  must(await paati('seeCircle', { circleId: circle.id }))
}, 180_000)
