import { expect, it, vi } from 'vitest'
import { writeTo, writeToAll } from '../support/letters'
import { createMemory } from '../support/memories'
import { ARJUN, must } from '../support/people'
import { writes } from '../support/timelines'
import { arjunAndPaati, fitsLargeLetters, signsInWith } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

// Only this design names on home everything that is new.
vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-grey'
})

const played = playsWithTwoPhones('home-new')
const PATIENT = { timeout: 15_000 }
const NOTHING = 'Nothing new right now.'

it('Paati finds on home what has come, one thing at a time, and somebody without a circle can share', async () => {
  const play = played()
  const { origin, local, other: phone, told } = play
  const reads = () => phone.tab.run('document.body.innerText') as Promise<string>
  const goesHome = () => phone.tab.run(`document.querySelector('a[href="/"]').click()`)
  const address = () => phone.tab.run('location.pathname + location.search')

  // Somebody who belongs nowhere yet. Nothing is chosen for them.
  must(await local.browser()('signUp', { ...ARJUN, name: 'Meera', email: 'meera@example.com' }))
  await signsInWith(phone, origin, 'meera@example.com', ARJUN.password)
  expect(await phone.hasInSight('home.share')).toBe('all')
  await phone.taps('home.share')
  expect(await address()).toBe('/post')
  await phone.open(`${origin}/me`)
  await phone.taps('me.sign-out')

  const { call, circle, paati } = await arjunAndPaati(play)
  const her = must(await paati('seeProfile', {}))
  await expect.poll(reads, PATIENT).toContain(NOTHING)

  await writes(call, 'Rain in Chennai today', [circle])
  must(await createMemory(call, { title: 'The well', circleIds: [circle.id] }))
  must(await writeToAll(call, circle, 'We meet at Pongal'))
  must(await writeTo(call, circle, her, 'I got the job, and nobody knows it yet'))
  await phone.open(`${origin}/`)
  await phone.sees('home.new-letter')
  // The one that is only for her comes first, and nobody beside her reads what is in it.
  const first = await phone.says('home.new-letter')
  expect(first).toContain('A letter from Arjun')
  expect(first).toContain('Only for you')
  const all = await reads()
  for (const words of ['I got the job', 'We meet', 'Rain in', NOTHING]) expect(all).not.toContain(words)
  expect(await phone.isThere('home.new-post')).toBe(true)
  expect(await phone.isThere('home.new-memory')).toBe(true)
  await told('Kamala', 'sees at home what has come')

  // On a small phone the first thing and both buttons are there before she scrolls.
  await phone.holds(360, 640)
  for (const step of ['home.new-letter', 'home.ask', 'home.share']) expect(await phone.hasInSight(step)).toBe('all')
  await told('Kamala', 'has a small phone')
  await fitsLargeLetters(phone)

  await phone.taps('home.new-letter')
  await expect.poll(reads, PATIENT).toContain('I got the job')
  await goesHome()
  await phone.sees('home.new-letter')
  // It isn't new any more. The next one is there.
  await expect.poll(() => phone.says('home.new-letter'), PATIENT).toContain(circle.name)
  for (const [step, words] of [
    ['home.new-letter', 'We meet at Pongal'],
    ['home.new-memory', 'The well'],
    ['home.new-post', 'Rain in Chennai today'],
  ] as const) {
    await phone.open(`${origin}/`)
    await phone.taps(step)
    await expect.poll(reads, PATIENT).toContain(words)
  }
  await phone.open(`${origin}/`)
  await expect.poll(reads, PATIENT).toContain(NOTHING)
  await told('Kamala', 'has opened everything')
})
