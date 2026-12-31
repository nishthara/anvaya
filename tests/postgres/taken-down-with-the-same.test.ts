import { beforeEach, expect, it } from 'vitest'
import type { Call } from '../../web/src/api/client'
import { NOTHING, watches } from '../support/calm'
import { newPerson } from '../support/circles'
import { circleTimelineOf, sendLetter } from '../support/letters'
import { jpeg } from '../support/made/jpeg'
import { finishMedia, seeMedia, startMedia } from '../support/media'
import { must } from '../support/people'
import { letItBack, seeTakenDown, takeDown } from '../support/taken-down'
import { createPost } from '../support/timelines'
import { realDatabase } from './support/database'
import { allFoundFine } from './support/found-fine'
import { createOutside } from './support/servers'
import type { Outside, Server } from './support/servers'
import { aFamily } from './support/writes'
import type { Family } from './support/writes'

/** SPEC 30.12 and 27.10: what has the same photo goes with it, however much that is. Links end, and open screens drop it. */
const database = realDatabase()
const SOON_MS = 5000

let outside: Outside
let server: Server
let family: Family
beforeEach(async () => {
  await database().pool.query('truncate person, circle cascade')
  outside = createOutside({ port: database().port })
  server = outside.startServer()
  family = await aFamily(database().pool, {
    arjun: await newPerson(server, 'Arjun'),
    ravi: await newPerson(server, 'Ravi'),
    meera: await newPerson(server, 'Meera'),
    diya: await newPerson(server, 'Diya'),
  })
  await outside.settle()
}, 60_000)

async function photo(): Promise<string> {
  const { call } = family.meera
  const file = jpeg()
  const promised = { kind: 'picture', contentType: 'image/jpeg', bytes: file.length } as const
  const { mediaId, uploadUrl } = must(await startMedia(call, promised))
  outside.files.receive(uploadUrl, file)
  must(await finishMedia(call, mediaId))
  await outside.settle()
  return mediaId
}
const linkTo = async (call: Call, mediaId: string) => must(await seeMedia(call, mediaId)).url ?? ''
const plays = async (url: string) => (await outside.files.open(url)) !== null

/** Meera shares a photo, and sends the same one in a letter to everyone. */
async function photoTwice() {
  const { meera, circle } = family
  const [inPost, inLetter] = [await photo(), await photo()]
  const { id: postId } = must(
    await createPost(meera.call, { text: 'By the sea', circleIds: [circle.id], mediaIds: [inPost] }),
  )
  must(await sendLetter(meera.call, circle, { to: 'everyone', text: 'Look', mediaIds: [inLetter] }))
  await outside.settle()
  return { postId, inPost, inLetter }
}

const run = (sql: string, each: number, ...more: string[]) =>
  database().pool.query(sql, [family.meera.id, family.circle.id, each, ...more])
const posts = (each: number) =>
  run(
    `with made as (insert into post (author_id, text) select $1, 'Many' from generate_series(1, $3::int) returning id)
     insert into post_circle (post_id, circle_id) select id, $2 from made`,
    each,
  )
const memories = (each: number) =>
  run(
    `with made as (insert into memory (owner_id, title) select $1, 'Many' from generate_series(1, $3::int) returning id)
     insert into memory_circle (memory_id, circle_id) select id, $2 from made`,
    each,
  )
const letters = (each: number) =>
  run(
    `with made as (insert into letter (from_id, circle_id, to_everyone, text, sent_at)
       select $1, $2, true, 'Many', now() from generate_series(1, $3::int) returning id)
     insert into letter_delivery (letter_id, person_id, lands_at, lands_on, told_at)
       select made.id, person_id, now(), current_date, now() from made join circle_member on circle_id = $2 and person_id <> $1`,
    each,
  )
const stories = (each: number) =>
  run(
    `with asked as (insert into thread (circle_id, asked_by, teller_id) select $2, $4, $1 from generate_series(1, $3::int) returning id),
          question as (insert into turn (thread_id, author_id, kind, text) select id, $4, 'question', 'When was it?' from asked)
     insert into turn (thread_id, author_id, kind, text, has_files, speaker_confirmed_by, speaker_confirmed_at)
       select id, $1, 'story', 'Many', true, $4, now() from asked`,
    each,
    family.arjun.id,
  )

/** So many of each of Meera's things have the same photo as this one. */
async function manyMore(each: number, like: string, kinds = [posts, memories, letters, stories]) {
  const { pool } = database()
  for (const make of kinds) await make(each)
  // Each has a photo of its own under its own id, which is the same one.
  const those = `select id from post where text = 'Many' union all select id from memory where title = 'Many'
    union all select id from letter where text = 'Many' union all select id from turn where has_files and text = 'Many'`
  await pool.query(
    `insert into media (id, owner_id, kind, content_type, bytes, upload_path, path, status, print)
     select those.id, owner_id, kind, content_type, bytes, 'u' || those.id, 'p' || those.id, 'ready', print
       from (${those}) those join media on media.id = $1`,
    [like],
  )
  for (const [table, kind] of [
    ['post_media', 'post'],
    ['memory_thing', 'memory'],
    ['letter_media', 'letter'],
    ['turn_media', 'turn'],
  ] as const)
    await pool.query(
      `insert into ${table} (${kind}_id, place, media_id) select id, 0, id from ${kind} where id in (select id from media)`,
    )
  await allFoundFine(pool)
  await pool.query(
    `insert into safety_check (letter_id, author_id, content, status, opened_at)
     select id, from_id, '', 'fine', now() from letter where text = 'Many'`,
  )
}

