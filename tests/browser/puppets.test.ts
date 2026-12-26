import { expect, it } from 'vitest'
import { createChild } from '../support/children'
import { arjunStartsACircle, must } from '../support/people'
import { fitsLargeLetters } from './support/family'
import { asksAnswersListens } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('puppets')

it('Arjun looks at the puppets of a story, takes a scene out, and then they stand beside it', async () => {
  const { origin, local, arjun, other: appa, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  const child = must(await createChild(call, circle))
  await asksAnswersListens({ origin, arjun, appa, told: () => Promise.resolve() })
  const [thread] = must(await call('seeThreads', { circleId: circle.id })).items
  if (!thread) throw new Error('The question never arrived')
  const story = must(await call('seeThread', { threadId: thread.id })).turns.find(({ kind }) => kind === 'story')
  if (!story) throw new Error('Appa told nothing')
  const show = async () => must(await call('seeShow', { turnId: story.id }))
  await expect.poll(async () => (await show()).status, { timeout: 15_000 }).toBe('preview')

  // The page for a shelf says first that nobody has looked at them.
  await arjun.open(`${origin}/children/${child.id}/stories/${story.id}`)
  await arjun.sees('puppets.first')
  await told('Arjun', 'is told about the puppets before the shelf')

  await arjun.open(`${origin}/threads/${thread.id}`)
  await arjun.sees('puppets.open')
  expect(await arjun.isThere('puppets.stage')).toBe(false)
  await arjun.taps('puppets.open')
  await arjun.sees('puppets.take-out')
  await told('Arjun', 'looks at every scene')
  await fitsLargeLetters(arjun)
  await arjun.taps('puppets.take-out')
  await arjun.sees('puppets.put-back')
  expect((await show()).status).toBe('preview')
  await arjun.taps('puppets.yes')
  await arjun.sees('puppets.shown')
  await arjun.sees('puppets.stage')
  await told('Arjun', 'has said yes, and sees them beside the story')
  expect(await show()).toMatchObject({ status: 'approved', scenes: [{ kept: false }, { kept: true }] })

  await arjun.taps('puppets.no')
  await expect.poll(async () => (await show()).status).toBe('off')
  await expect.poll(() => arjun.isThere('puppets.stage')).toBe(false)

  // Shown again, they are as they were.
  await arjun.taps('puppets.yes')
  await arjun.sees('puppets.stage')
  await told('Arjun', 'shows them again')
  expect(await show()).toMatchObject({ status: 'approved', scenes: [{ kept: false }, { kept: true }] })
}, 180_000)
