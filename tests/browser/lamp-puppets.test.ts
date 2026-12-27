import { expect, it, vi } from 'vitest'
import { arjunStartsACircle, must } from '../support/people'
import { readsEverything } from './support/contrast'
import { asksAnswersListens } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

const played = playsWithTwoPhones('lamp puppets')

/** Who and what stands on the stage, whether all of it is inside, and how many of them move. */
const STAGE = `(() => {
  const stage = document.querySelector('[data-step="puppets.stage"] svg.show')
  const { left, right, width, height } = stage.getBoundingClientRect()
  const all = [...stage.querySelectorAll('.puppet, .thing')]
  return {
    people: stage.querySelectorAll('.puppet .body').length,
    things: stage.querySelectorAll('.thing .body').length,
    isLit: stage.querySelectorAll('.moon').length === 1,
    isInside: all.every((one) => {
      const box = one.getBoundingClientRect()
      return box.left >= left && box.right <= right
    }),
    isWhole: left >= 0 && right <= innerWidth && height < width,
    moving: stage.getAnimations({ subtree: true }).length,
  }
})()`

/** Where a child begins who comes in: how far their right hand is inside the stage, and whether anything moves. */
const COMES_IN = `(() => {
  const stage = document.querySelector('[data-step="puppets.stage"] svg.show')
  stage.classList.replace('vanish', 'enter')
  const puppet = stage.querySelector('.puppet')
  const steps = puppet.getAnimations()
  for (const step of steps) {
    step.pause()
    step.currentTime = 0
  }
  return { steps: steps.length, inside: puppet.getBoundingClientRect().right - stage.getBoundingClientRect().left }
})()`

it('Arjun sees Kuttima and the tooth as cut puppets in front of the lamp, and they stand still if his phone asks', async () => {
  const { origin, local, arjun, other: appa, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  await asksAnswersListens({ origin, arjun, appa, told: () => Promise.resolve() })
  const [thread] = must(await call('seeThreads', { circleId: circle.id })).items
  if (!thread) throw new Error('The question never arrived')
  const story = must(await call('seeThread', { threadId: thread.id })).turns.find(({ kind }) => kind === 'story')
  if (!story) throw new Error('Appa told nothing')
  const show = { turnId: story.id, status: 'approved' as const, keepScenes: [0, 1] }
  await expect.poll(async () => (await call('directShow', show)).ok, { timeout: 15_000 }).toBe(true)

  const asksFor = (value: string) =>
    arjun.tab.ask('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] })
  const opens = async () => {
    await arjun.open(`${origin}/threads/${thread.id}`)
    await arjun.taps('puppets.open')
    await arjun.sees('puppets.stage')
  }
  const there = { people: 1, things: 1, isLit: true, isInside: true, isWhole: true }

  await arjun.holds(360, 640)
  await asksFor('no-preference')
  await opens()
  // The child sways, and the tooth goes.
  expect(await arjun.tab.run(STAGE)).toEqual({ ...there, moving: 2 })
  // They look to the right, and would else come in backwards.
  const { steps, inside } = (await arjun.tab.run(COMES_IN)) as { steps: number; inside: number }
  expect(steps).toBe(1)
  expect(inside).toBeLessThanOrEqual(0)

  await asksFor('reduce')
  await opens()
  expect(await arjun.tab.run(STAGE)).toEqual({ ...there, moving: 0 })
  expect(await arjun.tab.run(COMES_IN)).toMatchObject({ steps: 0 })
  await told('Arjun', 'sees the puppets in front of the lamp')
  const { words, bad } = await readsEverything(arjun.tab, '[data-step="puppets.stage"]')
  expect(words).toContain('Made by AI, an early version')
  expect(bad).toEqual([])
}, 120_000)
