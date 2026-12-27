import { expect, it } from 'vitest'
import { writeTo } from '../support/letters'
import { must } from '../support/people'
import { markSeen } from '../support/seen'
import { writes } from '../support/timelines'
import { fitsLargeLetters } from './support/family'
import { paatiAtHome } from './support/paati'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('home-new')
const PATIENT = { timeout: 15_000 }
const NOTHING = 'Nothing new right now.'

it('Paati finds the newest first on home, and beside a letter only for her nothing of what is in it', async () => {
  const play = played()
  const { origin, other: phone, told } = play
  const reads = () => phone.tab.run('document.body.innerText') as Promise<string>
  const newest = () => phone.tab.run(`document.querySelector('main [data-step^="home.new"]')?.dataset.step ?? null`)
  const { arjun, paati, circle, her } = await paatiAtHome(play)
  await expect.poll(reads, PATIENT).toContain(NOTHING)

  must(await writeTo(arjun, circle, her, 'I got the job, and nobody knows it yet'))
  await phone.open(`${origin}/`)
  // Nobody beside her reads what is in it.
  const first = await phone.says('home.new-letter')
  expect(first).toContain('A letter from Arjun')
  expect(first).toContain('Only for you')
  expect(await newest()).toBe('home.new-letter')
  // What comes later stands before it.
  const post = await writes(arjun, 'Rain in Chennai today', [circle])
  await phone.open(`${origin}/`)
  await phone.sees('home.new-post')
  expect(await newest()).toBe('home.new-post')
  expect(await phone.isThere('home.new-letter')).toBe(true)
  const all = await reads()
  for (const words of ['I got the job', 'Rain in', NOTHING]) expect(all).not.toContain(words)
  await told('Kamala', 'sees at home what has come')

  // On a small phone the first thing and both buttons are there before she scrolls.
  await phone.holds(360, 640)
  for (const step of ['home.new-post', 'home.ask', 'home.share']) expect(await phone.hasInSight(step)).toBe('all')
  await told('Kamala', 'has a small phone')
  await fitsLargeLetters(phone)

  await phone.taps('home.new-letter')
  await expect.poll(reads, PATIENT).toContain('I got the job')
  await phone.tab.run(`document.querySelector('a[href="/"]').click()`)
  // It isn't new any more. The other one is there.
  await phone.sees('home.new-post')
  await expect.poll(() => phone.isThere('home.new-letter'), PATIENT).toBe(false)
  must(await markSeen(paati, 'post', post))
  await phone.open(`${origin}/`)
  await expect.poll(reads, PATIENT).toContain(NOTHING)
  await told('Kamala', 'has opened everything')
})
