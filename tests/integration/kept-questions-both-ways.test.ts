import { expect, it, vi } from 'vitest'
import { asPort } from '../support/as-port'
import { bothWays } from '../support/both-ways'
import { waitIsOver } from '../support/calm'
import { createChild } from '../support/children'
import { closeAccount } from '../support/closing'
import {
  leaveCircle,
  newPerson,
  PASSWORD,
  relativeIn,
  removeMember,
  send,
  setRole,
  startAlone,
} from '../support/circles'
import { asks, gatheredFamily, says } from '../support/gatherings'
import { hearsThread } from '../support/home'
import { BERLIN, CHENNAI, livesIn, writeTo, writeToAll } from '../support/letters'
import { brings } from '../support/files-in-stories'
import { sends } from '../support/media'
import { createMemory, put } from '../support/memories'
import { must } from '../support/people'
import { BAD, badPicture, block, DOUBTFUL, report, unblock } from '../support/safety'
import { markSeen } from '../support/seen'
import { replies, under } from '../support/replies'
import { deletePost, writes } from '../support/timelines'

vi.setConfig({ testTimeout: 180_000 })

it('a kept question answers what its text answers, for everybody, whatever happens in a family', async () => {
  const { world, arjun, meera, appa, paati, circle, threadId, storyId } = await gatheredFamily()
  const db = asPort(world.db, () => undefined, [])
  const looks = async (after: string) => {
    await world.settle()
    expect(await bothWays(db), after).toBeGreaterThan(0)
  }
  await looks('a story')

  const cousins = must(await startAlone(arjun.call, 'Cousins'))
  const kavya = await relativeIn(world, cousins, 'Kavya')
  const old = { happened: { year: 1996, month: 5 } }
  const beach = await writes(arjun.call, 'The beach', [circle, cousins], old)
  await writes(meera.call, 'The very day', [circle], { happened: { year: 1996, month: 5, day: 20 } })
  await writes(kavya.call, 'Hello from us', [cousins])
  await writes(meera.call, 'Only for me')
  const things = [put('post', beach), put('turn', storyId)]
  const summer = must(await createMemory(arjun.call, { title: 'Summer', things, circleIds: [circle.id], ...old }))
  const { id: dear } = must(await writeTo(arjun.call, circle, meera, 'Dear Meera'))
  must(await writeToAll(paati.call, circle, 'Dear all'))
  await livesIn(kavya.call, 'Kavya', BERLIN)
  await livesIn(arjun.call, 'Arjun', CHENNAI)
  must(await writeTo(kavya.call, cousins, arjun, 'By post', 'post'))
  await looks('posts, a memory and letters')
  await brings(world, await sends(world, appa.call, badPicture('the swing'), { contentType: 'image/jpeg' }))
  const { id: swing } = await says(
    appa.call,
    must(await asks(arjun.call, circle, appa, 'And then?')).thread.id,
    'We played.',
  )
  must(await arjun.call('confirmSpeaker', { turnId: swing }))
  await looks('a story with a photo')
  await world.db.query(
    `insert into taken_down (circle_id, author_id, by_id, guardian_ids, kind, thing_id, content, paths, prints, is_for_child)
     select $1, $2, $3, array[$3::uuid], 'turn', turn_id, '', array[path], '{}', true
       from media join turn_media on media_id = media.id where turn_id = $4`,
    [circle.id, appa.id, meera.id, swing],
  )
  await looks('one that was taken down')

  await replies(world, meera, circle, under('letter', dear), 'Dear Arjun')
  await replies(world, paati, circle, under('post', beach), 'So warm')
  await looks('a reply to a letter and to a post')
  await hearsThread(meera.call, threadId)
  must(await markSeen(meera.call, 'post', beach))
  must(await markSeen(meera.call, 'memory', summer.id))
  must(await setRole(arjun.call, circle, meera.id, 'core'))
  const { thread } = must(await asks(meera.call, circle, paati, 'Which bus?'))
  await says(paati.call, thread.id, 'The number 12.')
  await looks('some of it opened, and an answer that waits for a yes')

  world.change({ shareWaitMinutes: 10 })
  const child = must(await createChild(meera.call, circle))
  await writes(meera.call, 'Her first steps', [circle], { childId: child.id })
  await writes(appa.call, `A fight ${DOUBTFUL}`, [circle])
  const stopped = await writes(appa.call, `Go away ${BAD}`, [circle])
  await looks('something that waits, and something that is held')
  await waitIsOver(world)
  await looks('the wait is over')

  for (const { call } of [meera, paati]) must(await report(call, { kind: 'post', id: beach }))
  must(await block(meera.call, appa))
  must(await send<object>(arjun.call, 'takeOutStory', { circleId: circle.id, turnId: storyId }))
  await looks('reports, a block, and a story taken out')
  must(await unblock(meera.call, appa))
  must(await deletePost(appa.call, stopped))
  must(await removeMember(arjun.call, circle, paati.id))
  must(await leaveCircle(kavya.call, cousins))
  await newPerson(world, 'Lakshmi')
  await relativeIn(world, circle, 'Suresh')
  await looks('some went, and somebody came')
  must(await closeAccount(appa.call, { password: PASSWORD }))
  await looks('an account that closed')
})
