import { expect, it } from 'vitest'
import { removeChild, updateChild } from '../support/children'
import { lendVoice } from '../support/readings'
import { must } from '../support/people'
import { keepChildOut, stepBack } from '../support/parents'
import { realDatabase } from './support/database'
import { meetings } from './support/meetings'
import type { Family, Write } from './support/writes'

const { meetWith } = meetings(realDatabase())

/** Whoever closes it has to end the voice of a parent there, and the yes to their child. */
const lends = async ({ ravi, circle, mySampleId }: Family) => {
  must(await lendVoice(ravi.call, mySampleId, [circle]))
}
const DOES: Record<string, Write> = {
  updateChild: ({ ravi, childId }) => updateChild(ravi.call, childId, { name: 'Kavya', ageBand: '4-6' }),
  removeChild: ({ ravi, childId }) => removeChild(ravi.call, childId),
  keepChildOut: ({ ravi, circle, childId }) => keepChildOut(ravi.call, childId, circle),
  stepBack: ({ meera, childId }) => stepBack(meera.call, childId),
}

it.each(Object.keys(DOES))(
  'closing a circle that has the voice of a parent, and %s, never wait for each other',
  async (name) => {
    const does = DOES[name]
    if (!does) throw new Error(name)
    expect(await meetWith(does, 'closeCircle', lends)).toEqual([])
  },
  300_000,
)
