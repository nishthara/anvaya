import { expect, it } from 'vitest'
import { createHelperThere } from '../../web/src/flows/helper-there'
import { no, scripted, yes } from '../support/flows'

it.each([
  [yes({ isThere: true }), 'yes'],
  [yes({ isThere: false, needsYes: true }), 'needs_yes'],
  [yes({ isThere: false }), 'no'],
  [no('offline'), 'no'],
])('there is a way to it at %j: %s', async (seeHelper, there) => {
  const flow = createHelperThere(scripted({ seeHelper }).call)
  expect(flow.now()).toBe('no')
  await flow.open()
  expect(flow.now()).toBe(there)
})
