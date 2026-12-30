import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Circle } from '@anvaya/shared'
import { newPerson, relativeIn, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { removeLetter, writeTo, writeToAll } from '../support/letters'
import { createMemory, put, seeMemory } from '../support/memories'
import { must } from '../support/people'
import { block, report } from '../support/safety'
import { childAtHome } from '../support/taken-down'
import { deletePost, seeCircleTimeline, seeTimeline, writes } from '../support/timelines'
import { createWorld } from '../support/world'
import type { World } from '../support/world'

const READS = {
  posts: 'from post join person author',
  letters: 'from letter where letter.id = any',
  memories: 'from memory join person owner',
}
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

/** Which of them the database is asked for meanwhile, each time it is. */
async function readsIn(on: World, looks: () => Promise<unknown>): Promise<string[]> {
  await on.settle()
  const asked = vi.spyOn(on.db, 'query')
  await looks()
  await on.settle()
  const questions = asked.mock.calls.map(([sql]) => sql)
  asked.mockRestore()
  return questions.flatMap((sql) => Object.entries(READS).flatMap(([what, part]) => (sql.includes(part) ? [what] : [])))
}
const opens = async (on: World, { call }: Someone, circle: Circle) => [
  (await readsIn(on, async () => must(await seeCircleTimeline(call, circle)))).toSorted(),
  (await readsIn(on, async () => must(await seeTimeline(call)))).toSorted(),
]
const bothTimes = (...what: string[]) => [what, what]

it('a timeline asks only for the kinds of things that are on it', async () => {
  expect(await opens(world, meera, family)).toEqual(bothTimes())
  const tree = await writes(arjun.call, 'The mango tree', [family])
  expect(await opens(world, meera, family)).toEqual(bothTimes('posts'))
  must(await writeToAll(arjun.call, family, 'Dear all'))
  expect(await opens(world, meera, family)).toEqual(bothTimes('letters', 'posts'))
  must(await createMemory(arjun.call, { title: 'Summer', things: [put('post', tree)], circleIds: [family.id] }))
  expect(await opens(world, meera, family)).toEqual(bothTimes('letters', 'memories', 'posts'))
})

/** Something that Raman shares, and how it is hidden from Meera then. */
const post = () => writes(papa.call, 'The gate', [family])
const letter = async () => must(await writeToAll(papa.call, family, 'Dear all')).id
const memory = async () => must(await createMemory(papa.call, { title: 'Spring', circleIds: [family.id] })).id
type Hides = (id: string) => Promise<{ ok: boolean }>
const HIDDEN: Record<string, [shares: () => Promise<string>, hides: Hides]> = {
  'a post by somebody she has blocked': [post, () => block(meera.call, papa)],
  'a post that she has reported': [post, (id) => report(meera.call, { kind: 'post', id })],
  'a post that was deleted': [post, (id) => deletePost(papa.call, id)],
  'a letter by somebody she has blocked': [letter, () => block(meera.call, papa)],
  'a letter that she removed': [letter, (id) => removeLetter(meera.call, id)],
  'a memory by somebody she has blocked': [memory, () => block(meera.call, papa)],
}
it.each(Object.entries(HIDDEN))(
  'with %s the database is asked the same as without it',
  async (_what, [shares, hides]) => {
    const before = await opens(world, meera, family)
    const id = await shares()
    expect(await opens(world, meera, family)).not.toEqual(before)
    expect((await hides(id)).ok).toBe(true)
    expect(await opens(world, meera, family)).toEqual(before)
  },
)

it('and the same with a letter to somebody else, or one that is on its way', async () => {
  const before = await opens(world, meera, family)
  must(await writeTo(arjun.call, family, papa, 'Dear Papa'))
  must(await writeTo(arjun.call, family, meera, 'Later', { at: new Date(Date.now() + 86_400_000 * 30).toISOString() }))
  expect(await opens(world, meera, family)).toEqual(before)
  expect(await opens(world, papa, family)).toEqual(bothTimes('letters'))
})

it('a memory that holds something about a child asks the same as an empty one, to somebody who can’t see the child', async () => {
  const at = await childAtHome()
  const { meera: mother, suresh: uncle, circle, cousins, child } = at
  const steps = await writes(mother.call, 'Her first steps', [circle], { forChildId: child.id })
  const make = async (things: object[]) =>
    must(await createMemory(mother.call, { title: 'Spring', circleIds: [cousins.id], things })).id
  const [empty, full] = [await make([]), await make([put('post', steps)])]
  const looksAt = (who: Someone, id: string) => readsIn(at.world, async () => must(await seeMemory(who.call, id)))
  expect(await looksAt(uncle, full)).toEqual(await looksAt(uncle, empty))
  expect(await looksAt(uncle, empty)).toEqual(['memories'])
  expect(await looksAt(mother, full)).toEqual(['memories', 'posts'])
  expect(at.world.problems).toEqual([])
})
