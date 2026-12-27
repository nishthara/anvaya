import { defineConfig } from 'vitest/config'
import { ByLengthInABrowser } from './tests/support/dealt-in-a-browser'

/** What only a real browser can show. Needs Chrome (CHROME says where), so `npm test` leaves it out. */
export default defineConfig({
  test: {
    name: 'browser',
    include: ['tests/browser/**/*.test.ts'],
    globalSetup: ['tests/support/prepare-database.ts'],
    // Paati's profile is in Tamil, and most tests read English. Those about Tamil say so themselves.
    env: { UNCHECKED_LANGUAGES: 'no' },
    testTimeout: 60_000,
    // A right page on a busy machine takes 2 seconds, and one that only waits for its next look, after 10, stays red.
    expect: { poll: { timeout: 8_000 } },
    sequence: { sequencer: ByLengthInABrowser },
  },
})
