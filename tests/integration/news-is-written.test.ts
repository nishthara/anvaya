import { beforeEach, expect, it, vi } from 'vitest'
import type { Call } from '../../web/src/api/client'
import { relativeIn } from '../support/circles'
import type { Someone } from '../support/circles'
import { addSaid, addSide, asks, ASKED, TOLD } from '../support/gatherings'
import { seeNews } from '../support/home'
import { writeTo } from '../support/letters'
import { VOICES, WEBM } from '../support/made/voices'
import { arjunStartsACircle, must } from '../support/people'
import { seeTimeline, writes } from '../support/timelines'
import { createWorld } from '../support/world'
import type { World } from '../support/world'

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 })

let world: World
let arjun: Call
let circle: { id: string }
let paati: Someone
let meera: Someone
beforeEach(async () => {
  world = await createWorld()
  const begun = await arjunStartsACircle(world)
  ;({ arjun, circle } = begun)
  paati = await relativeIn(world, begun.circle, 'Paati')
  meera = await relativeIn(world, begun.circle, 'Meera')
})

const news = async (call: Call) => must(await seeNews(call)).items
const written = async (call: Call) =>
  (await news(call)).filter(({ isWritten }) => isWritten).map(({ turnId }) => turnId)
async function voice(call: Call) {
  const { audioId, uploadUrl } = must(await call('startUpload', WEBM))
  world.upload(uploadUrl, VOICES['audio/webm']?.() ?? new Uint8Array())
  return { kind: 'audio', audioId } as const
}
const question = async (call: Call, teller: Someone) => must(await asks(call, circle as never, teller, ASKED)).thread
const typed = { kind: 'text', text: TOLD } as const

it('says of a written story, side and reply that it is written, and nothing at all of a spoken one', async () => {
  const { id: threadId } = await question(arjun, paati)
  const spokenStory = must(await paati.call('reply', { threadId, said: await voice(paati.call) }))
  await world.settle()
  must(await arjun('confirmSpeaker', { turnId: spokenStory.id }))
  const spokenSide = must(await addSaid(meera.call, threadId, await voice(meera.call)))
  const writtenSide = must(await addSide(meera.call, threadId, 'It was the last bus.'))
  const other = await question(arjun, paati)
  const writtenStory = must(await paati.call('reply', { threadId: other.id, said: typed }))
  const writtenReply = must(await paati.call('reply', { threadId, said: typed }))
  await world.settle()

  const all = await news(arjun)
  const ids = [spokenStory, spokenSide, writtenSide, writtenStory, writtenReply].map(({ id }) => id)
  expect(all.map(({ turnId }) => turnId).toSorted()).toEqual(ids.toSorted())
  expect((await written(arjun)).toSorted()).toEqual(
    [writtenSide, writtenStory, writtenReply].map(({ id }) => id).toSorted(),
  )
  for (const spoken of all.filter(({ isWritten }) => !isWritten)) expect(spoken).not.toHaveProperty('isWritten')
})

it('says nothing of it on a question, however it was asked, nor for a post or a letter', async () => {
  await question(arjun, paati)
  must(
    await arjun('ask', {
      ...{ circleId: circle.id, tellerId: paati.id, withoutJoining: false, question: await voice(arjun) },
    }),
  )
  await world.settle()
  await writes(arjun, 'Rain in Chennai today', [circle as never])
  must(await writeTo(arjun, circle as never, paati, 'I got the job'))
  const asked = await news(paati.call)
  expect(asked.map(({ kind }) => kind)).toEqual(['question', 'question'])
  for (const one of asked) expect(one).not.toHaveProperty('isWritten')
  expect(JSON.stringify(must(await seeTimeline(paati.call)))).not.toContain('isWritten')
})

it('never calls a recording written that is not ready, or whose file is gone', async () => {
  const { id: threadId } = await question(arjun, paati)
  const { id } = must(await paati.call('reply', { threadId, said: await voice(paati.call) }))
  await world.settle()
  expect(await news(arjun)).toMatchObject([{ turnId: id, kind: 'story' }])
  for (const lost of [
    `update media set status = 'waiting' where path = (select audio_path from turn where id = $1)`,
    `update media set status = 'refused' where path = (select audio_path from turn where id = $1)`,
    `delete from media where path = (select audio_path from turn where id = $1)`,
  ]) {
    await world.db.query(lost, [id])
    expect(await written(arjun)).toEqual([])
  }
  // The turn goes on knowing that it was spoken, whatever happens to the file.
  await expect(
    world.db.query('update turn set audio_path = null, text = $2 where id = $1', [id, 'x']),
  ).rejects.toThrow()
})

it('says so only to those who may open it', async () => {
  const { id: threadId } = await question(arjun, paati)
  const story = must(await paati.call('reply', { threadId, said: typed }))
  // Meera may hear nothing yet, and learns of nothing.
  expect(await news(meera.call)).toEqual([])
  must(await arjun('confirmSpeaker', { turnId: story.id }))
  const { id: between } = must(await arjun('reply', { threadId, said: { kind: 'text', text: 'And then?' } }))
  expect(await written(paati.call)).toEqual([between])
  expect(await written(meera.call)).toEqual([story.id])
  const stranger = world.browser()
  expect(await seeNews(stranger)).toEqual({ ok: false, error: 'sign_in_required' })
  for (const { turnId, threadId: thread } of await news(meera.call)) {
    const { turns } = must(await meera.call('seeThread', { threadId: thread }))
    expect(turns.map((turn) => turn.id)).toContain(turnId)
  }
})
