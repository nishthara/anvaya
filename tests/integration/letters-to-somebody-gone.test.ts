import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { circlesInOrder } from '../../web/src/flows/home'
import { createPosting } from '../../web/src/flows/posting'
import { leaveCircle, startAlone } from '../support/circles'
import { circlesOf } from '../support/circles-at-home'
import { fakeMicrophone, fakeSound } from '../support/flows'
import { circleTimelineOf, has, letterWorld, seeLetters, timelineOf, twoWriters, writeTo } from '../support/letters'
import type { LetterWorld, Writers } from '../support/letters'
import { must } from '../support/people'
import { block } from '../support/safety'
import { createPost } from '../support/timelines'

vi.setConfig({ testTimeout: 60_000 })
let world: LetterWorld
let family: Writers
async function another() {
  world = await letterWorld('2027-01-10T06:00:00Z', { shareWaitMinutes: 10 })
  vi.useFakeTimers({ now: world.clock.now(), toFake: ['Date'] })
  family = await twoWriters(world)
}
beforeEach(another)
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
/** As text, with each id by its place, so that two worlds can be compared. */
function shown(state: unknown): string {
  const ids: string[] = []
  return JSON.stringify(state).replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/gu, (id) => {
    if (!ids.includes(id)) ids.push(id)
    return `#${String(ids.indexOf(id))}`
  })
}

const MOMENTS = ['before it is sent', 'before it lands', 'after it landed'] as const

/** All that its writer sees of three letters, from the first until long after the last landed. */
async function asItsWriterSeesIt(blocks?: (typeof MOMENTS)[number]): Promise<string[]> {
  const { arjun, meera, circle } = family
  const seen: string[] = []
  const looks = async (page?: object) => {
    const circles = await circlesOf(arjun.call)
    const letters = must(await seeLetters(arjun.call))
    seen.push(
      shown({ page, circles, letters, order: circlesInOrder(circles).map(({ name }) => name) }),
      shown([await circleTimelineOf(arjun.call, circle), await timelineOf(arjun.call)]),
    )
  }
  const passes = async (hours: number) => {
    world.clock.pass({ hours })
    vi.setSystemTime(world.clock.now())
    await world.settle()
  }
  const at = async (moment: (typeof MOMENTS)[number]) => {
    if (moment === blocks) must(await block(meera.call, arjun))
  }
  // What comes in the same moment has no order of its own.
  await passes(1)
  const cousins = must(await startAlone(arjun.call, 'Cousins'))
  const first = await writes()
  await first.send()
  await looks(first.now())
  await passes(100)
  must(await createPost(arjun.call, { circleIds: [cousins.id], text: 'Mangoes' }))
  await passes(1)
  await at('before it is sent')
  const next = await writes()
  await next.send()
  world.clock.pass({ minutes: 1 })
  must(await writeTo(arjun.call, circle, meera, 'By post', 'post'))
  await looks(next.now())
  await at('before it lands')
  await passes(100)
  await looks()
  await at('after it landed')
  await passes(100)
  await looks()
  first.close()
  next.close()
  return seen
}

it.each(MOMENTS)('looks the same to whoever wrote it, when its reader has blocked them %s', async (moment) => {
  const without = await asItsWriterSeesIt()
  expect(without.map((one) => one.includes('on_its_way'))).toContain(true)
  expect(without.at(-1)).not.toContain('on_its_way')
  await another()
  expect(await asItsWriterSeesIt(moment)).toEqual(without)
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
