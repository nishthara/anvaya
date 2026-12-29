import { ask, setting } from './github.js'

/** @typedef {{ run: string, when: string, wrong: string[] }} Red a big live test that went wrong */

/** After this many red ones, one after the other, a release takes the small one. */
const ENOUGH = 3
const FEW = 30
const PATIENCE_MS = 60_000
const JOURNEYS = /(?:^|\/ )journeys$/
const GOING = 'Go through the journeys'

/**
 * The big live tests that went wrong since the last one that went well, the newest first, and never more than count.
 * Only those that really began: when it couldn't be set up, or somebody stopped it, that says nothing of the app.
 * They are read from GitHub's own runs on main, which no pull request can change.
 *
 * @returns {Promise<Red[]>}
 */
export async function redOnesBefore() {
  const runs = [...(await runsOf('live-test.yml')), ...(await runsOf('release.yml'))]
  /** @type {Red[]} */
  const red = []
  for (const { id, run_started_at: when } of runs.toSorted((a, b) => (a.run_started_at < b.run_started_at ? 1 : -1))) {
    const { jobs } = await sure(`/actions/runs/${id}/jobs?per_page=100`)
    const job = jobs.find((/** @type {{ name: string }} */ { name }) => JOURNEYS.test(name))
    const how = job?.steps?.find((/** @type {{ name: string }} */ { name }) => name === GOING)?.conclusion
    if (how === 'success') break
    if (how !== 'failure') continue
    red.push({ run: String(id), when: String(when), wrong: await wentWrong(job.id) })
    if (red.length === ENOUGH) break
  }
  return red
}

export const isEnough = (/** @type {Red[]} */ red) => red.length >= ENOUGH

/** @param {string} workflow @returns {Promise<{ id: number, run_started_at: string }[]>} */
async function runsOf(workflow) {
  const only = `branch=main&event=workflow_dispatch&status=completed&per_page=${FEW}`
  return (await sure(`/actions/workflows/${workflow}/runs?${only}`)).workflow_runs
}

/** @param {string} path */
async function sure(path) {
  const { status, body } = await ask('GET', path)
  if (status !== 200) throw new Error(`GitHub answered ${status}`)
  return body
}

/** The names that scripts/live-test.js told. Without them the run is still named. @param {number} job */
async function wentWrong(job) {
  try {
    const answer = await fetch(
      `${setting('GITHUB_API_URL')}/repos/${setting('GITHUB_REPOSITORY')}/actions/jobs/${job}/logs`,
      { headers: { authorization: `Bearer ${setting('GITHUB_TOKEN')}` }, signal: AbortSignal.timeout(PATIENCE_MS) },
    )
    if (!answer.ok) return []
    return [...(await answer.text()).matchAll(/ WRONG {2}(.{1,200}?)(?: \([\d., ]+\))?, \d+ s\b/g)].map(
      ([, title = '']) => title,
    )
  } catch {
    return []
  }
}
