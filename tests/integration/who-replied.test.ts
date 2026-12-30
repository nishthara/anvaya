import { expect, it } from 'vitest'
import type { Entry as TimelineEntry } from '@anvaya/shared'
import { sharedIn } from '../../web/src/flows/whats-new'
import { wordsFrom } from '../../web/src/flows/words'
import { en } from '../../web-grey/src/copy/en'
import { newLine } from '../../web-grey/src/whats-new'
import { newPerson, relativeIn, startAlone } from '../support/circles'
import { must } from '../support/people'
import { replies, under } from '../support/replies'
import { block, unblock } from '../support/safety'
import { markSeen } from '../support/seen'
import { seeCircleTimeline, writes } from '../support/timelines'
import { createWorld } from '../support/world'

const { words } = wordsFrom(en, null)

it('home says who said what is new, also when somebody else’s came after that', async () => {
  const world = await createWorld()
  const arjun = await newPerson(world, 'Arjun')
  const family = must(await startAlone(arjun.call, 'Raman family'))
  const meera = await relativeIn(world, family, 'Meera')
  const papa = await relativeIn(world, family, 'Raman')
  const tree = await writes(arjun.call, 'The mango tree', [family])
  const to = under('post', tree)
  await replies(world, meera, family, to, 'I climbed it')
  await replies(world, arjun, family, to, 'It is still there')
  const cardOf = async () => {
    const found = must(await seeCircleTimeline(arjun.call, family)).items.find(({ id }) => id === tree)
    return found as unknown as TimelineEntry
  }
  const says = async () => {
    const entry = await cardOf()
    const [one] = sharedIn([entry])
    return one && newLine(one, { me: arjun.id, members: family.members }, words)
  }
  expect(await says()).toMatchObject({
    title: 'Meera replied',
    to: `/posts/${tree}?replied=${family.id}`,
    where: 'Raman family',
  })
  must(await markSeen(arjun.call, 'post', tree))
  expect(await says()).toBeUndefined()
  // All is opened, so it is the last one.
  expect(await cardOf()).toMatchObject({ lastReply: { from: { name: 'Arjun' } } })

  must(await block(arjun.call, meera))
  await replies(world, meera, family, to, 'And fell')
  await replies(world, papa, family, to, 'I saw it')
  must(await markSeen(arjun.call, 'post', tree))
  must(await unblock(arjun.call, meera))
  expect(await says()).toMatchObject({ title: 'Meera replied' })
  expect(world.problems).toEqual([])
}, 90_000)
