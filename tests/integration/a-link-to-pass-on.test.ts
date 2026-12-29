import { expect, it } from 'vitest'
import { seesInvitation } from '../support/invitations'
import { inviteByName } from '../support/passkeys'
import { appaIn, ask, arjunStartsACircle, must, QUESTION } from '../support/people'
import { writes } from '../support/timelines'
import { createWorld } from '../support/world'
import type { World } from '../support/world'

const WAIT_MS = 100

/** A family, and from now on every look takes this long. */
async function slowly(world: World, lookMs: number) {
  const family = await arjunStartsACircle(world)
  await world.settle()
  world.change({ safetyWaitMs: WAIT_MS })
  world.safety.before = () => new Promise((resolve) => setTimeout(resolve, lookMs))
  return family
}

it('is good as soon as somebody has it, also when the first look takes longer than sharing waits', async () => {
  const world = await createWorld()
  const { arjun, circle } = await slowly(world, 2 * WAIT_MS)
  must(await seesInvitation(world.browser(), await inviteByName(arjun, circle, 'Kamala')))
  const about = { circleId: circle.id, tellerId: appaIn(circle), question: QUESTION }
  const { linkUrl } = must(await ask(arjun, { ...about, withoutJoining: true }))
  must(await world.browser(linkUrl)('seeQuestion', {}))
  // Where nobody is given a link, the answer comes as soon as ever.
  const { thread } = must(
    await ask(arjun, { ...about, question: { kind: 'text', text: 'And after that?' }, withoutJoining: false }),
  )
  expect(thread.turns[0]?.check?.status).toBe('checking')
  const post = must(await arjun('seePost', { postId: await writes(arjun, 'It rains', [circle]) }))
  expect(post.check?.status).toBe('checking')
  await world.settle()
  expect(world.problems).toEqual([])
})

it('is given out all the same when the look has no end, and is good after that', async () => {
  const world = await createWorld()
  const { arjun, circle } = await slowly(world, 20 * WAIT_MS)
  const token = await inviteByName(arjun, circle, 'Kamala')
  expect(await seesInvitation(world.browser(), token)).toEqual({ ok: false, error: 'link_unusable' })
  await world.settle()
  must(await seesInvitation(world.browser(), token))
})
