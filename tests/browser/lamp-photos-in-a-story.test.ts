import { it, vi } from 'vitest'
import { photosInAStory } from './support/photos-in-a-story'
import { playsWithTwoPhones } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

// Tamil too, which nobody has read yet.
vi.stubEnv('UNCHECKED_LANGUAGES', '')
// With an admin, the database outlives a restart.
const LAKSHMI = { name: 'Lakshmi', email: 'lakshmi@example.com', password: 'jasmine-1996', language: 'en-IN' } as const
const played = playsWithTwoPhones('lamp photos in a story', { admin: LAKSHMI })

it(
  'by lamplight too, a story shows the photos that came with it, and a parent takes it out and lets it back',
  () => photosInAStory(played()),
  240_000,
)
