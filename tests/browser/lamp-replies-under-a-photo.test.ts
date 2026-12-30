import { it, vi } from 'vitest'
import { repliesToEachOther } from './support/replies-under-a-photo'
import { playsWithTwoPhones } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

const played = playsWithTwoPhones('lamp replies')

it(
  'by lamplight too, Kamala replies to a photo, and Arjun hears her there',
  () => repliesToEachOther(played()),
  240_000,
)
