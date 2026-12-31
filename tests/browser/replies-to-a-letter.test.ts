import { it } from 'vitest'
import { answersALetter } from './support/replies-to-a-letter'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('letter answered')

it(
  'Kamala answers a letter that only she reads, and Arjun finds that below it',
  () => answersALetter(played()),
  240_000,
)
