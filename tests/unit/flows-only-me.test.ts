import { expect, it } from 'vitest'
import type { CircleId, PersonId } from '@anvaya/shared'
import { isReadyToPost } from '../../web/src/flows/posting-state'
import { no, yes } from '../support/flows'
import { list, posting } from '../support/one-reader'

const [HOME, COUSINS] = ['home', 'cousins'] as CircleId[] as [CircleId, CircleId]
const NOW = { is: 'now' }
const kept = { createPost: yes({ id: 'p1', circles: [] }) }
const written = (backend: Awaited<ReturnType<typeof posting>>['backend']) =>
  backend.asked.filter(({ name }) => name === 'createPost').map(({ input }) => input)

it('nothing is chosen before they choose, and without a choice nothing goes', async () => {
  const { flow, now, sent, posted } = await posting(kept, {})
  expect(now()).toMatchObject({ chosen: [], onlyMe: false })
  flow.write('The rain')
  expect(isReadyToPost(now())).toBe(false)
  await flow.send()
  expect([posted(), sent()]).toEqual([0, []])
  const alone = await posting({ ...kept, seeCircles: list([{ id: 'home', name: 'Home', members: [] }]) }, {})
  expect(alone.now()).toMatchObject({ chosen: [], onlyMe: false })
})

it('only for themselves goes to no circle, and says so once it is there', async () => {
  const { flow, backend, now, sent } = await posting(kept)
  expect(now().chosen).toEqual([HOME])
  flow.keepForMe()
  expect(now()).toMatchObject({ onlyMe: true, chosen: [] })
  flow.write('The rain')
  flow.happenedIn({ year: 1996 })
  await flow.send()
  expect(written(backend)).toMatchObject([{ text: 'The rain', circleIds: [], happened: { year: 1996 } }])
  expect(sent()).toEqual([])
  // What they said or wrote goes to AI only when they ask for it.
  expect(backend.times('startLetterDraft')).toBe(0)
  expect(flow.now()).toMatchObject({ show: 'shared', things: [{ kind: 'post', id: 'p1', circleIds: [], waits: [] }] })
  flow.close()
})

it('a circle leaves it out, and it leaves out every circle, the one person and the day', async () => {
  const { flow, now } = await posting(kept)
  flow.keepForMe()
  flow.choose(COUSINS)
  expect(now()).toMatchObject({ onlyMe: false, chosen: [COUSINS] })
  flow.sendTo('one')
  flow.chooseReader('meera' as PersonId)
  flow.when({ is: 'day', day: '2027-01-01' })
  flow.keepForMe()
  expect(now()).toMatchObject({ onlyMe: true, chosen: [], to: 'everybody', reader: null, when: NOW })
  // Nothing but another choice of who sees it brings one of them back.
  flow.sendTo('one')
  flow.when({ is: 'slow_post' })
  expect(now()).toMatchObject({ onlyMe: true, chosen: [], to: 'everybody', when: NOW })
  flow.keepForMe()
  expect(now()).toMatchObject({ onlyMe: false, chosen: [] })
})

it('is chosen already for whoever comes from their own time, also with no circle at all', async () => {
  const { flow, now } = await posting(kept, { onlyMe: true })
  expect(now()).toMatchObject({ onlyMe: true, chosen: [] })
  flow.write('The rain')
  expect(isReadyToPost(now())).toBe(true)
  const both = await posting(kept, { onlyMe: true, circleId: 'home', personId: 'kamala' })
  expect(both.now()).toMatchObject({ onlyMe: true, chosen: [], to: 'everybody', reader: null })
  const alone = await posting({ ...kept, seeCircles: list([]) }, {})
  expect(alone.now()).toMatchObject({ circles: [], chosen: [], onlyMe: false })
  alone.flow.keepForMe()
  alone.flow.write('The rain')
  await alone.flow.send()
  expect(written(alone.backend)).toMatchObject([{ circleIds: [] }])
  alone.flow.close()
})

it('goes for their own child, and never asks for a yes to a circle', async () => {
  const child = { id: 'k', name: 'Kuttima', ageBand: '4-6' }
  const { flow, backend, now } = await posting({ ...kept, seeChildren: list([child]) }, { childId: 'k' })
  expect(now()).toMatchObject({ forChild: 'k', chosen: [], onlyMe: false })
  flow.keepForMe()
  flow.write('Her first tooth')
  await flow.send()
  expect(written(backend)).toMatchObject([{ circleIds: [], forChildId: 'k' }])
  expect(backend.times('allowChild')).toBe(0)
  flow.close()
})

it('after they signed in again it goes only as it was: not to a circle chosen since', async () => {
  const { flow, backend, now } = await posting({ createPost: no('sign_in_required') })
  flow.keepForMe()
  flow.write('The rain')
  await flow.send()
  expect(now()).toMatchObject({ trouble: 'signed_out', onlyMe: true })
  flow.choose(HOME)
  await flow.signedIn()
  expect(written(backend)).toHaveLength(1)
})

it('some circle has it as a letter already, so it can’t be only for themselves any more', async () => {
  const { flow, backend, now } = await posting({ seeChildren: list([]) }, { circleId: 'home' })
  flow.choose(COUSINS)
  flow.when({ is: 'slow_post' })
  flow.write('The rain')
  // Only the first one arrives.
  const answers = [backend.answers.sendLetter]
  Object.defineProperty(backend.answers, 'sendLetter', { get: () => answers.shift() ?? no('offline') })
  await flow.send()
  expect(now().sentTo).toEqual([HOME])
  flow.keepForMe()
  expect(now()).toMatchObject({ onlyMe: false, chosen: [HOME, COUSINS] })
})

it('waits for the year to be put right when that is still to come', async () => {
  const { flow, now, backend } = await posting(kept)
  flow.write('The rain')
  expect(isReadyToPost(now())).toBe(true)
  flow.happenedIn({ year: 9999 })
  expect(isReadyToPost(now())).toBe(false)
  await flow.send()
  expect(written(backend)).toEqual([])
  // A letter doesn't say when it happened.
  flow.when({ is: 'slow_post' })
  expect(isReadyToPost(now())).toBe(true)
  flow.when({ is: 'now' })
  flow.happenedIn({ year: 1962 })
  await flow.send()
  expect(written(backend)).toMatchObject([{ happened: { year: 1962 } }])
  flow.close()
})
