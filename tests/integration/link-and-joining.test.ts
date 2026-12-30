import { expect, it, vi } from 'vitest'
import { appaJoins, arjunAsksAppa, must, storyIn, appaIn } from '../support/people'
import { createWorld } from '../support/world'
import { WEBM } from '../support/made/voices'

/** Once somebody has joined, their link no longer opens. So this is an answer that is still on its way until `letGo`. */
async function onItsWay(aiAllowed: boolean) {
  const world = await createWorld()
  const asked = await arjunAsksAppa(world)
  const link = world.browser(asked.linkUrl)
  const { audioId, uploadUrl } = must(await link('startAnswerUpload', WEBM))
  world.upload(uploadUrl)
  let letGo = (): void => undefined
  const held = new Promise<void>((resolve) => (letGo = resolve))
  const size = world.files.size.bind(world.files)
  const looking = vi.spyOn(world.files, 'size').mockImplementationOnce(async (path) => {
    await held
    return size(path)
  })
  const answering = link('answer', { audioId, aiAllowed })
  await vi.waitFor(() => {
    expect(looking).toHaveBeenCalled()
  })
  return { world, asked, link, audioId, letGo, answering, appa: await appaJoins(world, asked) }
}

it.each([true, false])(
  'a link’s "%s" to AI, arriving after Appa joined, never replaces what he chose',
  async (aiAllowed) => {
    const { world, asked, letGo, answering, appa } = await onItsWay(aiAllowed)
    must(await appa('setConsent', { kind: 'ai_processing', granted: !aiAllowed }))
    letGo()
    must(await answering)
    await world.settle()

    // His story is kept either way.
    await storyIn(asked)
    const { rows } = await world.db.query('select granted from consent where person_id = $1', [appaIn(asked.circle)])
    expect(rows).toEqual([{ granted: !aiAllowed }])
    expect(world.problems).toEqual([])
  },
)

it('a link’s answer adds nothing to the story that Appa has told in his account', async () => {
  const { world, asked, audioId, letGo, answering, appa } = await onItsWay(false)
  const threadId = asked.thread.id
  must(await appa('agree', {}))
  must(await appa('reply', { threadId, said: { kind: 'text', text: 'By the river.' }, onlyAsStory: true }))
  letGo()
  expect(await answering).toEqual({ ok: false, error: 'link_unusable' })
  await world.settle()

  const { rows } = await world.db.query(`select text from turn where thread_id = $1 and kind = 'story'`, [threadId])
  expect(rows).toEqual([{ text: 'By the river.' }])
  // Neither the link nor the recording was taken.
  expect((await world.db.query('select 1 from link where used_at is not null')).rows).toEqual([])
  const taken = await world.db.query('select 1 from media where id = $1 and arrived_at is not null', [audioId])
  expect(taken.rows).toEqual([])
  expect(world.problems).toEqual([])
})

it('a link’s answer that arrived is still known when it is sent again after Appa joined', async () => {
  const { world, asked, link, audioId, letGo, answering } = await onItsWay(false)
  letGo()
  must(await answering)
  must(await link('answer', { audioId, aiAllowed: false }))
  await world.settle()
  await storyIn(asked)
  expect((await world.db.query(`select 1 from turn where kind = 'story'`)).rows).toHaveLength(1)
  expect(world.problems).toEqual([])
})
