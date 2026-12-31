import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PASSWORD } from '../support/circles'
import { closeAccount } from '../support/closing'
import { seeMedia, sends } from '../support/media'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { readsUnder, sendReply, under } from '../support/replies'
import { badPicture, NOT_FOUND } from '../support/safety'
import { childAtHome } from '../support/taken-down'
import { writes } from '../support/timelines'

/** SPEC 31.26 to 31.29: what is in a reply goes where the reply goes. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
let family: TwoCircles
let to: ReturnType<typeof under>
beforeEach(async () => {
  family = await childAtHome()
  to = under('post', await writes(family.arjun.call, 'The garden', [family.circle]))
  await family.world.settle()
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})
const photo = () => sends(family.world, family.appa.call, badPicture('the tree'), { contentType: 'image/jpeg' })
const rowsOf = async (sql: string, id: string) => (await family.world.db.query(sql, [id])).rows.length

it('goes with the account of whoever wrote it', async () => {
  const { world, arjun, appa, circle } = family
  const mediaId = await photo()
  const { id } = must(await sendReply(appa.call, circle, to, { mediaIds: [mediaId] }))
  await world.settle()
  expect((await seeMedia(arjun.call, mediaId)).ok).toBe(true)
  must(await closeAccount(appa.call, { password: PASSWORD }))
  await world.settle()
  expect(await readsUnder(arjun, circle, to)).toEqual([])
  expect(await seeMedia(arjun.call, mediaId)).toEqual(NOT_FOUND)
  expect(await rowsOf('select 1 from post where id = $1', id)).toBe(0)
  expect(await rowsOf('select 1 from media where id = $1 and deleted_at is null', mediaId)).toBe(0)
})

it('sent again under the same id is the same reply with the same photo, and with another photo it is not', async () => {
  const { world, arjun, appa, circle } = family
  const [first, other] = [await photo(), await photo()]
  const sendId = crypto.randomUUID()
  const said = { mediaIds: [first], sendId }
  const { id } = must(await sendReply(appa.call, circle, to, said))
  expect(must(await sendReply(appa.call, circle, to, said)).id).toBe(id)
  const changed = await sendReply(appa.call, circle, to, { mediaIds: [other], sendId })
  expect(changed).toEqual({ ok: false, error: 'already_sent' })
  await world.settle()
  expect(await readsUnder(arjun, circle, to)).toEqual([null])
  expect(await seeMedia(arjun.call, other)).toEqual(NOT_FOUND)
})