/** Others who are in the circle too. */
const relatives = (count: number) =>
  database().pool.query(
    `with made as (insert into person (name, language) select 'Cousin', 'ta-IN' from generate_series(1, $2::int) returning id)
     insert into circle_member (circle_id, person_id, role) select $1, id, 'member' from made`,
    [family.circle.id, count],
  )

it.each([
  ['a few', { each: 2, others: 0, startsAnew: false }],
  ['many', { each: 500, others: 0, startsAnew: false }],
  ['very many', { each: 500, others: 16, startsAnew: true }],
])('links to the files end and open screens drop what went, when it is %s', async (_, { each, others, startsAnew }) => {
  const { arjun, ravi, circle } = family
  await relatives(others)
  const { postId, inPost, inLetter } = await photoTwice()
  await manyMore(each, inPost)
  const links = [await linkTo(arjun.call, inPost), await linkTo(arjun.call, inLetter)]
  for (const link of links) expect(await plays(link)).toBe(true)
  const hears = await watches(arjun.call)

  const began = performance.now()
  must(await takeDown(ravi.call, circle, { kind: 'post', id: postId }))
  expect(performance.now() - began).toBeLessThan(SOON_MS)
  await outside.settle()

  for (const link of links) expect(await plays(link)).toBe(false)
  const { startAnew, gone } = await hears()
  expect(startAnew).toBe(startsAnew)
  if (!startsAnew) expect(gone.length).toBeGreaterThanOrEqual(4 * each)
  const seen = JSON.stringify(await circleTimelineOf(arjun.call, circle))
  expect(seen).not.toContain('Many')
  expect(seen).not.toContain(postId)
  const { rows } = await database().pool.query<{ left: number }>(
    `select (select count(*) from post_circle join post on post.id = post_id where text = 'Many')::int
          + (select count(*) from memory_circle join memory on memory.id = memory_id where title = 'Many')::int as left`,
  )
  expect(rows).toEqual([{ left: 0 }])
})

it('whoever saw none of very many things hears nothing when they go', async () => {
  const { arjun, meera, ravi, circle, childId } = family
  const { pool } = database()
  await relatives(16)
  const { postId, inPost } = await photoTwice()
  await manyMore(1100, inPost, [posts])
  // All of it is for a child whom somebody new doesn't see yet.
  await pool.query('update post set child_id = $1 where author_id = $2', [childId, meera.id])
  const kavya = await newPerson(server, 'Kavya')
  await pool.query(`insert into circle_member (circle_id, person_id, role) values ($1, $2, 'member')`, [
    circle.id,
    kavya.id,
  ])
  const [forArjun, forKavya] = [await watches(arjun.call), await watches(kavya.call)]
  must(await takeDown(ravi.call, circle, { kind: 'post', id: postId }))
  expect(await forArjun()).toMatchObject({ startAnew: true })
  expect(await forKavya()).toMatchObject(NOTHING)
  await outside.settle()
})

it('whoever has them in another circle hears nothing when very many things go from this one', async () => {
  const { arjun, meera, ravi, circle } = family
  const { pool } = database()
  await relatives(16)
  const { postId, inPost } = await photoTwice()
  await manyMore(1100, inPost, [posts])
  const suresh = await newPerson(server, 'Suresh')
  await pool.query(
    `with cousins as (insert into circle (name) values ('Cousins') returning id),
          there as (insert into circle_member (circle_id, person_id, role)
            select cousins.id, who.id, 'core' from cousins, unnest($1::uuid[]) as who (id))
     insert into post_circle (post_id, circle_id) select post.id, cousins.id from post, cousins where author_id = $2`,
    [[meera.id, suresh.id], meera.id],
  )
  const link = await linkTo(suresh.call, inPost)
  const [forArjun, forSuresh] = [await watches(arjun.call), await watches(suresh.call)]
  must(await takeDown(ravi.call, circle, { kind: 'post', id: postId }))
  expect(await forArjun()).toMatchObject({ startAnew: true })
  expect(await forSuresh()).toMatchObject(NOTHING)
  await outside.settle()
  // They still have it. A link from before may end, and then they ask for another one.
  expect(await plays(link)).toBe(false)
  expect(await plays(await linkTo(suresh.call, inPost))).toBe(true)
})

it('a timeline stays quick with very many things', async () => {
  const { arjun, ravi, circle } = family
  const { postId, inPost } = await photoTwice()
  must(await takeDown(ravi.call, circle, { kind: 'post', id: postId }))
  await manyMore(1000, inPost)
  const [down] = must(await seeTakenDown(ravi.call)).items
  const began = performance.now()
  must(await letItBack(ravi.call, down?.id ?? ''))
  await circleTimelineOf(arjun.call, circle)
  expect(performance.now() - began).toBeLessThan(SOON_MS)
  await outside.settle()
})
