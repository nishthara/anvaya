import { expect, it, vi } from 'vitest'
import { openView, seePhones, seeShelf, shelves, withAChild } from '../support/children'
import { PASSWORD, startAlone } from '../support/circles'
import { allowChild, askParent, becomeParent, circlesOf, seeNewcomers, seeParents } from '../support/parents'
import { must } from '../support/people'
import { createPost, seeChildPosts } from '../support/timelines'
import { createWorld } from '../support/world'

vi.setConfig({ testTimeout: 60_000 })

it('nothing on the page of a child tells one parent of the other’s shelf, phones, posts or time limit', async () => {
  const world = await createWorld()
  const { arjun, meera, circle, child, storyId } = await withAChild(world)
  must(await askParent(meera.call, child.id, arjun))
  must(await becomeParent(arjun.call, child.id, [circle]))
  const all = async () => [
    await arjun.call('seeChild', { childId: child.id }),
    ...[await circlesOf(arjun.call, child.id), await seeParents(arjun.call, child.id)],
    ...[await seePhones(arjun.call, child.id), await seeShelf(arjun.call, child.id)],
    ...[await seeChildPosts(arjun.call, child.id), await seeNewcomers(arjun.call)],
  ]
  const before = await all()

  const hers = must(await startAlone(meera.call, 'Her own'))
  await shelves(meera.call, child.id, storyId, 'Only hers')
  must(
    await createPost(meera.call, {
      text: 'Private',
      mediaIds: [],
      happened: null,
      circleIds: [],
      forChildId: child.id,
    }),
  )
  const tablet = world.browser()
  must(await tablet('signIn', { email: 'meera@example.com', password: PASSWORD }))
  must(await openView(tablet, child.id, '10_minutes'))
  await world.settle()
  expect(must(await seePhones(meera.call, child.id)).openOn).toHaveLength(1)
  expect(await all()).toEqual(before)

  // Only that her yes is there, and his is missing.
  must(await allowChild(meera.call, child.id, hers))
  const place = must(await circlesOf(arjun.call, child.id)).items.find(({ circleId }) => circleId === hers.id)
  expect(place).toMatchObject({ isAllowed: false, saidYes: false, waitsFor: [{ personId: arjun.id }] })
})
