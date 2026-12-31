import type { TurnId } from '@anvaya/shared'
import { describe, expect, it } from 'vitest'
import { takeDown } from '../support/taken-down'
import { createPost } from '../support/timelines'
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

describe('what has a recording and a photo goes in the same order as whoever puts both into a post', () => {
  const files = new Map<string, string[]>()
  /** Of Meera's story. The photo comes first by its id, and the recording after it. */
  async function hasBoth({ meera, storyId }: Family) {
    const { rows } = await database().pool.query<{ id: string }>(
      `with file as (
         insert into media (id, owner_id, kind, content_type, bytes, upload_path, path, status)
         select overlay(gen_random_uuid()::text placing one.first from 1 for 1)::uuid, $1, one.kind, one.type, 10,
                gen_random_uuid()::text, case one.kind when 'voice' then turn.audio_path else gen_random_uuid()::text end, 'ready'
           from turn, (values ('0', 'picture', 'image/jpeg'), ('f', 'voice', 'audio/webm')) one (first, kind, type)
          where turn.id = $2
         returning id, kind),
       has as (update turn set has_files = true where id = $2),
       there as (insert into turn_media (turn_id, place, media_id) select $2, 0, id from file where kind = 'picture')
       select id from file order by id`,
      [meera.id, storyId],
    )
    files.set(
      storyId,
      rows.map(({ id }) => id),
    )
  }
  const postsBoth: Write = ({ meera, storyId }) =>
    createPost(meera.call, { text: 'Look', mediaIds: files.get(storyId) ?? [] })

  it('when it is deleted', async () => {
    expect(await meetWith(postsBoth, 'deleteTurn', hasBoth)).toEqual([])
  })
  it('when whoever asked leaves the circle before it opens', async () => {
    const asksWithBoth = async (family: Family) => {
      const { rows } = await database().pool.query<{ id: TurnId }>(
        `with asked as (insert into thread (circle_id, asked_by, teller_id) values ($1, $2, $3) returning id)
         insert into turn (thread_id, author_id, kind, audio_path, opens_at)
         select id, $2, 'question', gen_random_uuid()::text, now() + interval '9 minutes' from asked returning id`,
        [family.circle.id, family.ravi.id, family.meera.id],
      )
      await hasBoth({ ...family, storyId: rows[0]?.id ?? family.storyId })
      files.set(family.storyId, files.get(rows[0]?.id ?? '') ?? [])
    }
    expect(await meetWith(postsBoth, 'leaveCircle', asksWithBoth)).toEqual([])
  })
})
