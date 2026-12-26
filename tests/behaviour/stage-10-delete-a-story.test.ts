import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createSayTo } from '../../web/src/flows/say-to'
import { fakeMicrophone, fakeSound } from '../support/flows'
import { appaJoins, appaTellsAStory, cousinIn, must, storyIn, appaIn } from '../support/people'
import type { Asked } from '../support/people'
import { createWorld } from '../support/world'
import type { World } from '../support/world'
import { ourWords } from '../support/words'

const HIDDEN = { ok: false, error: 'not_found' }

describe('10. Delete a story', () => {
  let world: World
  let asked: Asked

  beforeEach(async () => {
    world = await createWorld()
    asked = await appaTellsAStory(world)
    await world.settle()
  })
  afterEach(() => {
    expect(world.problems).toEqual([])
  })

  it('10.1 Deleting a story also deletes everything made from it, including scenes and kept words.', async () => {
    const { id: turnId } = await storyIn(asked)
    must(await asked.arjun('confirmSpeaker', { turnId }))
    must(await asked.arjun('keepWord', { turnId, word: 1 }))
    must(await asked.arjun('directShow', { turnId, status: 'approved', keepScenes: [0] }))
    const appa = await appaJoins(world, asked)
    expect(await rowsAbout(world, turnId)).toEqual(['derived', 'job', 'kept_word', 'safety_check', 'show_choice'])
    expect(filesOf(world, appaIn(asked.circle))).toHaveLength(1)

    must(await appa('deleteTurn', { turnId }))
    await world.settle()

    expect(await rowsAbout(world, turnId)).toEqual([])
    expect(filesOf(world, appaIn(asked.circle))).toEqual([])
    expect(await asked.arjun('play', { turnId })).toEqual(HIDDEN)
    expect(must(await ourWords(asked.arjun, asked.circle)).items).toEqual([])
    const { turns } = must(await asked.arjun('seeThread', { threadId: asked.thread.id }))
    expect(turns.map((turn) => turn.kind)).toEqual(['question'])
  })

  it('10.2 Only the person who told a story can delete it.', async () => {
    const { id: turnId } = await storyIn(asked)
    must(await asked.arjun('confirmSpeaker', { turnId }))
    const cousin = await cousinIn(world, asked.circle)
    const appa = await appaJoins(world, asked)

    expect(await asked.arjun('deleteTurn', { turnId })).toEqual(HIDDEN)
    expect(await cousin('deleteTurn', { turnId })).toEqual(HIDDEN)
    must(await asked.arjun('play', { turnId }))

    must(await appa('deleteTurn', { turnId }))
    expect(await appa('deleteTurn', { turnId })).toEqual(HIDDEN)
  })

  it('10.3 Something said to one person about a story is never taken as a story, also when that story is deleted at the same moment. Then it isn’t sent, and whoever said it still has it.', async () => {
    const { id: turnId } = await storyIn(asked)
    must(await asked.arjun('confirmSpeaker', { turnId }))
    const appa = await appaJoins(world, asked)
    const threadId = asked.thread.id
    const page = createSayTo({
      call: appa,
      threadId,
      put: world.put,
      listen: fakeMicrophone().listen,
      sound: fakeSound,
    })
    await page.open()
    page.write('Only for you, Arjun.')

    must(await appa('deleteTurn', { turnId }))
    await page.send()
    await world.settle()

    expect(page.now()).toMatchObject({ show: 'writing', words: 'Only for you, Arjun.', trouble: 'not_open' })
    const { turns } = must(await appa('seeThread', { threadId }))
    expect(turns.map(({ kind }) => kind)).toEqual(['question'])
  })
})

/** Every table that still holds something about a turn, whatever tables exist. */
async function rowsAbout(world: World, turnId: string): Promise<string[]> {
  const { rows } = await world.db.query<{ name: string }>(
    `select table_name as name from information_schema.columns
      where table_schema = 'public' and column_name = 'turn_id' order by table_name`,
  )
  const holding: string[] = []
  for (const { name } of rows) {
    const found = await world.db.query(`select 1 from "${name}" where turn_id = $1`, [turnId])
    if (found.rows.length > 0) holding.push(name)
  }
  return holding
}

function filesOf(world: World, personId: string): string[] {
  return [...world.files.stored].filter((path) => path.startsWith(personId))
}
