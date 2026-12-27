import type { Circle } from '@anvaya/shared'
import { beforeEach, expect, it } from 'vitest'
import { loadHome } from '../../web/src/flows/home'
import { newPerson, relativeIn, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { asks } from '../support/conversations'
import { writeTo } from '../support/letters'
import { createMemory } from '../support/memories'
import { must } from '../support/people'
import { markSeen } from '../support/seen'
import { seeTimeline, writes } from '../support/timelines'
import { createWorld } from '../support/world'
import type { World } from '../support/world'

/** More than one request of a timeline can bring. */
const MANY = 52

let world: World
let arjun: Someone
let meera: Someone
let family: Circle
beforeEach(async () => {
  world = await createWorld()
  arjun = await newPerson(world, 'Arjun')
  family = must(await startAlone(arjun.call, 'Raman family'))
  meera = await relativeIn(world, family, 'Meera')
})
const unopened = async (paging = {}) => must(await seeTimeline(meera.call, { unopened: true, ...paging }))
const newAtHome = async () => must(await loadHome(meera.call)).whatsNew

it('lists only the posts, letters and memories that they haven’t opened, a page at a time', async () => {
  const letter = must(await writeTo(arjun.call, family, meera, 'Only for you')).id
  const post = await writes(arjun.call, 'The beach', [family])
  const memory = must(await createMemory(arjun.call, { title: 'The well', circleIds: [family.id] })).id
  // What is their own was never new, and what was said is in the news.
  await writes(meera.call, 'My own', [family])
  await asks(arjun, family, meera, 'What did you play?')
  expect((await unopened()).items.map(({ id }) => id)).toEqual([memory, post, letter])

  const { items, next } = await unopened({ limit: 2 })
  expect(items.map(({ id }) => id)).toEqual([memory, post])
  expect((await unopened({ limit: 2, before: next })).items.map(({ id }) => id)).toEqual([letter])
  // A place in one list isn't a place in the other.
  expect(await seeTimeline(meera.call, { before: next ?? '' })).toEqual({ ok: false, error: 'invalid_request' })

  must(await markSeen(meera.call, 'post', post))
  expect((await unopened()).items.map(({ id }) => id)).toEqual([memory, letter])
})

it('a big family reads that nothing is new when nothing is, and an old letter is never forgotten', async () => {
  const letter = must(await writeTo(arjun.call, family, meera, 'Only for you')).id
  for (let n = 0; n < MANY; n += 1) {
    must(await markSeen(meera.call, 'post', await writes(arjun.call, `Day ${String(n)}`, [family])))
  }
  expect(await newAtHome()).toMatchObject({ first: { key: letter }, others: [], isNothing: false })
  must(await markSeen(meera.call, 'letter', letter))
  expect(await newAtHome()).toEqual({ first: null, all: [], others: [], isMore: false, isNothing: true })
}, 60_000)
