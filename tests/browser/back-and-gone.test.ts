import { expect, it } from 'vitest'
import { fitsLargeLetters } from './support/family'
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
