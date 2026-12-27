import { basename, dirname, join } from 'node:path'
import { BaseSequencer } from 'vitest/node'
import type { TestSpecification } from 'vitest/node'
import { longestFirst, partsOf } from './parts'

/** Seconds on GitHub of the test files that take longest, on 26 December 2026. */
const LONG: Record<string, number> = {
  'integration/children-walk.test.ts': 353,
  'journeys/all.test.ts': 260,
  'integration/live-test-runs.test.ts': 165,
  'integration/clean-command.test.ts': 119,
  'integration/live-line-only-for-news.test.ts': 91,
  'integration/calm-attacks-4.test.ts': 62,
  'integration/deploy-workflow-runs.test.ts': 58,
  'integration/evals-paid-once.test.ts': 54,
  'behaviour/stage-21-safe-to-share.test.ts': 51,
  'integration/joined-before-they-were-known.test.ts': 46,
  'behaviour/stage-13-whatever-is-posted.test.ts': 45,
  'integration/helper-and-closing.test.ts': 42,
  'integration/migrate-command.test.ts': 41,
  'integration/how-long-it-is.test.ts': 41,
  'integration/a-voice-needs-your-yes.test.ts': 41,
  'integration/supabase-database.test.ts': 40,
  'integration/live-screens.test.ts': 40,
  'integration/sent-attacks.test.ts': 37,
  'integration/saying-who-joined.test.ts': 34,
  'integration/try-live-runs.test.ts': 33,
  'integration/gathering-sides.test.ts': 30,
  'integration/newcomer-and-a-child.test.ts': 29,
  'integration/close-circle.test.ts': 29,
  'integration/timeline-pages.test.ts': 28,
  'integration/child-shelf.test.ts': 28,
  'integration/kept-in-a-folder.test.ts': 27,
  'integration/clean-up-safely.test.ts': 26,
  'integration/child-profiles.test.ts': 25,
  'integration/new-accounts.test.ts': 25,
  'integration/worker.test.ts': 25,
  'integration/a-fair-share.test.ts': 25,
  'behaviour/stage-19-housekeeping.test.ts': 24,
  'integration/gatherings-attacked.test.ts': 24,
  'behaviour/stage-26-a-question-gathers-the-family.test.ts': 24,
  'integration/testing-place.test.ts': 23,
  'integration/gathering-timeline.test.ts': 22,
  'integration/new-attacks.test.ts': 22,
  'integration/kept-for-a-while.test.ts': 21,
  'integration/close-account.test.ts': 21,
  'behaviour/stage-08-come-back.test.ts': 21,
  'integration/integrate-ai-asking-again.test.ts': 20,
  'integration/memories-around.test.ts': 20,
  'integration/after-being-taken-out.test.ts': 20,
  'integration/clean-up-files.test.ts': 20,
  'behaviour/stage-09-invite-more-family.test.ts': 20,
  'integration/clean-up-says-little.test.ts': 20,
}
/** Of all the others, on average. */
const SHORT: Record<string, number> = { unit: 0.2, smoke: 3.6, behaviour: 6.6, integration: 7.2 }

const nameOf = (path: string) => join(basename(dirname(path)), basename(path))
const secondsOf = (path: string) => LONG[nameOf(path)] ?? SHORT[basename(dirname(path))] ?? 5

/** Every file in exactly one part, and all parts about as long, whichever of them a change makes run. */
export const deal = (paths: string[], count: number): string[][] => partsOf(paths, count, secondsOf)

/** The long ones that there are, the longest first, for the test that none has another name by now. */
export const LONGEST = Object.keys(LONG)

/** `--shard` on its own deals the files out by a fingerprint of their name, however long they take. */
export const dealtBy = (seconds: (path: string) => number) =>
  class extends BaseSequencer {
    override shard(files: TestSpecification[]): Promise<TestSpecification[]> {
      const { index, count } = this.ctx.config.shard ?? { index: 1, count: 1 }
      const paths = files.map(({ moduleId }) => moduleId)
      const mine = new Set(partsOf(paths, count, seconds)[index - 1])
      return Promise.resolve(files.filter(({ moduleId }) => mine.has(moduleId)))
    }

    override sort(files: TestSpecification[]): Promise<TestSpecification[]> {
      const paths = files.map(({ moduleId }) => moduleId)
      const places = longestFirst(paths, seconds)
      return Promise.resolve(files.toSorted((a, b) => places.indexOf(a.moduleId) - places.indexOf(b.moduleId)))
    }
  }

export const ByLength = dealtBy(secondsOf)
