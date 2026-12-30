import { it, vi } from 'vitest'
import { playsWithTwoPhones } from './support/two-phones'
import { typesAnAnswer } from './support/types-an-answer'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

const played = playsWithTwoPhones('lamp typing')

it('by lamplight too, Kamala types her answer, and Arjun gets it once', () => typesAnAnswer(played()), 240_000)
