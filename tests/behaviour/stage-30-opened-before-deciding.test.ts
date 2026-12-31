import { beforeEach, expect, it, vi } from 'vitest'
import { opens, seeMedia } from '../support/media'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { NOT_FOUND } from '../support/safety'
import {
  askForItBack,
  childAtHome,
  herPicture,
  letItBack,
  onlyDown,
  openTakenDown,
  seeTakenDown,
  takeDown,
} from '../support/taken-down'
import { changePost, seePost } from '../support/timelines'

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
let family: TwoCircles
beforeEach(async () => {
  family = await childAtHome()
})

it("30.27 Whoever took something out can open it again once its author asks for it back, and its author reads that before they ask. They see only that one thing, as it was when it went, and only for as long as it says the same and they haven't let it back. Whatever else is in the way, they find no button, and read no reason.", async () => {
  const { world, arjun, meera, appa, circle } = family
  const post = await herPicture(family)
  const { text, media } = must(await seePost(arjun.call, post.id))
  const photo = media[0]?.id ?? ''
  must(await takeDown(meera.call, circle, post))
  const { id } = await onlyDown(arjun.call, post)
  const mayOpen = async () => must(await seeTakenDown(meera.call)).items.map((one) => one.mayOpen)
  const isClosed = async () => {
    expect(await mayOpen()).not.toContain(true)
    expect(await openTakenDown(meera.call, id)).toEqual(NOT_FOUND)
    expect((await seeMedia(meera.call, photo)).ok).toBe(false)
  }
  await isClosed()

  must(await askForItBack(arjun.call, id))
  expect(await mayOpen()).toEqual([true])
  expect(must(await openTakenDown(meera.call, id))).toMatchObject({ text, media: [{ id: photo, kind: 'picture' }] })
  expect(await opens(world, meera.call, photo)).not.toBeNull()
  // Nobody else can, and in the circle it is still out.
  expect(await openTakenDown(appa.call, id)).toEqual(NOT_FOUND)
  expect((await seeMedia(appa.call, photo)).ok).toBe(false)
  expect((await seePost(meera.call, post.id)).ok).toBe(false)

  must(await changePost(arjun.call, post.id, { text: 'Something else' }))
  await world.settle()
  await isClosed()
  must(await changePost(arjun.call, post.id, { text }))
  await world.settle()
  expect(await mayOpen()).toEqual([true])
  must(await letItBack(meera.call, id))
  await isClosed()
})
