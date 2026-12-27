import { expect, it, vi } from 'vitest'
import { joins } from '../support/invitations'
import { arjunStartsACircle, must, PAATI, PAATI_LOGIN } from '../support/people'
import { fitsLargeLetters } from './support/family'
import { signsIn } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

// Only grey asks for an email so far.
vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-grey'
})

const played = playsWithTwoPhones('invited-by-email')
const WAITS = { timeout: 10_000 }

it('Arjun invites Kamala by email, and Appa with a link or an email', async () => {
  const { origin, local, arjun, other: kamala, told, printed } = played()
  const { circle } = await arjunStartsACircle(local)
  const text = async () => String(await arjun.tab.run('document.querySelector("main").innerText'))
  const page = `${origin}/circles/${circle.id}/invite`
  await signsIn({ origin, arjun })

  await arjun.open(page)
  await arjun.types('invite.name', PAATI.name)
  await arjun.types('invite.email', PAATI_LOGIN.email)
  await told('Arjun', 'invites Kamala by email')
  await fitsLargeLetters(arjun)
  await arjun.taps('invite.go')
  await arjun.sees('invite.emailed')
  await expect.poll(text, WAITS).toMatch(/on its way/i)
  expect(await text()).not.toMatch(/now send it/i)
  expect(await arjun.isThere('invite.link')).toBe(false)
  await told('Arjun', 'knows that it is on its way')

  const links = () => printed().match(/\/join#[\w-]+/g) ?? []
  await expect.poll(() => links().length, WAITS).toBe(1)
  await kamala.open(`${origin}${String(links()[0])}`)
  await kamala.types('join.password', PAATI_LOGIN.password)
  expect(await kamala.isThere('join.email')).toBe(false)
  await kamala.taps('join.go')
  await kamala.sees('me.open')

  await arjun.open(page)
  await arjun.taps('invite.their-place')
  await arjun.sees('invite.email')
  expect(await arjun.isThere('invite.name')).toBe(false)
  await told('Arjun', 'invites Appa to his place')
  await arjun.taps('invite.go')
  expect(await arjun.reads('invite.link')).toContain('/join#')

  await arjun.open(page)
  await arjun.types('invite.name', 'Meera')
  await arjun.taps('invite.their-place')
  await arjun.taps('invite.their-place')
  expect(await arjun.reads('invite.name')).toBe('Meera')
  await arjun.taps('invite.their-place')
  await arjun.types('invite.email', 'appa@example.com')
  await arjun.taps('invite.go')
  await arjun.sees('invite.emailed')
  await expect.poll(() => links().length, WAITS).toBe(2)

  // A typing mistake.
  await arjun.open(page)
  await arjun.types('invite.name', 'Meera')
  await arjun.types('invite.email', 'mera@example.com')
  await arjun.taps('invite.go')
  expect(await arjun.says('invite.address')).toBe('mera@example.com')
  await told('Arjun', 'sees that the address is wrong')
  await fitsLargeLetters(arjun)
  await expect.poll(() => links().length, WAITS).toBe(3)
  const wrong = `${origin}${String(links()[2])}`
  const shows = () => kamala.tab.run('document.body.innerText')
  await kamala.open(wrong)
  await expect.poll(shows, WAITS).toContain('Arjun invites you')
  await arjun.taps('invite.take-back')
  await arjun.sees('invite.yes-take-back')
  await told('Arjun', 'is asked once')
  await fitsLargeLetters(arjun)
  await arjun.taps('invite.yes-take-back')
  await arjun.sees('invite.taken-back')
  await told('Arjun', 'has taken it back')
  await kamala.open(`${origin}/`)
  await kamala.open(wrong)
  await expect.poll(shows, WAITS).toContain('This invitation is closed')

  // Meera joins before Arjun takes hers back.
  await arjun.open(page)
  await arjun.types('invite.name', 'Meera')
  await arjun.types('invite.email', 'meera@example.com')
  await arjun.taps('invite.go')
  await arjun.sees('invite.emailed')
  await expect.poll(() => links().length, WAITS).toBe(4)
  const token = String(links()[3]).split('#')[1] ?? ''
  must(await joins(local.browser(), token, { password: PAATI_LOGIN.password }))
  await arjun.taps('invite.take-back')
  await arjun.taps('invite.yes-take-back')
  expect(await arjun.says('invite.not-taken-back')).toContain('closed already')
  expect(await arjun.isThere('invite.taken-back')).toBe(false)
  await told('Arjun', 'learns that somebody may have joined')
  await fitsLargeLetters(arjun)
  await arjun.taps('invite.look-after')
  await expect.poll(text, WAITS).toContain('Meera')
}, 120_000)
