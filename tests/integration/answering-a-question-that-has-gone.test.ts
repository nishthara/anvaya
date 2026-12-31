import { beforeEach, expect, it, vi } from 'vitest'
import { removeMember } from '../support/circles'
import { brings } from '../support/files-in-stories'
import { asks } from '../support/gatherings'
import { sends } from '../support/media'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { badPicture, block } from '../support/safety'
import { recordsFor } from '../support/sounds'
import { childAtHome } from '../support/taken-down'

/** Whoever was asked gets one answer to all they try, whatever the reason that the question isn't there for them. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })
let family: TwoCircles

beforeEach(async () => {
  family = await childAtHome()
})

const GONE = { ok: false, error: 'not_found' }
const DOWN = `insert into taken_down (circle_id, author_id, by_id, guardian_ids, kind, thing_id, content, paths, prints, is_for_child)
  select thread.circle_id, turn.author_id, thread.teller_id, array[thread.teller_id], 'turn', turn.id, '', array_agg(media.path), '{}', true
    from turn join thread on thread.id = turn.thread_id join turn_media on turn_media.turn_id = turn.id
    join media on media.id = turn_media.media_id where turn.id = $1 group by thread.circle_id, thread.teller_id, turn.id`
const checked = (status: string) => `update safety_check set status = '${status}' where turn_id = $1`

/** Appa was asked with a photo, and opened it. */
async function wasAsked() {
  const { world, arjun, appa, circle } = family
  await brings(world, await sends(world, arjun.call, badPicture('the swing'), { contentType: 'image/jpeg' }))
  const { thread } = must(await asks(arjun.call, circle, appa, 'Who is this?'))
  await brings(world)
  await world.settle()
  const threadId = thread.id
  must(await appa.call('seeThread', { threadId }))
  const audioId = await recordsFor(world, appa.call, {})
  const tries = (said: object, more: object = {}) => appa.call('reply', { threadId, said, ...more } as never)
  const all = async () => [
    await appa.call('seeThread', { threadId }),
    await tries({ kind: 'audio', audioId: crypto.randomUUID() }, { onlyAsStory: true }),
    await tries({ kind: 'text', text: 'My brother' }, { onlyAsReply: true }),
    await tries({ kind: 'text', text: 'My brother' }, { onlyAsStory: true, sendId: crypto.randomUUID() }),
    await tries({ kind: 'text', text: 'My brother' }),
    await tries({ kind: 'audio', audioId }, { onlyAsStory: true }),
    await appa.call('addSide', { threadId, said: { kind: 'text', text: 'My brother' } }),
  ]
  return { id: thread.turns[0]?.id ?? '', threadId, all, tries, audioId }
}

it.each([
  ['a parent took it out', DOWN],
  ['somebody reported it', checked('reported')],
  ['it is held', checked('held')],
  ['an admin looks at it', checked('for_admin')],
  ['it is looked at again', checked('checking')],
  ['it never opened', `update safety_check set status = 'for_admin', opened_at = null where turn_id = $1`],
  ['it was for a child who is kept out', 'update turn set is_kept_back = true where id = $1'],
  ['it waits', `update turn set opens_at = now() + interval '1 day' where id = $1`],
  ['it was deleted', 'delete from thread where id = (select thread_id from turn where id = $1)'],
])('nobody can answer, and it reads the same, when %s', async (_why, goes) => {
  const { world } = family
  const { id, threadId, all } = await wasAsked()
  await world.db.query(goes, [id])
  for (const answer of await all()) expect(answer).toEqual(GONE)
  const { rows } = await world.db.query(`select 1 from turn where thread_id = $1 and kind <> 'question'`, [threadId])
  expect(rows).toEqual([])
})

it('nor when they were taken out of the circle', async () => {
  const { arjun, appa, circle } = family
  const { all } = await wasAsked()
  must(await removeMember(arjun.call, circle, appa.id))
  for (const answer of await all()) expect(answer).toEqual(GONE)
})

it('the same recording goes once it is back, and what was told goes on after that', async () => {
  const { world } = family
  const { id, tries, audioId } = await wasAsked()
  await world.db.query(checked('held'), [id])
  expect(await tries({ kind: 'audio', audioId }, { onlyAsStory: true })).toEqual(GONE)
  await world.db.query(checked('fine'), [id])
  const told = must(await tries({ kind: 'audio', audioId }, { onlyAsStory: true }))
  await world.db.query(checked('held'), [id])
  expect(must(await tries({ kind: 'audio', audioId }, { onlyAsStory: true }))).toMatchObject({
    id: (told as { id: string }).id,
  })
})

it('whoever blocked the one who asked still reads that', async () => {
  const { arjun, appa } = family
  const { tries } = await wasAsked()
  must(await block(appa.call, arjun))
  expect(await tries({ kind: 'text', text: 'My brother' })).toEqual({ ok: false, error: 'you_blocked_them' })
})
