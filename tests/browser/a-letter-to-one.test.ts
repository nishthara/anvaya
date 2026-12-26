import { expect, it } from 'vitest'
import { createChild } from '../support/children'
import { setRole } from '../support/circles'
import { APPA_LOGIN, appaIn, must } from '../support/people'
import { linkTokenIn } from '../support/browser'
import { joins } from '../support/invitations'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('letter-to-one')

it('Arjun writes Paati a letter that only Paati reads, and is asked who somebody new is', async () => {
  const play = played()
  const { origin, local, arjun, other: paati, told } = play
  const { call, circle, paati: paatiCall } = await arjunAndPaati(play)
  const her = must(await paatiCall('seeProfile', {}))
  const child = must(await createChild(call, circle))
  const words = () => arjun.tab.run('document.body.innerText')
  const presses = (step: string, name: string) =>
    arjun.tab.run(
      `[...document.querySelectorAll('[data-step="${step}"]')].find((one) => one.innerText.includes('${name}')).click()`,
    )

  // From Paati herself, so nobody has to be chosen.
  await arjun.open(`${origin}/circles/${circle.id}`)
  await arjun.sees('circle.person')
  await presses('circle.person', 'Paati')
  await arjun.taps('post.open-to-one')
  await arjun.sees('post.only')
  expect(await arjun.says('post.only')).toBe('Only Paati can open it. Nobody else learns of it.')
  await arjun.taps('post.way-write')
  await arjun.types('post.words', 'Happy birthday, Paati')
  expect(await arjun.says('post.send')).toBe('Send it to Paati')
  expect(await arjun.isThere('post.happened')).toBe(false)
  expect(await words()).toContain("Appa hasn't joined yet, and can't open letters. You can ask Appa something")
  await told('Arjun', 'writes only to Paati')
  await fitsLargeLetters(arjun)
  await arjun.taps('post.send')
  if (await arjun.isThere('post.agree')) await arjun.taps('post.agree')
  await arjun.sees('post.done')
  await expect.poll(words, { timeout: 15_000 }).toContain('Paati has it')
  expect(await words()).not.toContain(circle.name)
  await told('Arjun', 'learns that she has it')
  await paati.open(`${origin}/me/timeline`)
  await expect.poll(() => paati.tab.run('document.body.innerText')).toContain('Happy birthday, Paati')
  // Not in the circle, for either of them.
  await arjun.open(`${origin}/circles/${circle.id}`)
  await arjun.sees('post.open')
  expect(await words()).not.toContain('Happy birthday')

  // For a child it waits its ten minutes.
  await arjun.open(`${origin}/post?circle=${circle.id}&person=${her.id}&child=${child.id}`)
  await arjun.taps('post.way-write')
  await arjun.types('post.words', 'A drawing for you')
  await arjun.taps('post.send')
  await arjun.sees('calm.opens')
  await told('Arjun', 'can still stop what is for a child')

  // Paati lets Appa in, to the place that was kept. So Arjun has to say whether it is him.
  must(await setRole(call, circle, her.id, 'core'))
  const who = { kind: 'already_here', personId: appaIn(circle) } as const
  const { linkUrl } = must(await paatiCall('invite', { circleId: circle.id, who }))
  must(await joins(local.browser(), linkTokenIn(linkUrl ?? ''), APPA_LOGIN))
  await arjun.open(`${origin}/post?circle=${circle.id}`)
  await arjun.taps('post.to-one')
  await presses('post.reader', 'Appa')
  await arjun.sees('post.is-them')
  expect(await words()).toContain("Appa gets it once you have said that it's really them.")
  await fitsLargeLetters(arjun)
  await arjun.taps('post.way-write')
  await arjun.types('post.words', 'Welcome, Appa')
  await arjun.taps('post.send')
  await arjun.sees('post.done')
  expect(await words()).toContain('On its way to Appa')
  await told('Arjun', 'is asked who has joined')
  await arjun.taps('post.is-them')
  await expect.poll(words, { timeout: 15_000 }).toContain('Appa has it')
}, 180_000)
