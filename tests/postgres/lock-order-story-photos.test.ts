import { expect, it } from 'vitest'
import { takeDown } from '../support/taken-down'
import { realDatabase } from './support/database'
import { meetings } from './support/meetings'
import { TOLD } from './support/writes'
import type { Family, Write } from './support/writes'

const database = realDatabase()
const { meetWith, meetClosing } = meetings(database)

/** Meera's story and her side have the same photo, so both go out at once. */
async function haveAPhoto({ meera, storyId, sideStoryId }: Family) {
  for (const turn of [storyId, sideStoryId]) {
    await database().pool.query(
      `with file as (
         insert into media (id, owner_id, kind, content_type, bytes, upload_path, path, status, print)
         values (gen_random_uuid(), $1, 'picture', 'image/jpeg', 10, gen_random_uuid()::text, gen_random_uuid()::text, 'ready', 'same')
         returning id),
       has as (update turn set has_files = true where id = $2)
       insert into turn_media (turn_id, place, media_id) select $2, 0, id from file`,
      [meera.id, turn],
    )
  }
}
const takesDown: Write = ({ ravi, circle, storyId }) => takeDown(ravi.call, circle, { kind: 'turn', id: storyId })

const OTHERS = `deleteTurn deleteSide deleteGatheredStory leaveGathering takeDown leaveCircle removeMember closeCircle
  removeChild keepChildOut stepBack`.split(/\s+/)
it.each([...TOLD, ...OTHERS])(
  'a story with a photo that is taken down and %s never wait for each other',
  async (other) => {
    expect(await meetWith(takesDown, other, haveAPhoto)).toEqual([])
  },
)
it('nor does an account that closes', async () => {
  expect(await meetClosing(takesDown, haveAPhoto)).toEqual([])
})

it('the same photo in two stories that are deleted at once goes with the last one', async () => {
  const left: number[] = []
  const count = async () => {
    const { rows } = await database().pool.query("select 1 from media where print = 'both' and deleted_at is null")
    left.push(rows.length)
  }
  const isInBoth = async ({ meera, storyId, openStoryId }: Family) => {
    await count()
    await database().pool.query(
      `with file as (
         insert into media (id, owner_id, kind, content_type, bytes, upload_path, path, status, print)
         values (gen_random_uuid(), $1, 'picture', 'image/jpeg', 10, gen_random_uuid()::text, gen_random_uuid()::text, 'ready', 'both')
         returning id),
       has as (update turn set has_files = true where id = any($2::uuid[]))
       insert into turn_media (turn_id, place, media_id) select unnest($2::uuid[]), 0, id from file`,
      [meera.id, [storyId, openStoryId]],
    )
  }
  const deletes: Write = ({ meera, storyId }) => meera.call('deleteTurn', { turnId: storyId })
  expect(await meetWith(deletes, 'deleteGatheredStory', isInBoth)).toEqual([])
  // Of every time but the last, when nothing was held and only one was deleted.
  expect(left.length).toBeGreaterThan(2)
  expect(left.every((some) => some === 0)).toBe(true)
})
