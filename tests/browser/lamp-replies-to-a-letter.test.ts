import { it, vi } from 'vitest'
import { answersALetter } from './support/replies-to-a-letter'
import { playsWithTwoPhones } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

const played = playsWithTwoPhones('lamp letter')

it('by lamplight too, a letter is answered, and the answer stands below it', () => answersALetter(played()), 240_000)
