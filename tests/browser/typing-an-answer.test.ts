import { it } from 'vitest'
import { playsWithTwoPhones } from './support/two-phones'
import { typesAnAnswer } from './support/types-an-answer'

const played = playsWithTwoPhones('typing')

it('Kamala types her answer, and Arjun gets it once', () => typesAnAnswer(played()), 240_000)
