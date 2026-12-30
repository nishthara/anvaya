import type { Output } from '@anvaya/shared'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { send } from '../support/circles'
import { deleteMedia } from '../support/media'
import { NAME, namedFamily } from '../support/named-family'
import { must } from '../support/people'

/** SPEC 22.4: beside what is there now, an admin reads what it was before, each version once. */
vi.setConfig({ testTimeout: 60_000 })
let all: Awaited<ReturnType<typeof namedFamily>>
beforeEach(async () => {
  all = await namedFamily()
})
afterEach(() => {
  expect(all.world.problems).toEqual([])
})
/** What is there now comes first. Of each, its words and how many files it has. */
async function reads(caseId = '') {
  const asked = { caseId, mayShowAChild: true }
  const { earlier, ...now } = must(await send<Output<'lookAtCase'>>(all.lakshmi.call, 'lookAtCase', asked))
  return [now, ...earlier].map(({ words, files }) => `${words ?? ''} ${String(files.length)}`)
}

it.each([
  ['its owner takes the picture away', [`${NAME} 0`, `${NAME} 1`]],
  ['its owner deletes the picture', [`${NAME} 0`, `${NAME} 1`]],
  ['its owner chooses another picture', [`${NAME} 1`, `${NAME} 1`]],
])('beside a name, also the picture that was there with it, once %s', async (what, expected) => {
  await all.is({})
  await all.says(all.suresh, 'child_sexual')
  const garden = await all.picture('the garden')
  await all.is({ pictureId: garden })
  await all.says(all.kavya, 'child_sexual')
  const cases = await all.cases()
  expect(cases).toHaveLength(2)
  if (what.includes('deletes')) must(await deleteMedia(all.arjun.call, garden))
  else await all.is({ pictureId: what.includes('another') ? await all.picture('the river') : null })
  await all.settle()
  expect(await reads(cases.find(({ part }) => part === 'name')?.id)).toEqual(expected)
  expect(await reads(cases.find(({ part }) => part !== 'name')?.id)).toEqual([`${NAME} 1`])
})

it('beside a picture that stays, each name that was there with it', async () => {
  const pictureId = await all.picture('the garden')
  for (const name of ['One', 'Two', 'Three']) {
    await all.is({ name, pictureId })
    const id = await all.says(all.suresh, 'child_sexual')
    if (name !== 'Three') await all.takesBack(all.suresh, id)
  }
  const [one] = await all.cases()
  expect((await reads(one?.id)).toSorted()).toEqual(['One 1', 'Three 1', 'Two 1'])
})
