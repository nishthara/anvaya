import { expect, it } from 'vitest'
import { rehearseHelper } from '../../api/src/integrations/fake/helper'

// Who comes first in a circle that everybody joined in the same moment is not always the same.
it.each([[['Arjun', 'Raman']], [['Raman', 'Arjun']]])(
  'the helper to try things with means the same person: %j',
  async (names) => {
    const helper = rehearseHelper((_name, value) => Promise.resolve(value))
    const hears = () => helper.hear({ audio: new Uint8Array(), language: 'en-IN', names } as never)
    await hears()
    expect(await hears()).toBe('Play the one from Arjun')
  },
)
