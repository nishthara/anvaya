import { it, vi } from 'vitest'
import { staysOnThePhone } from './support/still-on-the-phone'
import { playsWithTwoPhones } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

// Tamil too, which nobody has read yet.
vi.stubEnv('UNCHECKED_LANGUAGES', '')
// With an admin, the database outlives a restart.
const LAKSHMI = { name: 'Lakshmi', email: 'lakshmi@example.com', password: 'jasmine-1996', language: 'en-IN' } as const
const played = playsWithTwoPhones('lamp still on the phone', { admin: LAKSHMI })

it(
  'by lamplight too, what somebody recorded stays on their phone when the question goes',
  () => staysOnThePhone(played()),
  240_000,
)
