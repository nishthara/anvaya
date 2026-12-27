import { expect, it } from 'vitest'
import { createChild } from '../support/children'
import { setRole } from '../support/circles'
import { confirms } from '../support/parents'
import { APPA_LOGIN, appaIn, must } from '../support/people'
import { linkTokenIn } from '../support/browser'
import { joins } from '../support/invitations'
import { DOUBTFUL } from '../support/safety'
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
  // As she finds it herself, in the circle. Whoever looks on reads only who it is from.
  await paati.open(`${origin}/`)
  await paati.taps('circle.open')
  expect(await paati.says('circle.card')).toMatch(/A letter from Arjun[^]*Only for you/u)
  const hers = () => paati.tab.run('document.body.innerText')
  expect(await hers()).not.toContain('Happy birthday')
  await told('Kamala', 'finds a letter only for her in the circle')
  await fitsLargeLetters(paati)
  await paati.taps('circle.card')
  await expect.poll(hers, { timeout: 15_000 }).toContain('Happy birthday, Paati')
  await paati.taps('go.back')
  await paati.sees('circle.card')
  expect(await paati.tab.run('location.pathname')).toBe(`/circles/${circle.id}`)
  await arjun.open(`${origin}/circles/${circle.id}`)
  expect(await arjun.says('circle.card')).toMatch(/Your letter[^]*Only for Paati/u)
  expect(await words()).not.toContain('Happy birthday')
  await told('Arjun', 'has it there too')

  // For a child it goes once Paati has said whose child it is.
  await arjun.open(`${origin}/post?circle=${circle.id}&person=${her.id}&child=${child.id}`)
  await arjun.taps('post.way-write')
  await arjun.types('post.words', 'A drawing for you')
  await arjun.taps('post.send')
  await arjun.sees('child.whose')
  expect(await words()).toContain('once two people have said whose child this is')
  expect(await arjun.isThere('post.allow-child')).toBe(false)
  await fitsLargeLetters(arjun)
  await told('Arjun', 'reads why nothing goes to Paati for the child yet')
  await confirms(call, child.id, circle, paatiCall)
  // And it waits its ten minutes.
  await arjun.taps('post.send')
  await arjun.sees('calm.opens')
  await told('Arjun', 'can still stop what is for a child')

  // What is held goes nowhere, and says so.
  await arjun.open(`${origin}/post?circle=${circle.id}&person=${her.id}`)
  await arjun.taps('post.way-write')
  await arjun.types('post.words', DOUBTFUL)
  await arjun.taps('post.when-day')
  const inThreeDays = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10)
  await arjun.tab.run(`(() => {
    const field = document.querySelector('[data-step="post.day"]')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, '${inThreeDays}')
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await arjun.taps('post.send')
  await arjun.sees('post.done')
  await expect.poll(words, { timeout: 15_000 }).toContain('This stays with you')
  for (const wrong of ['On its way', 'It comes on', 'Paati has it']) expect(await words()).not.toContain(wrong)
  await told('Arjun', 'learns that it is held')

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
  expect(await words()).toContain('For Appa')
  expect(await words()).not.toContain('On its way')
  await told('Arjun', 'is asked who has joined')
  // A slip of the finger.
  await arjun.taps('post.not-them')
  await arjun.sees('post.not-to-them')
  expect(await words()).toContain("Appa didn't get it")
  await told('Arjun', 'said no by mistake')
  await arjun.taps('post.is-them')
  await expect.poll(words, { timeout: 15_000 }).toContain('Appa has it')
}, 180_000)
