import { it } from 'vitest'
import { repliesToEachOther } from './support/replies-under-a-photo'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('replies')

it(
  'Kamala replies to a photo with her voice and her words, and Arjun hears her there',
  () => repliesToEachOther(played()),
  240_000,
)
