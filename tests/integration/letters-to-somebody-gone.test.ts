import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createPosting } from '../../web/src/flows/posting'
import { leaveCircle } from '../support/circles'
import { fakeMicrophone, fakeSound } from '../support/flows'
import { has, letterWorld, twoWriters } from '../support/letters'
import type { LetterWorld, Writers } from '../support/letters'
import { must } from '../support/people'
import { block } from '../support/safety'

vi.setConfig({ testTimeout: 60_000 })
let world: LetterWorld
let family: Writers
beforeEach(async () => {
  world = await letterWorld('2027-01-10T06:00:00Z', { shareWaitMinutes: 10 })
  vi.useFakeTimers({ now: world.clock.now(), toFake: ['Date'] })
  family = await twoWriters(world)
})
afterEach(() => {
  vi.useRealTimers()
})

async function writes() {
  const { arjun, meera, circle } = family
  const start = { circleId: circle.id, personId: meera.id }
  const put = () => Promise.resolve(true)
  const flow = createPosting({ call: arjun.call, put, listen: fakeMicrophone().listen, sound: fakeSound, start })
  await flow.open()
  flow.write('Only for you')
  return flow
}
const shown = (state: object) =>
  JSON.stringify(state, (key, value: unknown) => (/^(id|landsAt)$/u.test(key) ? undefined : value))

it('looks the same to whoever wrote it, when its reader has blocked them', async () => {
  const open = await writes()
  await open.send()
  const before = shown(open.now())
  const next = await writes()
  must(await block(family.meera.call, family.arjun))
  await next.send()
  expect(shown(next.now())).toBe(before)
  open.close()
  next.close()
})

it('goes to nobody when its reader has left meanwhile', async () => {
  const { arjun, meera, circle } = family
  const flow = await writes()
  must(await leaveCircle(meera.call, circle))
  await flow.send()
  expect(flow.now()).toMatchObject({ show: 'writing', words: 'Only for you', to: 'one' })
  await world.settle()
  expect((await has(arjun.call)).letters).toEqual([])
  flow.close()
})
