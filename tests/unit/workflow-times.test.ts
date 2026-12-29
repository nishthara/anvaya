import { readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'
import { inside, readWorkflow, stepsOf, words } from '../support/workflow'

const numberIn = async (file: string, found: RegExp) =>
  Number(found.exec(await readFile(new URL(`../../${file}`, import.meta.url), 'utf8'))?.[1])
const minutes = (one: Parameters<typeof inside>[0]) => Number(words(inside(one)['timeout-minutes']))

it('whatever removes every login has time for that, and for what else it does', async () => {
  const logins = await numberIn('api/src/integrations/supabase/logins.ts', /^const LONGEST_MS = (\d+) \* 60_000$/m)
  const jobsIn = async (file: string) => inside((await readWorkflow(file)).jobs)
  const { journeys, 'leave-nothing': last } = await jobsIn('live-test.yml')
  // Setting up empties the place as well, when the run before it could not.
  const setUp = stepsOf(inside(journeys)).find(({ name }) => name === 'Set up')
  expect(minutes(setUp)).toBeGreaterThanOrEqual(logins + 5)
  for (const job of [last, (await jobsIn('empty-test-place.yml')).empty, (await jobsIn('start-fresh.yml')).empty])
    expect(minutes(job)).toBeGreaterThanOrEqual(logins + 7)
})

it('a live test ends by itself before GitHub stops it, and its place is kept for as long as that may take', async () => {
  const { journeys, 'leave-nothing': last } = inside((await readWorkflow('live-test.yml')).jobs)
  const [before = 0, going = 0] = stepsOf(inside(journeys)).map(minutes).filter(Boolean)
  const itself = await numberIn('scripts/live-test.js', /^const LONGEST_MS = (\d+) \* 60_000$/m)
  const kept = await numberIn('api/src/core/housekeeping/turns.ts', /^const LONGEST_MINUTES = (\d+)$/m)

  // One journey after the other takes about an hour for all of them. More journeys come, and some days are slower.
  expect(itself).toBeGreaterThanOrEqual(90)
  // Stopped by GitHub, it could not say which journeys were left.
  expect(going).toBeGreaterThan(itself)
  expect(minutes(journeys)).toBeGreaterThan(before + going)
  expect(kept).toBeGreaterThan(minutes(journeys) + minutes(last))
})
