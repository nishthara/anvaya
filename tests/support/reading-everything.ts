import { expect } from 'vitest'
import { createChild } from './children'
import type { Someone } from './circles'
import type { Family } from './family'
import { allowAi, showsPage, startDraft } from './letter-drafts'
import { writeToAll } from './letters'
import { createMemory } from './memories'
import { must } from './people'
import { askFor } from './readings'
import { replies, under } from './replies'
import { answerTo, expectNowhere, isForAdmins, REQUESTS } from './requests'
import { askForItBack, onlyDown } from './taken-down'
import { writes } from './timelines'
import type { World } from './world'

/** One of everything that a family has, by the name its id has in an address. */
export async function idsIn(world: World, family: Family) {
  const { arjun, meera, circle, threadId, storyId, postId, pictureId } = family
  await allowAi(arjun)
  // Only in this circle, also when the post is in another one too.
  await replies(world, { call: arjun }, circle, under('post', postId), 'There were mangoes that day.')
  // Taken out by one, and asked for by the other, so whoever took it out can open it.
  const out = await writes(meera.call, 'The way to the secret beach', [circle])
  must(await arjun('takeOutPost', { circleId: circle.id, postId: out }))
  const { id: takenDownId } = await onlyDown(meera.call, { kind: 'post', id: out })
  must(await askForItBack(meera.call, takenDownId))
  return {
    circleId: circle.id,
    personId: meera.id,
    threadId,
    turnId: storyId,
    postId,
    takenDownId,
    mediaId: pictureId,
    letterId: must(await writeToAll(arjun, circle, 'The mangoes came.')).id,
    memoryId: must(await createMemory(arjun, { title: 'The secret beach', circleIds: [circle.id] })).id,
    childId: must(await createChild(arjun, circle)).id,
    draftId: must(await startDraft(arjun, [await showsPage(world, arjun)])).id,
    readingId: must(await askFor(arjun, circle, { what: { kind: 'story', turnId: storyId }, language: 'ta-IN' })).id,
    language: 'ta-IN',
    // What the replies are under.
    kind: 'post',
    id: postId,
  }
}

/** Asks for all that can be read, also what is added later, and gives back every answer that isn't a refusal. */
export async function everythingReadBy(world: World, call: Someone['call'], ids: Record<string, string>) {
  const told: string[] = []
  for (const [name, { asks }] of Object.entries(REQUESTS)) {
    if (!asks.startsWith('GET ')) continue
    if (isForAdmins(name)) {
      await expectNowhere(world, call, name, { caseId: crypto.randomUUID() })
      continue
    }
    const unknown = [...asks.matchAll(/:(\w+)/g)].map(([, param = '']) => param).filter((param) => !(param in ids))
    expect(unknown, name).toEqual([])
    const answer = await answerTo(world, call, name, ids)
    if (answer.ok) told.push(`${name} ${await answer.text()}`)
  }
  return told
}
