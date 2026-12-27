import { expect, it } from 'vitest'
import { ask, must, QUESTION } from '../support/people'
import { deletePost, writes } from '../support/timelines'
import { writeTo } from '../support/letters'
import { fitsLargeLetters } from './support/family'
import { paatiAtHome } from './support/paati'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('everything-new')
const PATIENT = { timeout: 30_000 }

it('Paati finds a question again after much has come, and nothing moves while she looks', async () => {
  const play = played()
  const { origin, other: phone, told } = play
  const { arjun, circle, her } = await paatiAtHome(play)
  const run = (code: string) => phone.tab.run(code)
  const reads = () => run('document.body.innerText') as Promise<string>
  const where = () => run('location.pathname')
  const linesAt = () =>
    run(
      `[...document.querySelectorAll('main .lines a')].map((one) => Math.round(one.getBoundingClientRect().top + scrollY))`,
    )

  must(await ask(arjun, { circleId: circle.id, tellerId: her.id, question: QUESTION, withoutJoining: false }))
  must(await writeTo(arjun, circle, her, 'I got the job, and nobody knows it yet'))
  const posts: string[] = []
  for (let day = 1; day <= 21; day += 1) posts.push(await writes(arjun, `Day ${String(day)}`, [circle]))
  await phone.open(`${origin}/`)
  await phone.sees('home.new-post')
  expect(await phone.isThere('home.new-question')).toBe(false)
  expect(await phone.says('home.more')).toBe('See everything new')
  await phone.taps('home.more')
  await phone.sees('home.new-post')
  expect(await where()).toBe('/new')
  expect(await run('document.querySelector("h1").innerText')).toBe('Everything new')
  await told('Kamala', 'sees everything new')
  await fitsLargeLetters(phone)

  await phone.taps('circle.older')
  await phone.sees('home.new-question')
  // The oldest is the last one.
  expect(await run(`[...document.querySelectorAll('main .lines a')].at(-1).dataset.step`)).toBe('home.new-question')
  expect(await phone.says('home.new-letter')).toContain('Only for you')
  for (const words of ['I got the job', 'Day 1', QUESTION.text]) expect(await reads()).not.toContain(words)
  await told('Kamala', 'finds the question that waits')

  // One more comes, and Arjun takes one away. Every other line keeps its place.
  const before = await linesAt()
  await writes(arjun, 'And one more', [circle])
  must(await deletePost(arjun, posts[10] ?? ''))
  await phone.sees('home.show-new')
  await expect.poll(() => run(`document.querySelectorAll('main .lines .its-place').length`), PATIENT).toBe(1)
  expect(await linesAt()).toEqual(before)
  await phone.taps('home.show-new')
  await expect.poll(() => phone.isThere('home.show-new')).toBe(false)
  expect(await run('[scrollY, document.activeElement.localName].join()')).toBe('0,h1')

  // The letter leads back here, and has gone from here.
  await phone.taps('home.new-letter')
  await expect.poll(reads, PATIENT).toContain('I got the job')
  await phone.taps('go.back')
  await expect.poll(where).toBe('/new')
  await phone.sees('home.new-post')
  expect(await phone.isThere('home.new-letter')).toBe(false)
  await phone.taps('circle.older')
  await phone.taps('home.new-question')
  await phone.sees('answer.question')
  await told('Kamala', 'can answer it')
}, 180_000)
