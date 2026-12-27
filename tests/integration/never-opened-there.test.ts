import { expect, it, vi } from 'vitest'
import { bothParents } from '../support/parents'
import { must } from '../support/people'
import { NOT_FOUND, postOf, report } from '../support/safety'
import { childAtHome, takeDown } from '../support/taken-down'
import { seePost, seePostSharing, sharePost, writes } from '../support/timelines'

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

/** Open at home, and about to open at the cousins'. Nobody but its author may know of that yet. */
async function aboutToOpen() {
  const family = await childAtHome()
  const { world, arjun, circle, cousins, child } = family
  await bothParents(family, [circle, cousins])
  const id = await writes(arjun.call, 'The house', [circle], { forChildId: child.id })
  await world.settle()
  world.change({ shareWaitMinutes: 10 })
  must(await sharePost(arjun.call, id, cousins))
  const sharing = must(await seePostSharing(arjun.call, id, cousins))
  await world.settle()
  return { ...family, id, sharing }
}

it('a parent who knows it from one circle does not hear that it is about to open in another', async () => {
  const { meera, cousins, id, sharing, world } = await aboutToOpen()
  const at = await world.db.query<{ waits: boolean }>(
    'select shared_at > now() as waits from post_circle where circle_id = $1 and post_id = $2',
    [cousins.id, id],
  )
  expect([sharing, at.rows]).toMatchObject([{}, [{ waits: true }]])
  must(await seePost(meera.call, id))
  expect(await takeDown(meera.call, cousins, { kind: 'post', id })).toEqual(NOT_FOUND)
})

it('nor can somebody report it who is only there', async () => {
  const { suresh, id } = await aboutToOpen()
  expect(await seePost(suresh.call, id)).toEqual(NOT_FOUND)
  expect(await report(suresh.call, postOf(id))).toEqual(NOT_FOUND)
})
