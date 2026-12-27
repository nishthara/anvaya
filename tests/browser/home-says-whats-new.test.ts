import { expect, it, vi } from 'vitest'
import { writeTo } from '../support/letters'
import { must } from '../support/people'
import { markSeen } from '../support/seen'
import { writes } from '../support/timelines'
import { fitsLargeLetters } from './support/family'
import { paatiAtHome } from './support/paati'
import { playsWithTwoPhones } from './support/two-phones'

// Only this design names on home everything that is new.
vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-grey'
})

const played = playsWithTwoPhones('home-new')
const PATIENT = { timeout: 15_000 }
const NOTHING = 'Nothing new right now.'

it('Paati finds a letter only for her first on home, until she has opened it', async () => {
  const play = played()
  const { origin, other: phone, told } = play
  const reads = () => phone.tab.run('document.body.innerText') as Promise<string>
  const { arjun, paati, circle, her } = await paatiAtHome(play)
  await expect.poll(reads, PATIENT).toContain(NOTHING)

  must(await writeTo(arjun, circle, her, 'I got the job, and nobody knows it yet'))
  // It came later, and still it isn't first.
  const post = await writes(arjun, 'Rain in Chennai today', [circle])
  await phone.open(`${origin}/`)
  // Nobody beside her reads what is in it.
  const first = await phone.says('home.new-letter')
  expect(first).toContain('A letter from Arjun')
  expect(first).toContain('Only for you')
  const all = await reads()
  for (const words of ['I got the job', 'Rain in', NOTHING]) expect(all).not.toContain(words)
  expect(await phone.isThere('home.new-post')).toBe(true)
  await told('Kamala', 'sees at home what has come')

  // On a small phone the first thing and both buttons are there before she scrolls.
  await phone.holds(360, 640)
  for (const step of ['home.new-letter', 'home.ask', 'home.share']) expect(await phone.hasInSight(step)).toBe('all')
  await told('Kamala', 'has a small phone')
  await fitsLargeLetters(phone)

  await phone.taps('home.new-letter')
  await expect.poll(reads, PATIENT).toContain('I got the job')
  await phone.tab.run(`document.querySelector('a[href="/"]').click()`)
  // It isn't new any more. The next one is there.
  await phone.sees('home.new-post')
  await expect.poll(() => phone.isThere('home.new-letter'), PATIENT).toBe(false)
  must(await markSeen(paati, 'post', post))
  await phone.open(`${origin}/`)
  await expect.poll(reads, PATIENT).toContain(NOTHING)
  await told('Kamala', 'has opened everything')
})
