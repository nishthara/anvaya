import { expect, it } from 'vitest'
import { everyPair, meetings } from './support/meetings'

const { meetOne } = meetings()

/** A no holds every circle of theirs, so whatever happens there meets it. */
it.each(everyPair('takeYesToAiBack'))('%s and %s never wait for each other', async (one, other) => {
  expect(await meetOne(one, other)).toEqual([])
})
