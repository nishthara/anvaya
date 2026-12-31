import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Circle, HasReplies } from '@anvaya/shared'
import { newPerson, relativeIn, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { writeTo } from '../support/letters'
import { changeMemory, createMemory } from '../support/memories'
import { must } from '../support/people'
import { replies, under } from '../support/replies'
import { block, report } from '../support/safety'
import { childAtHome } from '../support/taken-down'
import { deletePost, seeCircleTimeline, seeTimeline, writes } from '../support/timelines'
import { createWorld } from '../support/world'
import type { World } from '../support/world'

/** Planning it takes the database longer than anything else on a timeline. */
const LONG = 'isThingNew'
let world: World
let arjun: Someone
let meera: Someone
let papa: Someone
let family: Circle
beforeEach(async () => {
  world = await createWorld()
  arjun = await newPerson(world, 'Arjun')
  family = must(await startAlone(arjun.call, 'Raman family'))
  meera = await relativeIn(world, family, 'Meera')
  papa = await relativeIn(world, family, 'Raman')
})
afterEach(() => {
  expect(world.problems).toEqual([])
})

/** What the database is asked about replies when a timeline opens, and who replied to what there. */
async function opens(on: World, { call }: Someone, circle: Circle | null) {
  const asked = vi.spyOn(on.db, 'query')
  const seen = must(await (circle ? seeCircleTimeline(call, circle) : seeTimeline(call)))
  await on.settle()
  const questions = asked.mock.calls.map(([sql]) => sql).filter((sql) => sql.includes('under_post'))
  asked.mockRestore()
  return {
    questions: questions.toSorted(),
    isLong: questions.some((sql) => sql.includes(LONG)),
    replied: seen.items.flatMap(({ id, lastReply }) => (lastReply ? [[id, lastReply.from.name]] : [])),
  }
}

it('a timeline asks the long question about replies only when there is one to find', async () => {
  const tree = await writes(arjun.call, 'The mango tree', [family])
  await writes(arjun.call, 'The gate', [family])
  for (const circle of [family, null]) {
    expect(await opens(world, meera, circle)).toMatchObject({ isLong: false, replied: [] })
  }
  await replies(world, papa, family, under('post', tree), 'I climbed it')
  for (const circle of [family, null]) {
    expect(await opens(world, meera, circle)).toMatchObject({ isLong: true, replied: [[tree, 'Raman']] })
  }
})

it('and about a letter only for those who have it', async () => {
  const letter = must(await writeTo(arjun.call, family, papa, 'The garden')).id
  await world.settle()
  await world.tick()
  const before = await opens(world, meera, family)
  await replies(world, papa, family, under('letter', letter), 'I climbed it')
  expect(await opens(world, meera, family)).toEqual(before)
  expect(await opens(world, arjun, family)).toMatchObject({ isLong: true, replied: [[letter, 'Raman']] })
})

/** Each hides from Meera what Raman says. The others still find it, or nobody does. */
const HIDDEN: Record<string, [hides: (id: string) => Promise<unknown>, isThereForOthers: boolean]> = {
  'by somebody she has blocked': [() => block(meera.call, papa), true],
  'that she has reported': [(id) => report(meera.call, { kind: 'post', id } as never, 'other'), true],
  'that was taken out': [(id) => arjun.call('takeOutPost', { circleId: family.id, postId: id }), false],
  'that was deleted': [(id) => deletePost(papa.call, id), false],
}
it.each(Object.entries(HIDDEN))(
  'the database is asked the same after a reply %s as when there is none',
  async (_what, [hides, isThereForOthers]) => {
    const tree = await writes(arjun.call, 'The mango tree', [family])
    const before = [await opens(world, meera, family), await opens(world, meera, null)]
    const said = await replies(world, papa, family, under('post', tree), 'I climbed it')
    expect(await opens(world, meera, family)).toMatchObject({ isLong: true, replied: [[tree, 'Raman']] })
    must((await hides(said)) as Awaited<ReturnType<typeof block>>)
    await world.settle()
    expect([await opens(world, meera, family), await opens(world, meera, null)]).toEqual(before)
    const left = isThereForOthers ? [[tree, 'Raman']] : []
    expect(await opens(world, arjun, family)).toMatchObject({ isLong: isThereForOthers, replied: left })
  },
)

it('and the same after one about a child whom they can’t see', async () => {
  const at = await childAtHome()
  const { arjun: father, meera: mother, suresh: uncle, circle, cousins, child } = at
  const steps = await writes(mother.call, 'Her first steps', [circle], { forChildId: child.id })
  const things = [{ kind: 'post', id: steps }]
  const spring = must(await createMemory(mother.call, { title: 'Spring', circleIds: [cousins.id], things })).id
  await at.world.settle()
  const to: HasReplies = under('memory', spring)
  const before = [await opens(at.world, uncle, cousins), await opens(at.world, uncle, null)]
  await replies(at.world, father, cousins, to, 'How she walks')
  expect([await opens(at.world, uncle, cousins), await opens(at.world, uncle, null)]).toEqual(before)
  expect(await opens(at.world, mother, cousins)).toMatchObject({ isLong: true, replied: [[spring, 'Arjun']] })
  // One that everybody finds is found beside it.
  must(await changeMemory(mother.call, spring, { title: 'Spring', things }))
  await replies(at.world, uncle, cousins, to, 'Nice garden')
  expect(await opens(at.world, uncle, cousins)).toMatchObject({ isLong: true, replied: [[spring, 'Suresh']] })
  expect(at.world.problems).toEqual([])
})
